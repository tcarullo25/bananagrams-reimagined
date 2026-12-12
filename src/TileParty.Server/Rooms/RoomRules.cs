using TileParty.Engine;
using TileParty.Engine.Bots;
using TileParty.Server.Contracts;
using TileParty.Server.Dictionary;

namespace TileParty.Server.Rooms;

/// <summary>
/// The room-level rules that turn a mode and a <see cref="RoomSettingsDto"/> into engine settings:
/// player limits, settings validation (every message a player can see), fixed Solitaire rules, and
/// which <see cref="IGameMode"/> a round uses. Pure: no room state.
/// </summary>
public static class RoomRules
{
    public const int MaxPlayersPerRoom = RoomSize.MaxPlayers;
    public const int SolitaireHand = 21;
    public const int MaxCpuOpponents = 3;
    public const int MaxHouseWordLength = 15;

    public static bool IsOnePlayer(GameModeKind mode) => mode is GameModeKind.Solo or GameModeKind.Solitaire;
    public static int MaxPlayers(GameModeKind mode) => IsOnePlayer(mode) ? 1 : MaxPlayersPerRoom;
    public static int MinPlayers(GameModeKind mode) => IsOnePlayer(mode) ? 1 : 2;

    public static BotDifficulty ParseDifficulty(string? s) =>
        Enum.TryParse<BotDifficulty>(s, ignoreCase: true, out var d) ? d : BotDifficulty.Medium;

    /// <summary>Solitaire has one fixed rule set so every score on the leaderboard is comparable.</summary>
    public static RoomSettingsDto Normalize(GameModeKind mode, RoomSettingsDto dto) => mode != GameModeKind.Solitaire ? dto
        : new RoomSettingsDto { HandSize = SolitaireHand, MinWordLength = 3, TestTiles = dto.TestTiles, TestSeed = dto.TestSeed };

    /// <summary>Family filter: the room setting, or a Co-op preset that asks for it.</summary>
    public static bool UsesFamilyFilter(RoomSettingsDto s) =>
        s.FamilyFilter || (s.Coop && CoopPreset.For(s.CoopDifficulty).FamilyFilter);

    /// <summary>The engine rules for one round.</summary>
    /// <param name="solitaire">The Solitaire rules object, when the room is Solitaire (it keeps the score's counts).</param>
    /// <param name="teams">Team number per player, when teams are on.</param>
    public static IGameMode CreateGameMode(GameModeKind mode, RoomSettingsDto settings, SolitaireMode? solitaire,
        IReadOnlyDictionary<PlayerId, int>? teams)
    {
        if (teams is not null) return new TeamsMode(teams);
        if (mode == GameModeKind.Solo) return new SoloMode();
        if (solitaire is not null) return solitaire;
        return settings.Coop ? new CoopMode() : new ClassicMode();
    }

    /// <summary>
    /// Validates room settings and builds the engine's. Throws <see cref="RoomException"/> with a
    /// message for the player when something is out of range.
    /// </summary>
    /// <param name="clampPool">At round start, more players may have joined since the hand and pool were
    /// chosen: shrink them to fit the room's tiles (<see cref="RoomSize.MaxTiles"/>) instead of refusing to start.</param>
    /// <param name="roundTheme">Theme Race: the round's theme (resolved from the setting, e.g. for Surprise).</param>
    public static GameSettings BuildEngineSettings(RoomSettingsDto dto, TilePartyOptions options, int players, GameModeKind mode,
        bool clampPool = false, Theme? roundTheme = null)
    {
        dto = Normalize(mode, dto);
        var settings = dto.Coop ? BuildCoopSettings(dto, options, players, mode) : BuildRaceSettings(dto, options, players, mode, clampPool);
        return dto.Theme is not null && roundTheme is not null ? settings with { Theme = ThemeRuleFor(dto, roundTheme) } : settings;
    }

    // ---- Theme Race -------------------------------------------------------------------------------

    public static ThemeRule ThemeRuleFor(RoomSettingsDto dto, Theme theme) =>
        new(theme, dto.ThemeWords, dto.ThemeGate == nameof(ThemeGate.DrawAndDone) ? ThemeGate.DrawAndDone : ThemeGate.Done);

    /// <summary>A Theme Race needs a theme we have, 1–5 words, and a known gate. No theme: nothing to check.</summary>
    public static void ValidateTheme(RoomSettingsDto dto, ThemeCatalog themes)
    {
        if (dto.Theme is not { } id) return;
        if (!themes.IsKnown(id)) throw new RoomException("Pick a theme from the list.");
        if (dto.Coop) throw new RoomException("Theme Race and Co-op are different games: pick one.");
        if (dto.ThemeWords is < ThemeRule.MinWordsNeeded or > ThemeRule.MaxWordsNeeded)
            throw new RoomException($"Theme words needed: {ThemeRule.MinWordsNeeded}–{ThemeRule.MaxWordsNeeded}.");
        if (dto.ThemeGate is not (nameof(ThemeGate.Done) or nameof(ThemeGate.DrawAndDone)))
            throw new RoomException("Theme words are needed to finish, or to DRAW and finish.");
    }

    /// <summary>Co-op: preset pool and timer, racks of <see cref="CoopMode.RackSize"/>.</summary>
    private static GameSettings BuildCoopSettings(RoomSettingsDto dto, TilePartyOptions options, int players, GameModeKind mode)
    {
        if (IsOnePlayer(mode)) throw new RoomException("Co-op needs a room with friends.");
        if (dto.TeamCount > 0 || dto.CpuOpponents > 0) throw new RoomException("Co-op is everyone together: no teams or CPU players.");
        if (dto.CoopMinutes is < 2 or > 10) throw new RoomException("The co-op timer is 2–10 minutes.");
        var preset = CoopPreset.For(dto.CoopDifficulty);
        var tiles = HasTestTiles(dto) && options.AllowTestTiles
            ? TestTileSet(dto.TestTiles!)
            : TileSetDefinition.Standard.Scaled(Math.Min(RoomSize.MaxTiles(players), preset.Tiles(players)));
        if (HasTestTiles(dto) && !options.AllowTestTiles) throw new RoomException("Test tile sets are disabled.");
        return Validated(new GameSettings
        {
            TileSet = tiles,
            StartingHandSize = CoopMode.RackSize,
            MinWordLength = dto.MinWordLength,
            TimeLimit = TimeSpan.FromMinutes(dto.CoopMinutes ?? preset.Minutes),
        }, players);
    }

    /// <summary>Solo, Solitaire, Classic and Party: everyone races their own (or their team's) grid.</summary>
    private static GameSettings BuildRaceSettings(RoomSettingsDto dto, TilePartyOptions options, int players, GameModeKind mode,
        bool clampPool)
    {
        var (tileSet, hand) = HasTestTiles(dto)
            ? TestTiles(dto, options, players)
            : StandardTiles(dto, players, mode, clampPool);
        ValidateRaceOptions(dto, mode);
        return Validated(new GameSettings
        {
            TileSet = tileSet,
            StartingHandSize = hand,
            DonePenalty = dto.DonePenalty == "Strict" ? DonePenaltyKind.Strict : DonePenaltyKind.PartyFreeze,
            FreezeDuration = TimeSpan.FromSeconds(dto.FreezeSeconds),
            MinWordLength = dto.MinWordLength,
        }, players);
    }

    /// <summary>Tests deal the whole test set, or the chosen hand if smaller (the rest becomes the pool).</summary>
    private static (TileSetDefinition, int?) TestTiles(RoomSettingsDto dto, TilePartyOptions options, int players)
    {
        if (!options.AllowTestTiles) throw new RoomException("Test tile sets are disabled.");
        var tileSet = TestTileSet(dto.TestTiles!);
        int hand = Math.Max(GameSettings.MinHandSize, Math.Min(dto.HandSize ?? int.MaxValue, tileSet.Total / players));
        return (tileSet, hand);
    }

    private static (TileSetDefinition, int?) StandardTiles(RoomSettingsDto dto, int players, GameModeKind mode, bool clampPool)
    {
        int? hand = dto.HandSize;
        if (mode == GameModeKind.Solo && hand is { } h && h < 11)
            throw new RoomException("Solo hands are 11–30 tiles.");
        // Double (288) only for rooms of up to 8: a big group already gets a set per 8 players, and 288 can't deal 30 hands.
        if (dto.TileSet == "Double" && dto.PoolSize is null && !RoomSize.IsBigGroup(players)) return (TileSetDefinition.Double, hand);

        int maxHand = RoomSize.MaxHand(players);
        if (clampPool && hand > maxHand) hand = Math.Max(GameSettings.MinHandSize, maxHand);
        if (hand > maxHand) throw new RoomException($"With {players} players, hands are {GameSettings.MinHandSize}–{maxHand} tiles.");
        if (dto.PoolSize is null && !RoomSize.IsBigGroup(players)) return (TileSetDefinition.Standard, hand);

        // Build a set that deals everyone's hand and leaves this many in the pool, never more than the
        // room's tiles (one standard set per 8 players): a letter never exceeds its standard count per set.
        int dealt = (hand ?? GameSettings.DefaultHandSize(players)) * players;
        int max = Math.Max(0, RoomSize.MaxTiles(players) - dealt);
        int pool = dto.PoolSize ?? RoomSize.DefaultPool(players, dealt / players);
        if (clampPool) pool = Math.Clamp(pool, 0, max);
        if (pool < 0 || pool > max) throw new RoomException($"With these hands the pool can hold 0–{max} tiles.");
        return (TileSetDefinition.Standard.Scaled(dealt + pool), hand);
    }

    private static void ValidateRaceOptions(RoomSettingsDto dto, GameModeKind mode)
    {
        if (dto.CpuOpponents is < 0 or > MaxCpuOpponents) throw new RoomException("Choose 0–3 CPU opponents.");
        if (dto.CpuOpponents > 0 && mode == GameModeKind.Solo) throw new RoomException("CPU opponents need a Classic room.");
        if (dto.HouseWords.Count > WordList.MaxHouseWords) throw new RoomException($"Up to {WordList.MaxHouseWords} house words.");
        if (dto.HouseWords.Any(w => WordList.NormalizeWord(w) is null || w.Trim().Length > MaxHouseWordLength))
            throw new RoomException("House words are 2–15 letters, A–Z only.");
        if (dto.TeamCount is not (0 or 2 or 3 or 4)) throw new RoomException("Teams: off, or 2–4 teams.");
        if (dto.TeamCount > 0 && mode == GameModeKind.Solo) throw new RoomException("Solo has no teams.");
        if (mode == GameModeKind.Party && dto.PointsToWin is < 5 or > 30) throw new RoomException("Points to win must be 5–30.");
    }

    private static bool HasTestTiles(RoomSettingsDto dto) => dto.TestTiles is { Length: > 0 };

    private static TileSetDefinition TestTileSet(string letters) =>
        new("Test", letters.ToUpperInvariant().Where(char.IsAsciiLetterUpper).GroupBy(c => c).ToDictionary(g => g.Key, g => g.Count()));

    /// <summary>The engine's own range checks, as a message for the player.</summary>
    private static GameSettings Validated(GameSettings settings, int players)
    {
        try { settings.Validate(players); }
        catch (ArgumentException ex) { throw new RoomException(ex.Message); }
        return settings;
    }
}

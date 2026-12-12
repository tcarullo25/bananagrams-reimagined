namespace TileParty.Server.Contracts;

// Mirrored by hand in client/src/lib/contracts.ts. Keep both in sync.
// JSON is camelCase; enums are serialized as strings.

/// <summary>Party = Classic rules + a TV host screen and points across rounds (DESIGN.md §4.3).</summary>
/// <summary>Solitaire = Classic rules for one player, scored for the leaderboard.</summary>
public enum GameModeKind { Solo, Classic, Party, Solitaire }
public enum RoomRole { Player, Host, Spectator }
public enum RoomPhase { Lobby, Playing, Ended }

public sealed record RoomSettingsDto
{
    /// <summary>Null = by player count (Solo: 21).</summary>
    public int? HandSize { get; init; }
    public string TileSet { get; init; } = "Standard";              // Standard | Double
    /// <summary>Tiles left in the pool after dealing (0 up to what's left of the 144). Null = the standard set.</summary>
    public int? PoolSize { get; init; }
    public string DonePenalty { get; init; } = "PartyFreeze";       // PartyFreeze | Strict
    public int FreezeSeconds { get; init; } = 15;
    public bool FamilyFilter { get; init; }
    /// <summary>Assist: phones underline invalid words live (a hint; the server still decides).</summary>
    public bool Assist { get; init; }
    /// <summary>Up to 50 extra words allowed in this room, e.g. names or slang (§5).</summary>
    public IReadOnlyList<string> HouseWords { get; init; } = [];
    /// <summary>Shortest allowed word: 2 or 3. Defaults to 3 (2-letter words felt cheap in playtesting).</summary>
    public int MinWordLength { get; init; } = 3;
    /// <summary>Classic only: computer opponents added to the room (0–3).</summary>
    public int CpuOpponents { get; init; }
    public string CpuDifficulty { get; init; } = "Medium";         // Easy | Medium | Hard
    /// <summary>Co-op "Build Together": everyone builds one grid from a shared pool against the clock (§4.5).</summary>
    public bool Coop { get; init; }
    public string CoopDifficulty { get; init; } = "Normal";        // Chill | Normal | Spicy
    /// <summary>Co-op timer override in minutes (2–10). Null = the difficulty's default.</summary>
    public int? CoopMinutes { get; init; }
    /// <summary>0 = everyone for themselves; 2–4 = teams sharing a grid per team (DESIGN.md §4.4).</summary>
    public int TeamCount { get; init; }
    /// <summary>Party only: first to this many points wins the match (5–30).</summary>
    public int PointsToWin { get; init; } = 10;
    /// <summary>Theme Race: a theme id (see GET /api/themes), "surprise" for a new one each round, or null for no theme.</summary>
    public string? Theme { get; init; }
    /// <summary>Theme Race: distinct theme words a grid needs (1–5).</summary>
    public int ThemeWords { get; init; } = 3;
    public string ThemeGate { get; init; } = "Done";                // Done | DrawAndDone
    /// <summary>Testing only (TileParty:AllowTestTiles): the exact tiles in the set, e.g. "QUIZZED".</summary>
    public string? TestTiles { get; init; }
    /// <summary>Testing only (TileParty:AllowTestTiles): a fixed deal, so a test knows which tile is left in the pool.</summary>
    public int? TestSeed { get; init; }
}

public sealed record CreateRoomResult(string Code);
public sealed record JoinRoomResult(string PlayerToken, int? PlayerId);

public sealed record TileDto(int Id, string Letter);
public sealed record PlacedTileDto(int Id, string Letter, int X, int Y);
public sealed record CellDto(int X, int Y);
public sealed record TileMoveDto(int TileId, int X, int Y);

public sealed record PlayerDto(int Id, string Name, bool IsVip, bool IsBot, bool Connected, string Status, int RackCount, int GridCount,
    DateTimeOffset? FrozenUntilUtc = null,
    /// <summary>Team number (1–4) when teams are on.</summary>
    int? Team = null,
    /// <summary>Theme Race: distinct theme words on this player's grid (a count only; grids stay private).</summary>
    int? ThemeWords = null);

/// <summary>Teams: a quick ping to teammates. Kinds: NeedVowel, NeedConsonant, Stuck, LookHere (with a cell).</summary>
public sealed record TeamPingDto(int FromPlayerId, string FromName, string Kind, CellDto? Cell);

/// <summary>A player's grid, for the TV and spectators (never sent to other players mid-round).</summary>
public sealed record OwnerGridDto(int PlayerId, int Version, IReadOnlyList<PlacedTileDto> Tiles);
/// <summary>The TV's version of <see cref="GridPatchedDto"/>: what changed in the grid it holds under this player's id.</summary>
public sealed record TvGridPatchedDto(int PlayerId, int Version, IReadOnlyList<PlacedTileDto> Tiles, IReadOnlyList<int> Removed);

public sealed record ScoreDto(int PlayerId, string Name, int Points, int LastRound);
/// <summary>Party scoring: winner +3, +1 for each other player with 5 or fewer tiles left (§3.6).</summary>
public sealed record ScoreboardDto(IReadOnlyList<ScoreDto> Scores, int PointsToWin, int? MatchWinnerId, string? MatchWinnerName);
public sealed record YouDto(int? PlayerId, RoomRole Role, bool IsVip);

public sealed record GameDto(
    int Round,
    DateTimeOffset StartedAtUtc,
    int PoolCount,
    IReadOnlyList<TileDto>? YourRack,
    IReadOnlyList<PlacedTileDto>? YourGrid,
    int YourGridVersion,
    DateTimeOffset? FrozenUntilUtc,
    /// <summary>Co-op: when the timer runs out.</summary>
    DateTimeOffset? EndsAtUtc = null,
    /// <summary>Theme Race: this round's theme (with "surprise", the one picked for this round).</summary>
    RoundThemeDto? Theme = null);

/// <summary>Theme Race: the round's theme and every word that counts (plurals included), so phones can mark them.</summary>
public sealed record RoundThemeDto(string Id, string Name, string Blurb, int WordsNeeded, string Gate, IReadOnlyList<string> Words);
/// <summary>GET /api/themes: the themes to pick from, with a few example words.</summary>
public sealed record ThemeSummaryDto(string Id, string Name, string Blurb, int WordCount, IReadOnlyList<string> Examples);
/// <summary>Theme Race results: one player's theme words (teammates share their team's).</summary>
public sealed record ThemeWordsDto(int PlayerId, string Name, IReadOnlyList<string> Words);

public sealed record WordDto(string Text, string Direction, IReadOnlyList<CellDto> Cells);
public sealed record TilesRemainingDto(int PlayerId, string Name, int Tiles);
public sealed record LongestWordDto(string Word, int? PlayerId, string? Name);
public sealed record FastestDrawDto(int PlayerId, string Name, double Seconds);

public sealed record RoundResultsDto(
    int Round,
    int? WinnerPlayerId,
    string? WinnerName,
    IReadOnlyList<PlacedTileDto> WinningGrid,
    IReadOnlyList<WordDto> WinningWords,
    IReadOnlyList<TilesRemainingDto> TilesRemaining,
    LongestWordDto? LongestWord,
    FastestDrawDto? FastestDraw,
    double ElapsedSeconds,
    /// <summary>Teams: the winning team number.</summary>
    int? WinnerTeam = null,
    CoopResultDto? Coop = null,
    SolitaireResultDto? Solitaire = null,
    /// <summary>Theme Race: every player's theme words, most first.</summary>
    IReadOnlyList<ThemeWordsDto>? ThemeWords = null);

/// <summary>
/// Solitaire: the score (speed × word multiplier − penalties, see SolitaireScore), its parts, and where it
/// ranks (this week / all time). WordBonus = SpeedPoints × (WordMultiplier − 1).
/// </summary>
public sealed record SolitaireResultDto(
    int Score, int SpeedPoints, double AverageWordLength, double WordMultiplier, int WordBonus, int SwapPenalty, int BadDonePenalty,
    int Swaps, int BadDones, int WeekRank, int AllTimeRank, string EntryId);

public sealed record LeaderboardRowDto(
    int Rank, string Id, string Name, int Score, double Seconds, int Words, string? LongestWord, int Swaps, int BadDones,
    DateTimeOffset AtUtc, double AverageWordLength);
/// <summary>GET /api/leaderboard?period=week|all. Total = how many games are on the board.</summary>
public sealed record LeaderboardDto(string Period, int Total, IReadOnlyList<LeaderboardRowDto> Rows);

/// <summary>Co-op: tiles that count, whether everything was placed in a valid grid, time left, 0–3 stars.</summary>
public sealed record CoopResultDto(int TilesTotal, int TilesScored, bool Completed, double SecondsLeft, int Stars);

public sealed record RoomSnapshotDto(
    string Code,
    GameModeKind Mode,
    RoomPhase Phase,
    RoomSettingsDto Settings,
    YouDto You,
    IReadOnlyList<PlayerDto> Players,
    GameDto? Game,
    RoundResultsDto? Results,
    DateTimeOffset ServerNowUtc,
    /// <summary>Every player's grid: only for the TV host and spectators.</summary>
    IReadOnlyList<OwnerGridDto>? Grids = null,
    ScoreboardDto? Scoreboard = null);

public sealed record GridChangedDto(int OwnerId, int Version, IReadOnlyList<PlacedTileDto> Tiles);
/// <summary>What changed since the grid this connection last heard: tiles placed or moved, and tiles taken off.</summary>
public sealed record GridPatchedDto(int OwnerId, int Version, IReadOnlyList<PlacedTileDto> Tiles, IReadOnlyList<int> Removed);
public sealed record ActionRejectedDto(string ClientActionId, string ReasonCode, IReadOnlyList<string> InvalidWords, bool? IsConnected);
public sealed record PoolEventDto(int ByPlayerId, int PoolCount);
public sealed record PlayerFrozenDto(int PlayerId, DateTimeOffset UntilUtc, IReadOnlyList<string> InvalidWords);

/// <summary>Server → client method names.</summary>
public static class ClientEvents
{
    public const string RoomSnapshot = nameof(RoomSnapshot);
    public const string RoundStarted = nameof(RoundStarted);
    public const string RackChanged = nameof(RackChanged);
    public const string GridChanged = nameof(GridChanged);
    /// <summary>Only what changed since the last GridChanged / GridPatched / snapshot this connection got.</summary>
    public const string GridPatched = nameof(GridPatched);
    public const string ActionAck = nameof(ActionAck);
    public const string ActionRejected = nameof(ActionRejected);
    public const string DrawHappened = nameof(DrawHappened);
    public const string SwapHappened = nameof(SwapHappened);
    public const string PlayerFrozen = nameof(PlayerFrozen);
    public const string PlayerUnfrozen = nameof(PlayerUnfrozen);
    public const string RoundEnded = nameof(RoundEnded);
    public const string PlayersChanged = nameof(PlayersChanged);
    /// <summary>Big groups: only tile counts changed. Flat [playerId, rackCount, gridCount, …] for the players that changed.</summary>
    public const string PlayerCounts = nameof(PlayerCounts);
    public const string Kicked = nameof(Kicked);
    /// <summary>To the TV group only, at most every 100 ms per player.</summary>
    public const string TvGrid = nameof(TvGrid);
    /// <summary>To the TV group: only what changed in a grid it already holds.</summary>
    public const string TvGridPatched = nameof(TvGridPatched);
    public const string Scoreboard = nameof(Scoreboard);
    public const string TeamPing = nameof(TeamPing);
    /// <summary>The pool count changed without a Draw or Swap (Co-op refills): the new count.</summary>
    public const string PoolChanged = nameof(PoolChanged);
    /// <summary>The room is closing (it reached its maximum age or sat empty): a message for people.</summary>
    public const string RoomClosed = nameof(RoomClosed);
}

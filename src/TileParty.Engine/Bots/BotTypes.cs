namespace TileParty.Engine.Bots;

public enum BotDifficulty { Easy, Medium, Hard }

/// <summary>
/// How a CPU player thinks and how fast it acts. Speed lives here so the host can pace actions,
/// but the brain itself never looks at time.
/// </summary>
public sealed record BotProfile(
    BotDifficulty Difficulty,
    int MaxWordLength,      // longest word it will build on purpose
    int TopChoices,         // picks randomly among this many best placements (1 = always best)
    int RepairAttempts,     // how hard it tries to rearrange before swapping
    int SearchBudget,       // max placement checks per search
    TimeSpan ThinkTime,     // pause before each decision
    TimeSpan PerTileTime)   // pause before each tile it places
{
    public static BotProfile For(BotDifficulty d) => d switch
    {
        // Paces target the first 21 tiles in roughly 3.5 min (Easy), 2 min (Medium), 1 min (Hard).
        BotDifficulty.Easy => new(d, 5, 6, 2, 6_000, TimeSpan.FromSeconds(12), TimeSpan.FromSeconds(6)),
        BotDifficulty.Medium => new(d, 7, 3, 6, 20_000, TimeSpan.FromSeconds(7), TimeSpan.FromSeconds(3.8)),
        _ => new(d, 12, 1, 14, 60_000, TimeSpan.FromSeconds(4), TimeSpan.FromSeconds(2)),
    };

    /// <summary>Same brain, no pauses. For tests.</summary>
    public BotProfile Instant() => this with { ThinkTime = TimeSpan.Zero, PerTileTime = TimeSpan.Zero };
}

/// <summary>What a bot can see: only its own rack and grid, plus public counts. Never other racks.</summary>
public sealed record BotView(
    IReadOnlyList<Tile> Rack,
    IReadOnlyDictionary<Cell, Tile> Grid,
    int PoolCount,
    int Participants,
    bool DrawSupported,
    int MinWordLength = 2,
    /// <summary>A human teammate builds on this grid too: only add to it, never rearrange their tiles.
    /// (The host decides; teams of only CPUs may rearrange freely.)</summary>
    bool SharedGrid = false,
    /// <summary>Other active players building on this grid (Teams, Co-op).</summary>
    int Teammates = 0,
    /// <summary>Theme Race: theme words the grid needs (the theme list is public).</summary>
    ThemeRule? Theme = null)
{
    public static BotView From(GameState state, IGameMode mode, PlayerId bot)
    {
        var p = state.FindPlayer(bot) ?? throw new ArgumentException("Unknown bot player.", nameof(bot));
        return new BotView(
            p.Rack.Tiles.ToList(),
            state.GridOf(p).Cells.ToDictionary(),
            state.Pool.Count,
            mode.ParticipantCount(state),
            mode is not SoloMode,
            state.Settings.MinWordLength,
            Teammates: state.ActivePlayers.Count(o => o.Owner == p.Owner && o.Id != p.Id),
            Theme: state.Settings.Theme);
    }
}

public abstract record BotDecision;
/// <summary>Place these rack tiles, one at a time, in order. Every prefix leaves the grid connected.</summary>
public sealed record BotPlace(IReadOnlyList<(Tile Tile, Cell Cell)> Placements, string Word) : BotDecision;
/// <summary>Atomically move rack and grid tiles into a new valid arrangement (MoveTiles).</summary>
public sealed record BotRearrange(IReadOnlyList<(TileId Id, Cell To)> Moves) : BotDecision;
/// <summary>Take these grid tiles back to the rack.</summary>
public sealed record BotReturn(IReadOnlyList<TileId> Tiles) : BotDecision;
public sealed record BotSwap(TileId Tile) : BotDecision;
public sealed record BotDraw : BotDecision;
public sealed record BotDone : BotDecision;
/// <summary>Nothing useful to do right now; think again later.</summary>
public sealed record BotWait : BotDecision;

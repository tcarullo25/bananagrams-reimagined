using System.Text;

namespace TileParty.Engine;

public enum GamePhase { Playing, Ended }

public enum PlayerStatus { Active, Eliminated, Removed }

public sealed class PlayerState
{
    internal PlayerState(PlayerId id, OwnerId owner)
    {
        Id = id;
        Owner = owner;
    }

    public PlayerId Id { get; }
    public OwnerId Owner { get; }
    public Rack Rack { get; } = new();
    public PlayerStatus Status { get; internal set; } = PlayerStatus.Active;
    public DateTimeOffset? FrozenUntil { get; internal set; }

    /// <summary>Grid version at the player's last invalid Done; Done stays blocked until the grid changes.</summary>
    public int? InvalidDoneGridVersion { get; internal set; }

    public bool IsActive => Status == PlayerStatus.Active;
    public bool IsFrozen(DateTimeOffset now) => FrozenUntil is { } until && now < until;
}

public sealed record DrawRecord(PlayerId By, DateTimeOffset At, TimeSpan SincePrevious);

/// <summary>All mutable state of one round. Mutated only through <see cref="Game"/> and <see cref="IGameMode"/>.</summary>
public sealed class GameState
{
    private readonly List<PlayerState> _players;
    private readonly Dictionary<OwnerId, Grid> _grids;
    private readonly List<GameEvent> _events = new();
    private readonly List<DrawRecord> _draws = new();

    internal GameState(GameSettings settings, IWordList words, SeededRandom rng, TileBag pool,
        IEnumerable<PlayerState> players, DateTimeOffset startedAt)
    {
        Settings = settings;
        Words = words;
        Rng = rng;
        Pool = pool;
        _players = players.ToList();
        _grids = _players.Select(p => p.Owner).Distinct().ToDictionary(o => o, _ => new Grid());
        StartedAt = startedAt;
    }

    public GameSettings Settings { get; }
    public IWordList Words { get; }
    internal SeededRandom Rng { get; }
    public TileBag Pool { get; }
    public IReadOnlyList<PlayerState> Players => _players;
    public IReadOnlyDictionary<OwnerId, Grid> Grids => _grids;
    public GamePhase Phase { get; internal set; } = GamePhase.Playing;
    public DateTimeOffset StartedAt { get; }
    public DateTimeOffset? EndedAt { get; internal set; }
    public RoundResults? Results { get; internal set; }
    /// <summary>Co-op: how the group did, set just before the round ends.</summary>
    public CoopOutcome? CoopOutcome { get; internal set; }
    public IReadOnlyList<DrawRecord> Draws => _draws;

    public IEnumerable<PlayerState> ActivePlayers => _players.Where(p => p.IsActive);

    public PlayerState? FindPlayer(PlayerId id) => _players.Find(p => p.Id == id);
    public Grid GridOf(PlayerState player) => _grids[player.Owner];

    internal void Emit(GameEvent e) => _events.Add(e);

    internal IReadOnlyList<GameEvent> DrainEvents()
    {
        var copy = _events.ToList();
        _events.Clear();
        return copy;
    }

    internal void RecordDraw(PlayerId by, DateTimeOffset at)
    {
        var previous = _draws.Count > 0 ? _draws[^1].At : StartedAt;
        _draws.Add(new DrawRecord(by, at, at - previous));
    }

    /// <summary>Canonical text of the full state, for determinism tests and debugging.</summary>
    public string Fingerprint()
    {
        var sb = new StringBuilder();
        sb.Append("phase=").Append(Phase).Append(";winner=").Append(Results?.Winner?.ToString() ?? "-").Append('\n');
        sb.Append("rng=").Append(Rng.StateString).Append('\n');
        sb.Append("pool=").AppendJoin(',', Pool.Tiles.Select(t => t.Id.Value)).Append('\n');
        foreach (var p in _players)
        {
            sb.Append(p.Id).Append(' ').Append(p.Status).Append(" frozen=").Append(p.FrozenUntil?.ToUnixTimeMilliseconds())
              .Append(" rack=").AppendJoin(',', p.Rack.Tiles.Select(t => t.Id.Value)).Append('\n');
        }
        foreach (var (owner, grid) in _grids.OrderBy(g => g.Key.Value))
        {
            sb.Append(owner).Append(" v").Append(grid.Version).Append(' ')
              .AppendJoin(' ', grid.Cells.OrderBy(c => c.Key.Y).ThenBy(c => c.Key.X)
                  .Select(c => $"{c.Key.X},{c.Key.Y}={c.Value.Id.Value}")).Append('\n');
        }
        return sb.ToString();
    }
}

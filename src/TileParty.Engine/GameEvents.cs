namespace TileParty.Engine;

/// <summary>Domain events the host turns into network messages (ticker, sounds, etc.).</summary>
public abstract record GameEvent;

public sealed record DrawHappened(PlayerId By, OwnerId Owner, int PoolCount) : GameEvent;
public sealed record SwapHappened(PlayerId By, int PoolCount) : GameEvent;
public sealed record PlayerFrozen(PlayerId Player, DateTimeOffset Until, IReadOnlyList<string> InvalidWords) : GameEvent;
public sealed record PlayerUnfrozen(PlayerId Player) : GameEvent;
public sealed record PlayerEliminated(PlayerId Player, int PoolCount) : GameEvent;
public sealed record PlayerRemoved(PlayerId Player, int PoolCount) : GameEvent;
public sealed record RoundEnded(RoundResults Results) : GameEvent;

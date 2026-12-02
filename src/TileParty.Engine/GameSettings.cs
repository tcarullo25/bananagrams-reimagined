namespace TileParty.Engine;

public enum DonePenaltyKind
{
    /// <summary>Frozen for <see cref="GameSettings.FreezeDuration"/>, and Done is blocked until the grid changes.</summary>
    PartyFreeze,
    /// <summary>Out of the round; rack and grid tiles return to the pool.</summary>
    Strict,
}

public sealed record GameSettings
{
    public const int MinHandSize = 7, MaxHandSize = 30;
    public static readonly TimeSpan MinFreeze = TimeSpan.FromSeconds(5), MaxFreeze = TimeSpan.FromSeconds(30);

    public TileSetDefinition TileSet { get; init; } = TileSetDefinition.Standard;

    /// <summary>Null means "by participant count" (see <see cref="DefaultHandSize"/>).</summary>
    public int? StartingHandSize { get; init; }

    public DonePenaltyKind DonePenalty { get; init; } = DonePenaltyKind.PartyFreeze;
    public TimeSpan FreezeDuration { get; init; } = TimeSpan.FromSeconds(15);

    public static int DefaultHandSize(int participants) => participants switch
    {
        <= 4 => 21,
        <= 6 => 15,
        _ => 11,
    };

    public int HandSizeFor(int participants) => StartingHandSize ?? DefaultHandSize(participants);

    /// <summary>Throws for out-of-range configuration. Configuration is not a move, so throwing is fine here.</summary>
    public void Validate(int participants)
    {
        if (participants < 1) throw new ArgumentException("A game needs at least one participant.");
        if (StartingHandSize is { } h && (h < MinHandSize || h > MaxHandSize))
            throw new ArgumentOutOfRangeException(nameof(StartingHandSize), $"Hand size must be {MinHandSize}–{MaxHandSize}.");
        if (DonePenalty == DonePenaltyKind.PartyFreeze && (FreezeDuration < MinFreeze || FreezeDuration > MaxFreeze))
            throw new ArgumentOutOfRangeException(nameof(FreezeDuration), "Freeze must be 5–30 seconds.");
        if (HandSizeFor(participants) * participants > TileSet.Total)
            throw new ArgumentException($"{participants} × {HandSizeFor(participants)} tiles exceeds the {TileSet.Name} set ({TileSet.Total}).");
    }
}

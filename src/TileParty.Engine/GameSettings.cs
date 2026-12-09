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

    /// <summary>Shortest allowed word (2 or 3). 4 was tried: even a Hard CPU couldn't finish games. Every across/down run of 2+ letters must be at least this long.</summary>
    public int MinWordLength { get; init; } = 2;

    /// <summary>Co-op: the round ends when this much time has passed. Null = no limit.</summary>
    public TimeSpan? TimeLimit { get; init; }

    /// <summary>Theme Race: theme words a grid needs before DONE (and maybe DRAW). Null = no theme.</summary>
    public ThemeRule? Theme { get; init; }
    public const int MinMinWordLength = 2, MaxMinWordLength = 3;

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
        if (MinWordLength < MinMinWordLength || MinWordLength > MaxMinWordLength)
            throw new ArgumentOutOfRangeException(nameof(MinWordLength), "Shortest word must be 2 or 3 letters.");
        if (Theme is { } t && (t.WordsNeeded < ThemeRule.MinWordsNeeded || t.WordsNeeded > ThemeRule.MaxWordsNeeded))
            throw new ArgumentOutOfRangeException(nameof(Theme), $"Theme words needed must be {ThemeRule.MinWordsNeeded}–{ThemeRule.MaxWordsNeeded}.");
        if (HandSizeFor(participants) * participants > TileSet.Total)
            throw new ArgumentException($"{participants} × {HandSizeFor(participants)} tiles exceeds the {TileSet.Name} set ({TileSet.Total}).");
    }
}

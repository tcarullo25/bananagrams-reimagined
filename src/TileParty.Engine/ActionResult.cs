namespace TileParty.Engine;

public enum RejectReason
{
    None = 0,
    WrongPhase,
    UnknownPlayer,
    NotActive,            // eliminated (Strict) or removed from the round
    Frozen,
    TileNotInRack,
    TileNotOnGrid,
    CellOccupied,
    GridTooLarge,
    DuplicateTile,
    EmptyMove,
    RackNotEmpty,
    InvalidGrid,          // see ActionResult.Validation for the bad words / disconnection
    PoolTooSmall,         // Draw with pool < participants, or Swap with pool < 3
    DoneNotAvailable,     // pool still large enough to Draw
    GridUnchanged,        // Done pressed again without changing the grid after an invalid Done
    NotSupportedInMode,
    ThemeWordsShort,      // Theme Race: the grid has too few theme words for DRAW / DONE
}

public enum DonePenaltyApplied { None, Frozen, Eliminated }

/// <summary>The result of any engine action. The engine never throws for invalid moves.</summary>
public sealed record ActionResult
{
    public bool IsSuccess => Reason == RejectReason.None;
    public RejectReason Reason { get; init; }
    public ValidationResult? Validation { get; init; }
    public DonePenaltyApplied Penalty { get; init; }
    public IReadOnlyList<Tile> TilesReceived { get; init; } = [];

    public static ActionResult Ok { get; } = new();
    public static ActionResult Reject(RejectReason reason, ValidationResult? validation = null) =>
        new() { Reason = reason, Validation = validation };
}

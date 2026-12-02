namespace TileParty.Engine;

/// <summary>
/// Solo (DESIGN.md §4.1): one player, a fixed hand, the rest of the set is the pool for Swap only.
/// No Draw. Done is available whenever the rack is empty; an invalid Done is simply rejected
/// with the bad words (no penalty, since there's nobody to race).
/// </summary>
public sealed class SoloMode : ClassicMode
{
    public override string Name => "Solo";

    public override ActionResult CanDraw(GameState state, PlayerState player) =>
        ActionResult.Reject(RejectReason.NotSupportedInMode);

    public override ActionResult CanDone(GameState state, PlayerState player) =>
        player.Rack.IsEmpty ? ActionResult.Ok : ActionResult.Reject(RejectReason.RackNotEmpty);

    public override ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now)
    {
        var check = CanDone(state, player);
        if (!check.IsSuccess) return check;
        var validation = GridValidator.Validate(state.GridOf(player), state.Words);
        if (!validation.IsValid) return ActionResult.Reject(RejectReason.InvalidGrid, validation);
        Game.EndRound(state, player.Owner, player.Id, now);
        return ActionResult.Ok with { Validation = validation };
    }
}

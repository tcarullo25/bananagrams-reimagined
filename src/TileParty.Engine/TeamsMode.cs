namespace TileParty.Engine;

/// <summary>
/// Teams (DESIGN.md §4.4): each team builds one shared grid; each player keeps their own rack.
/// Any teammate can place, move or return any tile on the team grid; a returned tile goes to the
/// returner's rack (shared tile movement already works that way). Draw and Done need every rack on
/// the team to be empty. Every player in the game still gets one tile per Draw.
/// </summary>
public sealed class TeamsMode : ClassicMode
{
    private readonly IReadOnlyDictionary<PlayerId, int> _teams;

    /// <param name="teams">Team number (1–4) for every player.</param>
    public TeamsMode(IReadOnlyDictionary<PlayerId, int> teams) => _teams = teams;

    public override string Name => "Teams";

    public int TeamOf(PlayerId player) => _teams[player];

    /// <summary>Owner ids for teams are the team number, so they never clash with player ids in other modes.</summary>
    public override OwnerId OwnerFor(PlayerId player) => new(TeamOf(player));

    private static IEnumerable<PlayerState> Teammates(GameState state, PlayerState player) =>
        state.ActivePlayers.Where(p => p.Owner == player.Owner);

    public override ActionResult CanDraw(GameState state, PlayerState player)
    {
        if (Teammates(state, player).Any(p => !p.Rack.IsEmpty)) return ActionResult.Reject(RejectReason.RackNotEmpty);
        return base.CanDraw(state, player);
    }

    /// <summary>Swap only from your own rack (§4.4), not from the shared grid.</summary>
    public override ActionResult CanSwap(GameState state, PlayerState player, TileId tile) =>
        player.Rack.Contains(tile) ? base.CanSwap(state, player, tile) : ActionResult.Reject(RejectReason.TileNotInRack);

    public override ActionResult CanDone(GameState state, PlayerState player)
    {
        if (Teammates(state, player).Any(p => !p.Rack.IsEmpty)) return ActionResult.Reject(RejectReason.RackNotEmpty);
        return base.CanDone(state, player);
    }

    public override ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now)
    {
        if (state.Settings.DonePenalty != DonePenaltyKind.Strict) return base.ApplyDone(state, player, now);

        // Strict: an invalid Done puts the whole team out (their grid and racks go back to the pool).
        var check = CanDone(state, player);
        if (!check.IsSuccess) return check;
        var validation = GridValidator.Validate(state.GridOf(player), state.Words);
        if (validation.IsValid) return base.ApplyDone(state, player, now);
        foreach (var mate in Teammates(state, player).ToList())
        {
            foreach (var t in mate.Rack.RemoveAll()) state.Pool.Return(t);
            mate.Status = PlayerStatus.Eliminated;
            state.Emit(new PlayerEliminated(mate.Id, state.Pool.Count));
        }
        foreach (var t in state.GridOf(player).RemoveAll()) state.Pool.Return(t);
        Game.EndIfNoActivePlayers(state, now);
        return ActionResult.Ok with { Validation = validation, Penalty = DonePenaltyApplied.Eliminated };
    }
}

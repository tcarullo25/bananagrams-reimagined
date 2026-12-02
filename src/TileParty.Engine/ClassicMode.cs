namespace TileParty.Engine;

/// <summary>Classic Online and Party (TV): every player races their own grid. Section 3 of DESIGN.md.</summary>
public class ClassicMode : IGameMode
{
    public const int SwapDrawCount = 3;

    public virtual string Name => "Classic";

    public virtual OwnerId OwnerFor(PlayerId player) => new(player.Value);

    public virtual int ParticipantCount(GameState state) => state.ActivePlayers.Count();

    // ---- Draw ---------------------------------------------------------------------------------

    public virtual ActionResult CanDraw(GameState state, PlayerState player)
    {
        if (!player.Rack.IsEmpty) return ActionResult.Reject(RejectReason.RackNotEmpty);
        if (state.Pool.Count < ParticipantCount(state)) return ActionResult.Reject(RejectReason.PoolTooSmall);
        var validation = GridValidator.Validate(state.GridOf(player), state.Words);
        return validation.IsValid ? ActionResult.Ok with { Validation = validation }
                                  : ActionResult.Reject(RejectReason.InvalidGrid, validation);
    }

    public virtual ActionResult ApplyDraw(GameState state, PlayerState player, DateTimeOffset now)
    {
        var check = CanDraw(state, player);
        if (!check.IsSuccess) return check;

        var recipients = state.ActivePlayers.ToList();
        var drawn = state.Pool.Draw(recipients.Count)!;
        for (int i = 0; i < recipients.Count; i++) recipients[i].Rack.Add(drawn[i]);

        state.RecordDraw(player.Id, now);
        state.Emit(new DrawHappened(player.Id, player.Owner, state.Pool.Count));
        return check;
    }

    // ---- Swap ---------------------------------------------------------------------------------

    public virtual ActionResult CanSwap(GameState state, PlayerState player, TileId tile)
    {
        if (!player.Rack.Contains(tile) && !state.GridOf(player).Contains(tile))
            return ActionResult.Reject(RejectReason.TileNotInRack);
        if (state.Pool.Count < SwapDrawCount) return ActionResult.Reject(RejectReason.PoolTooSmall);
        return ActionResult.Ok;
    }

    public virtual ActionResult ApplySwap(GameState state, PlayerState player, TileId tile, DateTimeOffset now)
    {
        var check = CanSwap(state, player, tile);
        if (!check.IsSuccess) return check;

        // Draw first, then return, so the player never gets the same tile straight back.
        var received = state.Pool.Draw(SwapDrawCount)!;
        if (!player.Rack.TryRemove(tile, out var returned)) state.GridOf(player).TryRemove(tile, out returned);
        state.Pool.Return(returned);
        player.Rack.AddRange(received);

        state.Emit(new SwapHappened(player.Id, state.Pool.Count));
        return ActionResult.Ok with { TilesReceived = received };
    }

    // ---- Done ---------------------------------------------------------------------------------

    public virtual ActionResult CanDone(GameState state, PlayerState player)
    {
        if (!player.Rack.IsEmpty) return ActionResult.Reject(RejectReason.RackNotEmpty);
        if (state.Pool.Count >= ParticipantCount(state)) return ActionResult.Reject(RejectReason.DoneNotAvailable);
        if (player.InvalidDoneGridVersion is { } v && v == state.GridOf(player).Version)
            return ActionResult.Reject(RejectReason.GridUnchanged);
        return ActionResult.Ok;
    }

    public virtual ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now)
    {
        var check = CanDone(state, player);
        if (!check.IsSuccess) return check;

        var grid = state.GridOf(player);
        var validation = GridValidator.Validate(grid, state.Words);
        if (validation.IsValid)
        {
            Game.EndRound(state, player.Owner, player.Id, now);
            return ActionResult.Ok with { Validation = validation };
        }

        // Invalid Done: the action is accepted (nothing to roll back) but a penalty applies.
        if (state.Settings.DonePenalty == DonePenaltyKind.Strict)
        {
            Game.ReturnAllTilesToPool(state, player);
            player.Status = PlayerStatus.Eliminated;
            state.Emit(new PlayerEliminated(player.Id, state.Pool.Count));
            Game.EndIfNoActivePlayers(state, now);
            return ActionResult.Ok with { Validation = validation, Penalty = DonePenaltyApplied.Eliminated };
        }

        player.FrozenUntil = now + state.Settings.FreezeDuration;
        player.InvalidDoneGridVersion = grid.Version;
        state.Emit(new PlayerFrozen(player.Id, player.FrozenUntil.Value, validation.InvalidWordTexts));
        return ActionResult.Ok with { Validation = validation, Penalty = DonePenaltyApplied.Frozen };
    }

    /// <summary>Nothing happens after a placement in Classic; Co-op refills the rack.</summary>
    public virtual void AfterPlace(GameState state, PlayerState player) { }

    // ---- Time ---------------------------------------------------------------------------------

    public virtual void Tick(GameState state, DateTimeOffset now)
    {
        foreach (var p in state.Players)
        {
            if (p.FrozenUntil is { } until && now >= until)
            {
                p.FrozenUntil = null;
                state.Emit(new PlayerUnfrozen(p.Id));
            }
        }
    }
}

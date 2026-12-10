namespace TileParty.Engine;

/// <summary>Co-op result: tiles that count, whether the whole grid was valid, time left, and 0–3 stars.</summary>
public sealed record CoopOutcome(int TilesTotal, int TilesScored, bool Completed, TimeSpan TimeLeft, int Stars);

/// <summary>
/// Co-op "Build Together" (DESIGN.md §4.5, variant A): everyone builds one grid from a shared pool
/// against the clock. Racks hold 7 and refill from the pool after every placement. Swap is 1 for 1
/// (the total stays fixed). The group finishes with DONE once the pool and every rack are empty;
/// otherwise the timer ends the round and only tiles in the valid part of the grid count.
/// </summary>
public sealed class CoopMode : ClassicMode
{
    public const int RackSize = 7;
    public static readonly OwnerId Group = new(0);

    public override string Name => "Co-op";

    public override OwnerId OwnerFor(PlayerId player) => Group;

    public override ActionResult CanDraw(GameState state, PlayerState player) =>
        ActionResult.Reject(RejectReason.NotSupportedInMode);

    public override void AfterPlace(GameState state, PlayerState player) => Refill(state, player);

    private static void Refill(GameState state, PlayerState player)
    {
        int want = RackSize - player.Rack.Count;
        if (want <= 0 || state.Pool.Count == 0) return;
        player.Rack.AddRange(state.Pool.Draw(Math.Min(want, state.Pool.Count))!);
    }

    public override ActionResult CanSwap(GameState state, PlayerState player, TileId tile)
    {
        if (!player.Rack.Contains(tile)) return ActionResult.Reject(RejectReason.TileNotInRack);
        return state.Pool.Count >= 1 ? ActionResult.Ok : ActionResult.Reject(RejectReason.PoolTooSmall);
    }

    /// <summary>1 for 1: the pool's size never changes, so the goal stays fixed.</summary>
    public override ActionResult ApplySwap(GameState state, PlayerState player, TileId tile, DateTimeOffset now)
    {
        var check = CanSwap(state, player, tile);
        if (!check.IsSuccess) return check;
        var received = state.Pool.Draw(1)!;
        player.Rack.TryRemove(tile, out var returned);
        state.Pool.Return(returned);
        player.Rack.AddRange(received);
        state.Emit(new SwapHappened(player.Id, state.Pool.Count));
        return ActionResult.Ok with { TilesReceived = received };
    }

    public override ActionResult CanDone(GameState state, PlayerState player)
    {
        if (state.ActivePlayers.Any(p => !p.Rack.IsEmpty)) return ActionResult.Reject(RejectReason.RackNotEmpty);
        if (state.Pool.Count > 0) return ActionResult.Reject(RejectReason.DoneNotAvailable);
        return ActionResult.Ok;
    }

    /// <summary>A valid grid finishes the round for everyone; an invalid one is just rejected (no penalty).</summary>
    public override ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now)
    {
        var check = CanDone(state, player);
        if (!check.IsSuccess) return check;
        var validation = state.ValidateGridOf(player);
        if (!validation.IsValid) return ActionResult.Reject(RejectReason.InvalidGrid, validation);
        state.CoopOutcome = Score(state, now, completed: true);
        state.EndRound(Group, player.Id, now);
        return ActionResult.Ok with { Validation = validation };
    }

    public override void Tick(GameState state, DateTimeOffset now)
    {
        base.Tick(state, now);
        // Racks only refill after a placement, so tiles a leaver put back would never reach someone
        // whose rack is already empty (nothing left to place). Top every rack up here too.
        if (state.Phase == GamePhase.Playing)
            foreach (var p in state.ActivePlayers) Refill(state, p);
        if (state.Settings.TimeLimit is { } limit && now - state.StartedAt >= limit && state.Phase == GamePhase.Playing)
        {
            state.CoopOutcome = Score(state, now, completed: false);
            state.EndRound(null, null, now);
        }
    }

    public static CoopOutcome Score(GameState state, DateTimeOffset now, bool completed)
    {
        int total = state.Settings.TileSet.Total;
        int scored = completed ? total : CountValidTiles(state.Grids[Group].Cells, state.Words);
        var left = state.Settings.TimeLimit is { } limit ? limit - (now - state.StartedAt) : TimeSpan.Zero;
        if (left < TimeSpan.Zero) left = TimeSpan.Zero;
        int stars = (scored * 2 >= total ? 1 : 0) + (completed ? 1 : 0) + (completed && left >= TimeSpan.FromMinutes(1) ? 1 : 0);
        return new CoopOutcome(total, scored, completed, left, stars);
    }

    /// <summary>
    /// Tiles that count when time runs out (edge case 11): those in the largest connected group of the
    /// grid that aren't part of any invalid word. Tiles still on racks never count.
    /// </summary>
    public static int CountValidTiles(IReadOnlyDictionary<Cell, Tile> cells, IWordList words)
    {
        var bad = GridValidator.ExtractWords(cells).Where(w => !words.Contains(w.Text)).SelectMany(w => w.Cells).ToHashSet();
        var good = cells.Keys.Where(c => !bad.Contains(c)).ToHashSet();
        int best = 0;
        var seen = new HashSet<Cell>();
        foreach (var start in good)
        {
            if (!seen.Add(start)) continue;
            int size = 0;
            var stack = new Stack<Cell>([start]);
            while (stack.Count > 0)
            {
                var c = stack.Pop();
                size++;
                foreach (var n in new[] { c.Left, c.Right, c.Up, c.Down })
                    if (good.Contains(n) && seen.Add(n)) stack.Push(n);
            }
            best = Math.Max(best, size);
        }
        // A lone tile isn't a word; it only counts as part of a group of 2+.
        return best >= 2 ? best : 0;
    }
}

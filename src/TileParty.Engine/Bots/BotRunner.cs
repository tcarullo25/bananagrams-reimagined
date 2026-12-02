namespace TileParty.Engine.Bots;

/// <summary>Applies a whole bot decision through the normal engine API (no pacing). Hosts that want
/// human-like pacing apply <see cref="BotPlace"/> one tile at a time instead.</summary>
public static class BotRunner
{
    /// <summary>
    /// For grids shared with teammates: lay a whole word in one action, and only if every word it touches
    /// is still valid on the grid as it is now (a teammate may have changed it since the bot looked).
    /// So a CPU never leaves a half-laid or clashing word on a shared grid.
    /// </summary>
    public static ActionResult PlaceChecked(Game game, PlayerId bot, BotPlace place, DateTimeOffset now)
    {
        var player = game.State.FindPlayer(bot);
        if (player is null) return ActionResult.Reject(RejectReason.UnknownPlayer);
        var cells = new Dictionary<Cell, Tile>(game.State.GridOf(player).Cells);
        foreach (var (tile, cell) in place.Placements)
        {
            if (!player.Rack.Contains(tile.Id)) return ActionResult.Reject(RejectReason.TileNotInRack);
            if (!cells.TryAdd(cell, tile)) return ActionResult.Reject(RejectReason.CellOccupied);
        }
        var placed = place.Placements.Select(p => p.Cell).ToHashSet();
        var touched = GridValidator.ExtractWords(cells).Where(w => w.Cells.Any(placed.Contains));
        if (touched.Any(w => !game.State.Words.Contains(w.Text))) return ActionResult.Reject(RejectReason.InvalidGrid);
        return game.MoveTiles(bot, place.Placements.Select(p => (p.Tile.Id, p.Cell)).ToList(), now);
    }

    /// <summary>A rearrangement on a shared grid is applied only if the whole grid would still be valid.</summary>
    public static ActionResult RearrangeChecked(Game game, PlayerId bot, BotRearrange re, DateTimeOffset now)
    {
        var player = game.State.FindPlayer(bot);
        if (player is null) return ActionResult.Reject(RejectReason.UnknownPlayer);
        var grid = game.State.GridOf(player);
        var moving = re.Moves.Select(m => m.Id).ToHashSet();
        var cells = grid.Cells.Where(kv => !moving.Contains(kv.Value.Id)).ToDictionary();
        foreach (var (id, to) in re.Moves)
        {
            var tile = grid.TryGetCell(id, out var at) ? grid.Cells[at] : player.Rack.Tiles.FirstOrDefault(t => t.Id == id);
            if (tile.Letter == default || !cells.TryAdd(to, tile)) return ActionResult.Reject(RejectReason.CellOccupied);
        }
        if (!GridValidator.Validate(cells, game.State.Words).IsValid) return ActionResult.Reject(RejectReason.InvalidGrid);
        return game.MoveTiles(bot, re.Moves, now);
    }

    public static ActionResult Apply(Game game, PlayerId bot, BotDecision decision, DateTimeOffset now)
    {
        switch (decision)
        {
            case BotPlace place:
                foreach (var (tile, cell) in place.Placements)
                {
                    var r = game.PlaceTile(bot, tile.Id, cell, now);
                    if (!r.IsSuccess) return r;
                }
                return ActionResult.Ok;
            case BotRearrange re: return game.MoveTiles(bot, re.Moves, now);
            case BotReturn ret:
                foreach (var id in ret.Tiles)
                {
                    var r = game.ReturnTile(bot, id, now);
                    if (!r.IsSuccess) return r;
                }
                return ActionResult.Ok;
            case BotSwap swap: return game.Swap(bot, swap.Tile, now);
            case BotDraw: return game.Draw(bot, now);
            case BotDone: return game.Done(bot, now);
            default: return ActionResult.Ok;
        }
    }
}

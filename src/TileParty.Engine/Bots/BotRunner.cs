namespace TileParty.Engine.Bots;

/// <summary>Applies a whole bot decision through the normal engine API (no pacing). Hosts that want
/// human-like pacing apply <see cref="BotPlace"/> one tile at a time instead.</summary>
public static class BotRunner
{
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

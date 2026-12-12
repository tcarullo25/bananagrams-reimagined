using TileParty.Engine;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// The grid one connection last heard, so it gets only what changed (<see cref="ClientEvents.GridPatched"/>)
/// instead of the whole grid on every move. On a shared grid (Teams, Co-op) of a big group, every teammate's
/// move used to send the whole grid to everyone: a 30-player Co-op round sent hundreds of MB.
/// </summary>
public sealed class SentGrid
{
    private int _owner = -1;
    private int _version = -1;
    private Dictionary<int, PlacedTileDto>? _tiles;
    private DateTimeOffset _at = DateTimeOffset.MinValue;

    /// <summary>Forget it, so the next update is the whole grid (reconnects, new rounds).</summary>
    public void Reset()
    {
        _owner = -1;
        _version = -1;
        _tiles = null;
        _at = DateTimeOffset.MinValue;
    }

    /// <summary>Records the grid as sent whole (a snapshot just carried it).</summary>
    public void Mark(int owner, Grid grid)
    {
        _owner = owner;
        _version = grid.Version;
        _tiles = RoomDtos.Grid(grid).ToDictionary(t => t.Id);
    }

    /// <summary>
    /// The message to send now, if the grid changed and the last one went out at least <paramref name="minGap"/>
    /// ago (a held-back change goes out on a later command or the tick): the changes when they're smaller than
    /// the grid, else the whole grid.
    /// </summary>
    public (string Method, object Dto)? Take(int owner, Grid grid, DateTimeOffset now, TimeSpan minGap)
    {
        if (owner == _owner && grid.Version == _version) return null;
        if (now - _at < minGap) return null;
        var tiles = RoomDtos.Grid(grid);
        var before = owner == _owner ? _tiles : null;
        _owner = owner;
        _version = grid.Version;
        _tiles = tiles.ToDictionary(t => t.Id);
        _at = now;
        if (before is not null)
        {
            var changed = tiles.Where(t => !before.TryGetValue(t.Id, out var old) || old != t).ToList();
            var removed = before.Keys.Where(id => !_tiles.ContainsKey(id)).ToList();
            if (changed.Count + removed.Count < tiles.Count)
                return (ClientEvents.GridPatched, new GridPatchedDto(owner, grid.Version, changed, removed));
        }
        return (ClientEvents.GridChanged, new GridChangedDto(owner, grid.Version, tiles));
    }
}

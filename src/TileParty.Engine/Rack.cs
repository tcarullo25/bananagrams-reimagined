namespace TileParty.Engine;

/// <summary>Tiles in a player's hand, not yet placed.</summary>
public sealed class Rack
{
    private readonly List<Tile> _tiles = new();

    public IReadOnlyList<Tile> Tiles => _tiles;
    public int Count => _tiles.Count;
    public bool IsEmpty => _tiles.Count == 0;

    public void Add(Tile tile) => _tiles.Add(tile);
    public void AddRange(IEnumerable<Tile> tiles) => _tiles.AddRange(tiles);

    public bool Contains(TileId id) => _tiles.Exists(t => t.Id == id);

    public bool TryRemove(TileId id, out Tile tile)
    {
        int index = _tiles.FindIndex(t => t.Id == id);
        if (index < 0) { tile = default; return false; }
        tile = _tiles[index];
        _tiles.RemoveAt(index);
        return true;
    }

    public IReadOnlyList<Tile> RemoveAll()
    {
        var all = _tiles.ToList();
        _tiles.Clear();
        return all;
    }
}

namespace TileParty.Engine;

/// <summary>The face-down Pool. Draws pick uniformly at random using a seeded RNG.</summary>
public sealed class TileBag
{
    private readonly List<Tile> _tiles;
    private readonly SeededRandom _rng;

    public TileBag(IEnumerable<Tile> tiles, SeededRandom rng)
    {
        _tiles = tiles.ToList();
        _rng = rng;
    }

    public int Count => _tiles.Count;

    /// <summary>Removes and returns <paramref name="n"/> random tiles, or null if the bag holds fewer.</summary>
    public IReadOnlyList<Tile>? Draw(int n)
    {
        if (n < 0 || n > _tiles.Count) return null;
        var drawn = new List<Tile>(n);
        for (int i = 0; i < n; i++)
        {
            int index = _rng.Next(_tiles.Count);
            drawn.Add(_tiles[index]);
            int last = _tiles.Count - 1;
            _tiles[index] = _tiles[last];
            _tiles.RemoveAt(last);
        }
        return drawn;
    }

    /// <summary>Returns a tile to the pool. Draws are random, so position does not matter.</summary>
    public void Return(Tile tile) => _tiles.Add(tile);

    public bool Contains(TileId id) => _tiles.Exists(t => t.Id == id);

    internal IReadOnlyList<Tile> Tiles => _tiles;

    /// <summary>Test hook: removes a specific letter from the pool.</summary>
    internal Tile? TakeLetter(char letter)
    {
        int index = _tiles.FindIndex(t => t.Letter == letter);
        if (index < 0) return null;
        var tile = _tiles[index];
        _tiles.RemoveAt(index);
        return tile;
    }
}

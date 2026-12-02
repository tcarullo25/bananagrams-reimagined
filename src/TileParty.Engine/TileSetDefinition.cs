using System.Collections.Frozen;

namespace TileParty.Engine;

public sealed class TileSetDefinition
{
    public string Name { get; }
    public FrozenDictionary<char, int> Counts { get; }
    public int Total { get; }

    public TileSetDefinition(string name, IReadOnlyDictionary<char, int> counts)
    {
        foreach (var (letter, count) in counts)
        {
            if (letter is < 'A' or > 'Z') throw new ArgumentException($"Letter '{letter}' must be A–Z.", nameof(counts));
            if (count < 0) throw new ArgumentException($"Count for '{letter}' must be non-negative.", nameof(counts));
        }
        Name = name;
        Counts = counts.ToFrozenDictionary();
        Total = counts.Values.Sum();
    }

    public static TileSetDefinition Standard { get; } = new("Standard", new Dictionary<char, int>
    {
        ['A'] = 13, ['B'] = 3, ['C'] = 3, ['D'] = 6, ['E'] = 18, ['F'] = 3, ['G'] = 4, ['H'] = 3, ['I'] = 12,
        ['J'] = 2, ['K'] = 2, ['L'] = 5, ['M'] = 3, ['N'] = 8, ['O'] = 11, ['P'] = 3, ['Q'] = 2, ['R'] = 9,
        ['S'] = 6, ['T'] = 9, ['U'] = 6, ['V'] = 3, ['W'] = 3, ['X'] = 2, ['Y'] = 3, ['Z'] = 2,
    });

    public static TileSetDefinition Double { get; } =
        new("Double", Standard.Counts.ToDictionary(kv => kv.Key, kv => kv.Value * 2));

    /// <summary>Creates the tiles in a stable order (A..Z) with ids 0..Total-1.</summary>
    public IReadOnlyList<Tile> CreateTiles()
    {
        var tiles = new List<Tile>(Total);
        int id = 0;
        foreach (var letter in Counts.Keys.Order())
            for (int i = 0; i < Counts[letter]; i++)
                tiles.Add(new Tile(new TileId(id++), letter));
        return tiles;
    }
}

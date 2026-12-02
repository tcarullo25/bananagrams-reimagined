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

    /// <summary>
    /// A set of exactly <paramref name="total"/> tiles with this set's letter mix, scaled by largest
    /// remainder. Sets of 52+ tiles keep at least one of every letter.
    /// </summary>
    public TileSetDefinition Scaled(int total)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(total);
        if (total == Total) return this;
        var letters = Counts.Keys.Order().ToList();
        var exact = letters.ToDictionary(l => l, l => (double)Counts[l] / Total * total);
        var counts = letters.ToDictionary(l => l, l => (int)Math.Floor(exact[l]));
        int left = total - counts.Values.Sum();
        foreach (var l in letters.OrderByDescending(l => exact[l] - Math.Floor(exact[l])).ThenBy(l => l).Take(left))
            counts[l]++;
        if (total >= 52)
        {
            // Every letter at least once, paid for by the most plentiful letter.
            foreach (var l in letters.Where(l => Counts[l] > 0 && counts[l] == 0))
            {
                counts[l] = 1;
                var richest = letters.OrderByDescending(x => counts[x]).ThenBy(x => x).First();
                counts[richest]--;
            }
        }
        return new TileSetDefinition($"{Name} ×{total}", counts);
    }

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

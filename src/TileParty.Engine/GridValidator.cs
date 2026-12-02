namespace TileParty.Engine;

public enum WordDirection { Across, Down }

/// <summary>A maximal run of 2+ letters on a grid.</summary>
public sealed record GridWord(string Text, WordDirection Direction, IReadOnlyList<Cell> Cells)
{
    public Cell Start => Cells[0];
}

public sealed record ValidationResult(
    bool IsValid,
    bool IsConnected,
    int TileCount,
    IReadOnlyList<GridWord> Words,
    IReadOnlyList<GridWord> InvalidWords)
{
    public IReadOnlyList<string> InvalidWordTexts => InvalidWords.Select(w => w.Text).ToList();
}

public static class GridValidator
{
    /// <summary>
    /// A grid is valid when it has 2+ tiles, forms one 4-connected component, and every maximal
    /// across/down run of 2+ letters is a word (read left→right and top→bottom only).
    /// </summary>
    public static ValidationResult Validate(Grid grid, IWordList words) => Validate(grid.Cells, words);

    public static ValidationResult Validate(IReadOnlyDictionary<Cell, Tile> cells, IWordList words)
    {
        bool connected = IsConnected(cells);
        var all = ExtractWords(cells);
        var invalid = all.Where(w => !words.Contains(w.Text)).ToList();
        bool valid = cells.Count >= 2 && connected && invalid.Count == 0;
        return new ValidationResult(valid, connected, cells.Count, all, invalid);
    }

    public static IReadOnlyList<GridWord> ExtractWords(IReadOnlyDictionary<Cell, Tile> cells)
    {
        var result = new List<GridWord>();
        // Deterministic order: top-to-bottom, left-to-right.
        foreach (var start in cells.Keys.OrderBy(c => c.Y).ThenBy(c => c.X))
        {
            if (!cells.ContainsKey(start.Left) && cells.ContainsKey(start.Right))
                result.Add(ReadRun(cells, start, WordDirection.Across));
            if (!cells.ContainsKey(start.Up) && cells.ContainsKey(start.Down))
                result.Add(ReadRun(cells, start, WordDirection.Down));
        }
        return result;
    }

    private static GridWord ReadRun(IReadOnlyDictionary<Cell, Tile> cells, Cell start, WordDirection dir)
    {
        var run = new List<Cell>();
        var chars = new System.Text.StringBuilder();
        for (var c = start; cells.TryGetValue(c, out var tile); c = dir == WordDirection.Across ? c.Right : c.Down)
        {
            run.Add(c);
            chars.Append(tile.Letter);
        }
        return new GridWord(chars.ToString(), dir, run);
    }

    private static bool IsConnected(IReadOnlyDictionary<Cell, Tile> cells)
    {
        if (cells.Count == 0) return false;
        var seen = new HashSet<Cell>();
        var stack = new Stack<Cell>();
        var first = cells.Keys.First();
        stack.Push(first);
        seen.Add(first);
        while (stack.Count > 0)
        {
            var c = stack.Pop();
            foreach (var n in new[] { c.Left, c.Right, c.Up, c.Down })
                if (cells.ContainsKey(n) && seen.Add(n)) stack.Push(n);
        }
        return seen.Count == cells.Count;
    }
}

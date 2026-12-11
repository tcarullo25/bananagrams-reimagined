namespace TileParty.Engine.Bots;

/// <summary>
/// A CPU player's decision-making. Pure and deterministic for a given seed: it sees a
/// <see cref="BotView"/> and returns one <see cref="BotDecision"/>. The host applies decisions
/// through the normal engine API, so a bot can never break a rule a human couldn't.
///
/// Strategy: lay the best word across or along a run already on its grid (or an opening word),
/// checking only the lines it touches. When nothing fits, lift a loose word off the grid and
/// rebuild around the leftovers, or rebuild everything; failing that, swap its worst tile.
/// </summary>
public sealed class BotBrain(BotLexicon lexicon, IWordList dictionary, BotProfile profile, SeededRandom rng)
{
    // The rules in force for the current decision (the dictionary plus the game's shortest-word limit).
    private readonly IWordList _dictionary = dictionary;
    private IWordList words = dictionary;
    private int _minLen = 2;

    private const int FullRebuildMaxTiles = 40;

    public BotProfile Profile => profile;

    public BotDecision Decide(BotView v)
    {
        _minLen = Math.Max(2, v.MinWordLength);
        _theme = v.Theme?.Theme;
        words = WordList.WithMinLength(_dictionary, _minLen);

        var grid = new Dictionary<Cell, Tile>(v.Grid);

        bool gridValid = grid.Count == 0 || GridValidator.Validate(grid, words).IsValid;

        bool canDraw = v.DrawSupported && v.PoolCount >= v.Participants;
        // Theme Race: until the grid has enough theme words, lay theme words first.
        var themeLexicon = gridValid ? ThemeLexiconFor(v.Theme, grid) : null;
        bool themeBlocks = themeLexicon is not null && v.Theme!.AppliesTo(draw: canDraw);

        // On a shared (team) grid, teammates' half-built words are theirs: only add, never rearrange.
        if (v.SharedGrid)
        {
            if (v.Rack.Count == 0)
            {
                if (grid.Count == 0 || !gridValid || themeBlocks) return new BotWait(); // let teammates finish (or theme) it
                return canDraw ? new BotDraw() : new BotDone();
            }
            if (!gridValid) return new BotWait(); // a teammate is mid-word
            if (themeLexicon is not null && FindThemePlacement(grid, v.Rack, themeLexicon) is { } tp) return new BotPlace(OrderForPlacement(tp), tp.Word);
            if (FindPlacement(grid, v.Rack, profile.TopChoices) is { } sp) return new BotPlace(OrderForPlacement(sp), sp.Word);
            if (v.PoolCount >= ClassicMode.SwapDrawCount) return new BotSwap(WorstTile(v.Rack).Id);
            return new BotWait();
        }

        // A broken grid of our own (e.g. an interrupted placement) gets rebuilt before anything else.
        if (!gridValid)
        {
            if (Rebuild(grid, v.Rack, profile.RepairAttempts) is { } fix) return new BotRearrange(fix);
            return new BotReturn(grid.Values.Select(t => t.Id).ToList()); // clear it and start again
        }

        if (v.Rack.Count == 0)
        {
            if (grid.Count == 0) return new BotWait();
            if (themeBlocks) return ThemeRepair(grid, v.Rack, themeLexicon!, v.Theme!.Theme) ?? LiftLooseWord(grid, v.Theme!.Theme);
            return canDraw ? new BotDraw() : new BotDone();
        }

        if (themeLexicon is not null)
        {
            if (FindThemePlacement(grid, v.Rack, themeLexicon) is { } tp) return new BotPlace(OrderForPlacement(tp), tp.Word);
            if (ThemeRepair(grid, v.Rack, themeLexicon, v.Theme!.Theme) is { } tr) return tr;
            // Lifted words and still nothing on theme: fresh letters beat laying the same word again.
            if (_themeLifts >= 2 && v.PoolCount >= ClassicMode.SwapDrawCount && !v.SharedGrid) return new BotSwap(WorstTile(v.Rack).Id);
        }
        else _themeLifts = 0;

        if (FindPlacement(grid, v.Rack, profile.TopChoices) is { } p)
            return new BotPlace(OrderForPlacement(p), p.Word);

        // Stuck. If swapping isn't possible (pool under 3), rearranging is the only way out: try harder.
        bool canSwap = v.PoolCount >= ClassicMode.SwapDrawCount;
        if (Repair(grid, v.Rack, endgame: !canSwap) is { } moves) return new BotRearrange(moves);
        if (canSwap) return new BotSwap(WorstTile(v.Rack).Id);
        return new BotWait();
    }

    // ---- Placement search ---------------------------------------------------------------------

    internal sealed record Placement(string Word, Cell RunStart, int Dx, int Dy, List<(Tile Tile, Cell Cell)> New, double Score);

    private readonly record struct Run(Cell Start, int Dx, int Dy, string Text);

    internal Placement? FindPlacement(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, int topChoices, int? budget = null) =>
        // With a big rack the budget can run out on long words that don't fit a crowded grid; short ones
        // nearly always fit somewhere, so try those before giving up (and swapping, which makes it worse).
        FindPlacementWithin(grid, rack, topChoices, budget, profile.MaxWordLength)
        ?? (profile.MaxWordLength > 5 ? FindPlacementWithin(grid, rack, topChoices, budget, 5) : null);

    private Placement? FindPlacementWithin(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, int topChoices, int? budget, int maxWord,
        BotLexicon? from = null)
    {
        var lex = from ?? lexicon;
        var rackCounts = new byte[26];
        foreach (var t in rack) rackCounts[t.Letter - 'A']++;
        var found = new List<Placement>();
        int searchBudget = budget ?? profile.SearchBudget;

        if (grid.Count == 0)
        {
            for (int i = 0; i < lex.Words.Length && searchBudget > 0; i++)
            {
                var w = lex.Words[i];
                if (w.Length > maxWord || w.Length < _minLen || w.Length > rack.Count || !Fits(lex.Counts[i], rackCounts)) continue;
                searchBudget--;
                var cells = Enumerable.Range(0, w.Length).Select(k => new Cell(k - w.Length / 2, 0)).ToList();
                var tiles = AssignTiles(rack, w);
                var placed = tiles.Zip(cells).Select(z => (z.First, z.Second)).ToList();
                found.Add(new Placement(w, cells[0], 1, 0, placed, Score(w, placed)));
            }
            return Pick(found, topChoices);
        }

        var runs = Runs(grid);
        int maxRun = runs.Max(r => r.Text.Length);
        var bounds = GridBounds.Of(grid.Keys)!.Value;

        // Words whose letters, beyond what the rack holds, could all come from one run.
        // Each keeps a bitmask of its excess letters so most runs reject it with one AND.
        // Bucketed by how many letters they need from the board: a run of length n only scans buckets 0..n.
        var byExcess = new List<(int Index, byte[]? Excess, int Mask)>[maxRun + 1];
        for (int b = 0; b <= maxRun; b++) byExcess[b] = new();
        int maxLen = rack.Count + maxRun;
        for (int i = 0; i < lex.Words.Length; i++)
        {
            if (lex.Words[i].Length > maxLen) continue;
            var c = lex.Counts[i];
            int total = 0, mask = 0;
            byte[]? excess = null;
            for (int l = 0; l < 26; l++)
            {
                int e = c[l] - rackCounts[l];
                if (e <= 0) continue;
                total += e;
                if (total > maxRun) break;
                (excess ??= new byte[26])[l] = (byte)e;
                mask |= 1 << l;
            }
            if (total <= maxRun) byExcess[total].Add((i, excess, mask));
        }

        int complete = 0;
        foreach (var run in Shuffle(runs))
        {
            var tCounts = BotLexicon.LetterCounts(run.Text);
            int tMask = 0;
            foreach (var ch in run.Text) tMask |= 1 << (ch - 'A');
            for (int bucket = 0; bucket <= run.Text.Length; bucket++)
            foreach (var (index, excess, mask) in byExcess[bucket])
            {
                if ((mask & ~tMask) != 0) continue;
                var w = lex.Words[index];
                if (w.Length <= run.Text.Length || w.Length < _minLen) continue;
                if (w.Length > maxWord && w.Length > run.Text.Length + 2) continue;
                if (excess is not null && !Fits(excess, tCounts)) continue;
                if (!RackCoversRest(lex.Counts[index], tCounts, rackCounts)) continue;
                for (int at = w.IndexOf(run.Text, StringComparison.Ordinal); at >= 0;
                     at = at + 1 < w.Length ? w.IndexOf(run.Text, at + 1, StringComparison.Ordinal) : -1)
                {
                    if (--searchBudget < 0) return Pick(found, topChoices);
                    if (TryLay(grid, bounds, run, w, at, rack) is { } p)
                    {
                        found.Add(p);
                        // Nothing can beat using every tile on the rack: stop once there are enough such options.
                        if (p.New.Count == rack.Count && ++complete >= topChoices) return Pick(found, topChoices);
                    }
                }
            }
        }
        return Pick(found, topChoices);
    }

    /// <summary>Checks laying <paramref name="w"/> along a run with the run at offset <paramref name="at"/>.</summary>
    private Placement? TryLay(Dictionary<Cell, Tile> grid, GridBounds bounds, Run run, string w, int at, IReadOnlyList<Tile> rack)
    {
        int dx = run.Dx, dy = run.Dy;
        var start = new Cell(run.Start.X - at * dx, run.Start.Y - at * dy);
        var end = new Cell(start.X + (w.Length - 1) * dx, start.Y + (w.Length - 1) * dy);
        if (grid.ContainsKey(new Cell(start.X - dx, start.Y - dy)) || grid.ContainsKey(new Cell(end.X + dx, end.Y + dy)))
            return null;

        var newCells = new List<(Cell Cell, char Letter)>();
        for (int k = 0; k < w.Length; k++)
        {
            if (k >= at && k < at + run.Text.Length) continue;
            var cell = new Cell(start.X + k * dx, start.Y + k * dy);
            if (grid.ContainsKey(cell)) return null;
            if (!CrossWordOk(grid, cell, w[k], dy, dx)) return null;
            newCells.Add((cell, w[k]));
        }

        int minX = Math.Min(bounds.MinX, Math.Min(start.X, end.X)), maxX = Math.Max(bounds.MaxX, Math.Max(start.X, end.X));
        int minY = Math.Min(bounds.MinY, Math.Min(start.Y, end.Y)), maxY = Math.Max(bounds.MaxY, Math.Max(start.Y, end.Y));
        if (maxX - minX + 1 > Grid.MaxSpan || maxY - minY + 1 > Grid.MaxSpan) return null;

        var tiles = AssignTiles(rack, new string(newCells.Select(n => n.Letter).ToArray()));
        var placed = tiles.Zip(newCells).Select(z => (z.First, z.Second.Cell)).ToList();
        return new Placement(w, run.Start, dx, dy, placed, Score(w, placed));
    }

    /// <summary>The perpendicular word through a new letter (if any) must be a word.</summary>
    private bool CrossWordOk(Dictionary<Cell, Tile> grid, Cell cell, char letter, int px, int py)
    {
        var first = cell;
        while (grid.ContainsKey(new Cell(first.X - px, first.Y - py))) first = new Cell(first.X - px, first.Y - py);
        var last = cell;
        while (grid.ContainsKey(new Cell(last.X + px, last.Y + py))) last = new Cell(last.X + px, last.Y + py);
        if (first == cell && last == cell) return true;
        int len = Math.Abs(last.X - first.X) + Math.Abs(last.Y - first.Y) + 1;
        Span<char> buf = stackalloc char[len];
        for (int i = 0; i < len; i++)
        {
            var c = new Cell(first.X + i * px, first.Y + i * py);
            buf[i] = c == cell ? letter : grid[c].Letter;
        }
        return words.Contains(new string(buf));
    }

    private static List<Run> Runs(Dictionary<Cell, Tile> grid)
    {
        var runs = new List<Run>();
        foreach (var cell in grid.Keys.OrderBy(c => c.Y).ThenBy(c => c.X))
        {
            foreach (var (dx, dy) in new[] { (1, 0), (0, 1) })
            {
                if (grid.ContainsKey(new Cell(cell.X - dx, cell.Y - dy))) continue;
                var text = new System.Text.StringBuilder();
                for (var c = cell; grid.TryGetValue(c, out var t); c = new Cell(c.X + dx, c.Y + dy)) text.Append(t.Letter);
                runs.Add(new Run(cell, dx, dy, text.ToString()));
            }
        }
        return runs;
    }

    // ---- Theme Race -----------------------------------------------------------------------------

    private string? _themeId;
    private BotLexicon? _themeAll;
    /// <summary>This round's theme: repairs keep its words where they are.</summary>
    private Theme? _theme;
    /// <summary>Times in a row the CPU lifted words to make room for a theme word; each lift takes more.</summary>
    private int _themeLifts;

    /// <summary>
    /// While the grid is short of theme words: the theme words not on it yet (a repeat doesn't count),
    /// as a small lexicon to search first. Null when there's no theme or it's met.
    /// </summary>
    private BotLexicon? ThemeLexiconFor(ThemeRule? rule, Dictionary<Cell, Tile> grid)
    {
        if (rule is null) return null;
        var onGrid = rule.Theme.WordsOn(grid);
        if (onGrid.Count >= rule.WordsNeeded) return null;
        if (_themeId != rule.Theme.Id)
        {
            _themeId = rule.Theme.Id;
            _themeAll = new BotLexicon(rule.Theme.Words.Where(words.Contains));
        }
        return onGrid.Count == 0 ? _themeAll : new BotLexicon(_themeAll!.Words.Except(onGrid));
    }

    /// <summary>A theme word laid along the grid (or as the opening word). Searches the whole small list.</summary>
    private Placement? FindThemePlacement(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, BotLexicon theme) =>
        FindPlacementWithin(grid, rack, profile.TopChoices, profile.SearchBudget, Math.Max(profile.MaxWordLength, 7), theme);

    /// <summary>
    /// Lift a loose word that isn't on theme and rebuild with a theme word first, then the rest.
    /// How a CPU with an empty rack (or nothing that fits) earns its missing theme words.
    /// </summary>
    private BotRearrange? ThemeRepair(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, BotLexicon themeLexicon, Theme theme)
    {
        _repairSearches = RepairSearchAllowance * 2;
        var shared = SharedCells(grid);
        int attempts = profile.RepairAttempts * 2;
        foreach (var word in Shuffle(GridValidator.ExtractWords(grid).Where(w => !theme.Contains(w.Text)).ToList()))
        {
            if (attempts-- <= 0) break;
            var free = word.Cells.Where(c => !shared.Contains(c)).ToList();
            if (free.Count == 0) continue;
            var rest = grid.Where(kv => !free.Contains(kv.Key)).ToDictionary();
            if (rest.Count > 0 && !GridValidator.Validate(rest, words).IsValid) continue;
            var pool = rack.Concat(free.Select(c => grid[c])).ToList();
            if (FindThemePlacement(rest, pool, themeLexicon) is not { } tp) continue;
            foreach (var (tile, cell) in tp.New) { rest[cell] = tile; pool.Remove(tile); }
            var moves = tp.New.Select(n => (n.Tile.Id, n.Cell)).ToList();
            if (pool.Count > 0)
            {
                if (Fill(rest, pool) is not { } more) continue;
                moves.AddRange(more);
            }
            return new BotRearrange(moves);
        }
        return null;
    }

    /// <summary>
    /// Last resort: take loose words that aren't on theme back to the rack, more each time it happens
    /// in a row, so the rack gains enough letters for a theme word (and doesn't re-lay the same word).
    /// </summary>
    private BotDecision LiftLooseWord(Dictionary<Cell, Tile> grid, Theme theme)
    {
        _themeLifts++;
        var shared = SharedCells(grid);
        var lifted = new HashSet<Cell>();
        foreach (var word in Shuffle(GridValidator.ExtractWords(grid).Where(w => !theme.Contains(w.Text)).ToList()))
        {
            if (lifted.Count > 0 && lifted.Count >= _themeLifts * 3) break;
            var free = word.Cells.Where(c => !shared.Contains(c) && !lifted.Contains(c)).ToList();
            if (free.Count == 0 || lifted.Count + free.Count == grid.Count) continue;
            var rest = grid.Where(kv => !lifted.Contains(kv.Key) && !free.Contains(kv.Key)).ToDictionary();
            if (!GridValidator.Validate(rest, words).IsValid) continue;
            lifted.UnionWith(free);
        }
        if (lifted.Count == 0) return new BotReturn(grid.Values.Select(t => t.Id).ToList()); // start over
        return new BotReturn(lifted.Select(c => grid[c].Id).ToList());
    }

    // ---- Repair: rearrange when nothing fits --------------------------------------------------

    /// <summary>Placement searches a single repair may spend (repairs are the expensive path).</summary>
    private int _repairSearches;
    private int RepairSearchAllowance => profile.Difficulty switch
    {
        BotDifficulty.Easy => 8, BotDifficulty.Medium => 16, _ => 24,
    };

    private IReadOnlyList<(TileId, Cell)>? Repair(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, bool endgame = false)
    {
        // In the endgame (no swapping) there's nothing else to fall back on, so spend more effort.
        int effort = endgame ? 4 : 1;
        int attempts = profile.RepairAttempts * effort;
        _repairSearches = RepairSearchAllowance * effort;

        // 1. Lift a loose word (its tiles that aren't part of a crossing word) and rebuild around the leftovers.
        var shared = SharedCells(grid);
        var loose = new List<List<Cell>>();
        foreach (var word in Shuffle(GridValidator.ExtractWords(grid).Where(w => _theme?.Contains(w.Text) != true).ToList()))
        {
            if (attempts <= 0) break;
            var free = word.Cells.Where(c => !shared.Contains(c)).ToList();
            if (free.Count == 0) continue;
            var rest = grid.Where(kv => !free.Contains(kv.Key)).ToDictionary();
            if (rest.Count > 0 && !GridValidator.Validate(rest, words).IsValid) continue;
            loose.Add(free);
            attempts--;
            var pool = rack.Concat(free.Select(c => grid[c])).ToList();
            if (Fill(rest, pool) is { } moves) return moves;
        }

        // 1b. Endgame: lift two loose words at once (more letters to rebuild with, e.g. to fit a Z).
        if (endgame)
        {
            for (int i = 0; i < loose.Count && attempts > 0; i++)
            for (int j = i + 1; j < loose.Count && attempts > 0; j++)
            {
                var free = loose[i].Union(loose[j]).ToHashSet();
                var rest = grid.Where(kv => !free.Contains(kv.Key)).ToDictionary();
                if (rest.Count > 0 && !GridValidator.Validate(rest, words).IsValid) continue;
                attempts--;
                var pool = rack.Concat(free.Select(c => grid[c])).ToList();
                if (Fill(rest, pool) is { } moves) return moves;
            }
        }

        // 2. Start over with every tile (only for modest tile counts: it's the expensive option).
        return Rebuild(grid, rack, attempts);
    }

    private IReadOnlyList<(TileId, Cell)>? Rebuild(Dictionary<Cell, Tile> grid, IReadOnlyList<Tile> rack, int attempts)
    {
        if (_repairSearches <= 0) _repairSearches = RepairSearchAllowance;
        var all = grid.Values.Concat(rack).ToList();
        if (all.Count > FullRebuildMaxTiles) return null;
        for (int i = 0; i < attempts; i++)
            if (Fill(new Dictionary<Cell, Tile>(), all) is { } moves) return moves;
        return null;
    }

    /// <summary>Greedily places every tile of <paramref name="pool"/> onto <paramref name="grid"/>, or returns null.</summary>
    private List<(TileId, Cell)>? Fill(Dictionary<Cell, Tile> grid, List<Tile> pool)
    {
        grid = new Dictionary<Cell, Tile>(grid);
        pool = pool.ToList();
        var moves = new List<(TileId, Cell)>();
        while (pool.Count > 0)
        {
            if (--_repairSearches < 0) return null;
            var p = FindPlacement(grid, pool, topChoices: 3, budget: profile.SearchBudget / 8);
            if (p is null) return null;
            foreach (var (tile, cell) in p.New)
            {
                grid[cell] = tile;
                pool.Remove(tile);
                moves.Add((tile.Id, cell));
            }
        }
        return moves;
    }

    private static HashSet<Cell> SharedCells(Dictionary<Cell, Tile> grid)
    {
        bool Has(int x, int y) => grid.ContainsKey(new Cell(x, y));
        return grid.Keys.Where(c => (Has(c.X - 1, c.Y) || Has(c.X + 1, c.Y)) && (Has(c.X, c.Y - 1) || Has(c.X, c.Y + 1))).ToHashSet();
    }

    // ---- Helpers ------------------------------------------------------------------------------

    /// <summary>How awkward a letter is to play. Bots spend these eagerly and swap them first.</summary>
    internal static int Awkwardness(char c) => c switch
    {
        'Q' => 12, 'Z' or 'J' => 9, 'X' => 8, 'K' or 'V' => 5, 'W' => 4,
        'Y' or 'F' or 'H' or 'B' => 3, 'C' or 'M' or 'P' or 'G' => 2, _ => 0,
    };

    private static double Score(string word, List<(Tile Tile, Cell Cell)> placed) =>
        placed.Count * 10 + placed.Sum(p => Awkwardness(p.Tile.Letter)) + word.Length;

    private Placement? Pick(List<Placement> found, int topChoices)
    {
        if (found.Count == 0) return null;
        found.Sort((a, b) => b.Score.CompareTo(a.Score));
        return found[rng.Next(Math.Min(topChoices, found.Count))];
    }

    private static Tile WorstTile(IReadOnlyList<Tile> rack) =>
        rack.OrderByDescending(t => Awkwardness(t.Letter))
            .ThenByDescending(t => rack.Count(o => o.Letter == t.Letter))
            .ThenBy(t => t.Id.Value)
            .First();

    /// <summary>Place tiles nearest the existing run first, so the grid stays connected as they go down.</summary>
    private static List<(Tile, Cell)> OrderForPlacement(Placement p) =>
        p.New.OrderBy(n => Math.Abs(n.Cell.X - p.RunStart.X) + Math.Abs(n.Cell.Y - p.RunStart.Y)).ToList();

    private static List<Tile> AssignTiles(IReadOnlyList<Tile> rack, string letters)
    {
        var available = rack.ToList();
        var result = new List<Tile>(letters.Length);
        foreach (var ch in letters)
        {
            int i = available.FindIndex(t => t.Letter == ch);
            result.Add(available[i]);
            available.RemoveAt(i);
        }
        return result;
    }

    private static bool Fits(byte[] need, byte[] have)
    {
        for (int i = 0; i < 26; i++) if (need[i] > have[i]) return false;
        return true;
    }

    private static bool RackCoversRest(byte[] word, byte[] run, byte[] rack)
    {
        for (int i = 0; i < 26; i++) if (word[i] - run[i] > rack[i]) return false;
        return true;
    }

    private List<T> Shuffle<T>(List<T> items)
    {
        for (int i = items.Count - 1; i > 0; i--)
        {
            int j = rng.Next(i + 1);
            (items[i], items[j]) = (items[j], items[i]);
        }
        return items;
    }
}

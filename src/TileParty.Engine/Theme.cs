using System.Collections.Frozen;

namespace TileParty.Engine;

/// <summary>
/// A word theme (Holidays, Food, …) for Theme Race. <see cref="Words"/> is the full set that counts:
/// the listed words that are in the dictionary plus their plurals (+S / +ES) that are too, so the
/// engine, CPUs and phones all agree with one set lookup.
/// </summary>
public sealed class Theme
{
    /// <summary>Theme words are 3+ letters: two-letter words are too easy to stamp down.</summary>
    public const int MinWordLength = 3;

    private readonly FrozenSet<string> _words;

    private Theme(string id, string name, string blurb, FrozenSet<string> words)
    {
        Id = id;
        Name = name;
        Blurb = blurb;
        _words = words;
    }

    public string Id { get; }
    public string Name { get; }
    public string Blurb { get; }

    /// <summary>Every word that counts, in A→Z order.</summary>
    public IReadOnlyList<string> Words => _words.Order(StringComparer.Ordinal).ToList();

    public int Count => _words.Count;

    public bool Contains(string word) => _words.Contains(word);

    /// <summary>
    /// Builds a theme from its listed words: keeps those in <paramref name="dictionary"/> (3+ letters)
    /// and adds their +S / +ES forms that are in it too.
    /// </summary>
    public static Theme Create(string id, string name, string blurb, IEnumerable<string> listed, IWordList dictionary)
    {
        var set = new HashSet<string>(StringComparer.Ordinal);
        foreach (var raw in listed)
        {
            if (WordList.NormalizeWord(raw) is not { Length: >= MinWordLength } w || !dictionary.Contains(w)) continue;
            set.Add(w);
            foreach (var plural in new[] { w + "S", w + "ES" })
                if (dictionary.Contains(plural)) set.Add(plural);
        }
        return new Theme(id, name, blurb, set.ToFrozenSet(StringComparer.Ordinal));
    }

    /// <summary>The distinct theme words on a grid, A→Z. The same word twice counts once.</summary>
    public IReadOnlyList<string> WordsOn(IReadOnlyDictionary<Cell, Tile> cells) =>
        GridValidator.ExtractWords(cells).Select(w => w.Text).Where(Contains)
            .Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToList();
}

/// <summary>When a Theme Race asks for theme words.</summary>
public enum ThemeGate
{
    /// <summary>Only to finish: DONE needs the theme words.</summary>
    Done,
    /// <summary>Every DRAW and the final DONE need them.</summary>
    DrawAndDone,
}

/// <summary>
/// Theme Race: a grid needs <see cref="WordsNeeded"/> distinct theme words before its player may
/// DONE (and DRAW, with <see cref="ThemeGate.DrawAndDone"/>). Falling short is a plain rejection,
/// never a penalty: the player can see their count.
/// </summary>
public sealed record ThemeRule(Theme Theme, int WordsNeeded, ThemeGate Gate = ThemeGate.Done)
{
    public const int MinWordsNeeded = 1, MaxWordsNeeded = 5;

    public bool AppliesTo(bool draw) => !draw || Gate == ThemeGate.DrawAndDone;

    public int CountOn(IReadOnlyDictionary<Cell, Tile> cells) => Theme.WordsOn(cells).Count;

    public bool IsMetBy(IReadOnlyDictionary<Cell, Tile> cells) => CountOn(cells) >= WordsNeeded;

    /// <summary>Null when the grid may DRAW / DONE as far as the theme goes, else the rejection.</summary>
    public ActionResult? Check(Grid grid, bool draw) =>
        !AppliesTo(draw) || IsMetBy(grid.Cells) ? null : ActionResult.Reject(RejectReason.ThemeWordsShort);
}

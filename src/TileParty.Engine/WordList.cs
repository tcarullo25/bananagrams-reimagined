using System.Collections.Frozen;

namespace TileParty.Engine;

public interface IWordList
{
    /// <summary>True if <paramref name="word"/> (uppercase A–Z) is allowed.</summary>
    bool Contains(string word);
}

/// <summary>
/// Immutable dictionary of allowed words: uppercase A–Z, 2+ letters.
/// The engine does no I/O: the host reads files and passes lines in.
/// </summary>
public sealed class WordList : IWordList
{
    public const int MaxHouseWords = 50;

    private readonly FrozenSet<string> _words;

    private WordList(FrozenSet<string> words) => _words = words;

    public int Count => _words.Count;

    /// <summary>Every allowed word (unordered). Used to build bot lexicons.</summary>
    public IEnumerable<string> AllWords => _words;

    public bool Contains(string word) => _words.Contains(word);

    /// <summary>Builds a word list. Entries are trimmed and uppercased; anything not A–Z or shorter than 2 is skipped.</summary>
    public static WordList FromWords(IEnumerable<string> words, IEnumerable<string>? blocklist = null)
    {
        var blocked = blocklist is null ? null : Normalize(blocklist).ToHashSet(StringComparer.Ordinal);
        var set = Normalize(words).Where(w => blocked is null || !blocked.Contains(w));
        return new WordList(set.ToFrozenSet(StringComparer.Ordinal));
    }

    /// <summary>Returns a list that also allows up to <see cref="MaxHouseWords"/> room-specific words.</summary>
    public IWordList WithHouseWords(IEnumerable<string> houseWords)
    {
        var extra = Normalize(houseWords).Distinct(StringComparer.Ordinal).ToList();
        if (extra.Count > MaxHouseWords)
            throw new ArgumentException($"At most {MaxHouseWords} house words are allowed.", nameof(houseWords));
        return extra.Count == 0 ? this : new HouseWordList(this, extra.ToFrozenSet(StringComparer.Ordinal));
    }

    public static string? NormalizeWord(string raw)
    {
        var w = raw.Trim().ToUpperInvariant();
        if (w.Length < 2) return null;
        foreach (var ch in w)
            if (ch is < 'A' or > 'Z') return null;
        return w;
    }

    private static IEnumerable<string> Normalize(IEnumerable<string> words)
    {
        foreach (var raw in words)
            if (NormalizeWord(raw) is { } w) yield return w;
    }

    /// <summary>Wraps a word list so words shorter than <paramref name="minLength"/> don't count.</summary>
    public static IWordList WithMinLength(IWordList inner, int minLength) =>
        minLength <= 2 ? inner : new MinLengthWordList(inner, minLength);

    private sealed class MinLengthWordList(IWordList inner, int minLength) : IWordList
    {
        public bool Contains(string word) => word.Length >= minLength && inner.Contains(word);
    }

    private sealed class HouseWordList(IWordList inner, FrozenSet<string> extra) : IWordList
    {
        public bool Contains(string word) => extra.Contains(word) || inner.Contains(word);
    }
}

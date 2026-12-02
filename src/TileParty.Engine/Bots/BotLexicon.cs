namespace TileParty.Engine.Bots;

/// <summary>Word list indexed by letter counts, built once and shared by every bot using it.</summary>
public sealed class BotLexicon
{
    internal readonly string[] Words;
    internal readonly byte[][] Counts;

    public BotLexicon(IEnumerable<string> words)
    {
        var list = words.Select(WordList.NormalizeWord).OfType<string>().Distinct(StringComparer.Ordinal)
            .OrderByDescending(w => w.Length).ThenBy(w => w, StringComparer.Ordinal).ToArray();
        Words = list;
        Counts = list.Select(LetterCounts).ToArray();
    }

    public int Count => Words.Length;

    internal static byte[] LetterCounts(string word)
    {
        var c = new byte[26];
        foreach (var ch in word) c[ch - 'A']++;
        return c;
    }
}

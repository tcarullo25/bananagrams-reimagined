using TileParty.Engine;

namespace TileParty.Server.Dictionary;

/// <summary>Loads the word list and blocklist once at startup.</summary>
public sealed class WordListProvider
{
    public WordListProvider(IConfiguration config, ILogger<WordListProvider> logger)
    {
        var dir = config["TileParty:DataDirectory"] is { Length: > 0 } d ? d : Path.Combine(AppContext.BaseDirectory, "data");
        var wordsPath = Path.Combine(dir, "enable1.txt");
        var blockPath = Path.Combine(dir, "blocklist.txt");
        var words = File.ReadLines(wordsPath).ToList();
        var blocked = File.Exists(blockPath) ? File.ReadLines(blockPath).ToList() : [];

        Standard = WordList.FromWords(words);
        FamilyFiltered = WordList.FromWords(words, blocked);
        Blocklist = blocked.Select(WordList.NormalizeWord).OfType<string>().ToHashSet(StringComparer.Ordinal);
        logger.LogInformation("Loaded {Count} words ({Blocked} blocklisted) from {Dir}", Standard.Count, Blocklist.Count, dir);
    }

    public WordList Standard { get; }
    public WordList FamilyFiltered { get; }
    public IReadOnlySet<string> Blocklist { get; }

    /// <summary>True if the letters of the name contain a blocklisted word.</summary>
    public bool IsOffensiveName(string name)
    {
        var letters = new string(name.ToUpperInvariant().Where(c => c is >= 'A' and <= 'Z').ToArray());
        return Blocklist.Any(letters.Contains);
    }
}

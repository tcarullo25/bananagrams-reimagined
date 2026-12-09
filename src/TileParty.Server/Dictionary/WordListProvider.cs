using TileParty.Engine;
using TileParty.Engine.Bots;

namespace TileParty.Server.Dictionary;

/// <summary>Loads the word list and blocklist once at startup.</summary>
public sealed class WordListProvider
{
    public WordListProvider(IConfiguration config, ILogger<WordListProvider> logger)
    {
        var dir = config["TileParty:DataDirectory"] is { Length: > 0 } d ? d : Path.Combine(AppContext.BaseDirectory, "data");
        var wordsPath = Path.Combine(dir, "enable1.txt");
        var blockPath = Path.Combine(dir, "blocklist.txt");
        var supplementPath = Path.Combine(dir, "supplement.txt");
        var words = File.ReadLines(wordsPath).ToList();
        if (File.Exists(supplementPath)) words.AddRange(File.ReadLines(supplementPath)); // QI, ZA, …
        var blocked = File.Exists(blockPath) ? File.ReadLines(blockPath).ToList() : [];

        Standard = WordList.FromWords(words);
        FamilyFiltered = WordList.FromWords(words, blocked);
        _standardLexicon = new Lazy<BotLexicon>(() => new BotLexicon(Standard.AllWords));
        _filteredLexicon = new Lazy<BotLexicon>(() => new BotLexicon(FamilyFiltered.AllWords));
        Blocklist = blocked.Select(WordList.NormalizeWord).OfType<string>().ToHashSet(StringComparer.Ordinal);
        Themes = ThemeCatalog.Load(Path.Combine(dir, "themes.json"), FamilyFiltered);
        logger.LogInformation("Loaded {Count} words ({Blocked} blocklisted) and {Themes} themes from {Dir}",
            Standard.Count, Blocklist.Count, Themes.All.Count, dir);
    }

    public WordList Standard { get; }
    public WordList FamilyFiltered { get; }
    public IReadOnlySet<string> Blocklist { get; }

    /// <summary>Theme Race themes, built against the family-filtered list so every theme word is fine in any room.</summary>
    public ThemeCatalog Themes { get; }

    private readonly Lazy<BotLexicon> _standardLexicon, _filteredLexicon;

    /// <summary>Letter-count index for CPU players; built on first use and shared.</summary>
    public BotLexicon LexiconFor(bool familyFilter) => familyFilter ? _filteredLexicon.Value : _standardLexicon.Value;

    /// <summary>True if the letters of the name contain a blocklisted word.</summary>
    public bool IsOffensiveName(string name)
    {
        var letters = new string(name.ToUpperInvariant().Where(c => c is >= 'A' and <= 'Z').ToArray());
        return Blocklist.Any(letters.Contains);
    }
}

using System.Text.Json;
using TileParty.Engine;

namespace TileParty.Server.Dictionary;

/// <summary>
/// The Theme Race themes from data/themes.json, built against the dictionary at startup
/// (unknown words dropped, plurals added). "surprise" picks a random theme each round.
/// </summary>
public sealed class ThemeCatalog
{
    public const string Surprise = "surprise";

    private readonly IReadOnlyList<Theme> _themes;
    private readonly IReadOnlyDictionary<string, IReadOnlyList<string>> _examples;

    public ThemeCatalog(IEnumerable<Theme> themes, IReadOnlyDictionary<string, IReadOnlyList<string>>? examples = null)
    {
        _themes = themes.ToList();
        _examples = examples ?? new Dictionary<string, IReadOnlyList<string>>();
    }

    /// <summary>A few recognisable words to show in the picker (from themes.json, else the first short ones).</summary>
    public IReadOnlyList<string> ExamplesFor(Theme theme) =>
        _examples.TryGetValue(theme.Id, out var e) ? e.Where(theme.Contains).ToList()
        : theme.Words.Where(w => w.Length is >= 4 and <= 6).Take(6).ToList();

    public IReadOnlyList<Theme> All => _themes;

    public Theme? Find(string id) => _themes.FirstOrDefault(t => t.Id == id);

    /// <summary>A theme id the room may use: one of ours, or <see cref="Surprise"/>.</summary>
    public bool IsKnown(string id) => id == Surprise || Find(id) is not null;

    /// <summary>The round's theme: the chosen one, or for Surprise a random one other than last round's.</summary>
    public Theme? Resolve(string id, string? previousId, Func<ulong> random)
    {
        if (id != Surprise) return Find(id);
        var choices = _themes.Where(t => t.Id != previousId).ToList();
        if (choices.Count == 0) choices = _themes.ToList();
        return choices.Count == 0 ? null : choices[(int)(random() % (ulong)choices.Count)];
    }

    /// <summary>Reads themes.json: [{ id, name, blurb, words: [...] }]. A missing file means no themes.</summary>
    public static ThemeCatalog Load(string path, IWordList dictionary)
    {
        if (!File.Exists(path)) return new ThemeCatalog([]);
        using var json = JsonDocument.Parse(File.ReadAllText(path));
        var entries = json.RootElement.EnumerateArray().ToList();
        var themes = entries.Select(t => Theme.Create(
            t.GetProperty("id").GetString()!,
            t.GetProperty("name").GetString()!,
            t.GetProperty("blurb").GetString()!,
            t.GetProperty("words").EnumerateArray().Select(w => w.GetString()!),
            dictionary));
        var examples = entries.Where(t => t.TryGetProperty("examples", out _)).ToDictionary(
            t => t.GetProperty("id").GetString()!,
            t => (IReadOnlyList<string>)t.GetProperty("examples").EnumerateArray().Select(w => w.GetString()!).ToList());
        return new ThemeCatalog(themes, examples);
    }
}

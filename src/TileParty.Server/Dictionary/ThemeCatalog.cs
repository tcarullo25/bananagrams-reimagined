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

    public ThemeCatalog(IEnumerable<Theme> themes) => _themes = themes.ToList();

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
        return new ThemeCatalog(json.RootElement.EnumerateArray().Select(t => Theme.Create(
            t.GetProperty("id").GetString()!,
            t.GetProperty("name").GetString()!,
            t.GetProperty("blurb").GetString()!,
            t.GetProperty("words").EnumerateArray().Select(w => w.GetString()!),
            dictionary)));
    }
}

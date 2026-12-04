using System.Text.Json;
using Microsoft.Extensions.Options;
using TileParty.Server.Contracts;

namespace TileParty.Server.Leaderboard;

/// <summary>A finished Solitaire game. Scored by the server (the client never sends a score).</summary>
public sealed record LeaderboardEntry(
    string Id, string Name, int Score, double Seconds, int Words, string? LongestWord, int Swaps, int BadDones,
    DateTimeOffset AtUtc, double AverageWordLength = 0);

/// <summary>
/// Solitaire high scores. In memory, saved to a JSON file when <see cref="TilePartyOptions.LeaderboardPath"/>
/// is set (failures are logged; the game never breaks over a leaderboard write). Thread-safe.
/// Keeps the best <see cref="KeepAllTime"/> scores plus everything from the last week.
/// </summary>
public sealed class LeaderboardStore
{
    public const int KeepAllTime = 500, MaxListed = 50;
    public static readonly TimeSpan Week = TimeSpan.FromDays(7);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false };

    private readonly object _lock = new();
    private readonly List<LeaderboardEntry> _entries = new();
    private readonly string? _path;
    private readonly TimeProvider _time;
    private readonly ILogger? _logger;

    public LeaderboardStore(TimeProvider time, string? path = null, ILogger? logger = null)
    {
        _time = time;
        _path = string.IsNullOrWhiteSpace(path) ? null : Path.GetFullPath(path);
        _logger = logger;
        Load();
    }

    /// <summary>The path from options, relative to the content root.</summary>
    public static LeaderboardStore FromOptions(IServiceProvider sp)
    {
        var path = sp.GetRequiredService<IOptions<TilePartyOptions>>().Value.LeaderboardPath;
        var root = sp.GetRequiredService<IHostEnvironment>().ContentRootPath;
        return new LeaderboardStore(sp.GetRequiredService<TimeProvider>(),
            string.IsNullOrWhiteSpace(path) ? null : Path.Combine(root, path),
            sp.GetRequiredService<ILogger<LeaderboardStore>>());
    }

    /// <summary>Adds a game; returns its rank this week and all time (1 = best).</summary>
    public (int WeekRank, int AllTimeRank) Record(LeaderboardEntry entry)
    {
        lock (_lock)
        {
            _entries.Add(entry);
            Trim();
            var now = _time.GetUtcNow();
            int week = Ranked(_entries.Where(e => now - e.AtUtc < Week)).FindIndex(e => e.Id == entry.Id) + 1;
            int all = Ranked(_entries).FindIndex(e => e.Id == entry.Id) + 1;
            Save();
            return (week, all);
        }
    }

    public LeaderboardDto Top(string period)
    {
        bool week = period != "all";
        lock (_lock)
        {
            var now = _time.GetUtcNow();
            var list = Ranked(week ? _entries.Where(e => now - e.AtUtc < Week) : _entries);
            return new LeaderboardDto(week ? "week" : "all", list.Count,
                list.Take(MaxListed).Select((e, i) => new LeaderboardRowDto(
                    i + 1, e.Id, e.Name, e.Score, e.Seconds, e.Words, e.LongestWord, e.Swaps, e.BadDones, e.AtUtc, e.AverageWordLength)).ToList());
        }
    }

    /// <summary>Best first; ties go to the faster game, then the earlier one.</summary>
    private static List<LeaderboardEntry> Ranked(IEnumerable<LeaderboardEntry> entries) =>
        entries.OrderByDescending(e => e.Score).ThenBy(e => e.Seconds).ThenBy(e => e.AtUtc).ToList();

    private void Trim()
    {
        var now = _time.GetUtcNow();
        var keep = Ranked(_entries).Take(KeepAllTime).Select(e => e.Id).ToHashSet();
        _entries.RemoveAll(e => !keep.Contains(e.Id) && now - e.AtUtc >= Week);
    }

    private void Load()
    {
        if (_path is null || !File.Exists(_path)) return;
        try
        {
            var loaded = JsonSerializer.Deserialize<List<LeaderboardEntry>>(File.ReadAllText(_path), Json);
            if (loaded is not null) _entries.AddRange(loaded);
            _logger?.LogInformation("Loaded {Count} leaderboard entries from {Path}", _entries.Count, _path);
        }
        catch (Exception ex)
        {
            _logger?.LogError(ex, "Could not read the leaderboard at {Path}; starting empty", _path);
        }
    }

    private void Save()
    {
        if (_path is null) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
            var tmp = _path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(_entries, Json));
            File.Move(tmp, _path, overwrite: true);
        }
        catch (Exception ex)
        {
            _logger?.LogError(ex, "Could not save the leaderboard to {Path}", _path);
        }
    }
}

using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// Decides what the room hears about its players' live state. Small rooms get the whole list
/// (<see cref="ClientEvents.PlayersChanged"/>) on every change. Big groups (<see cref="RoomSize.IsBigGroup"/>)
/// hear at most every <c>bigGroupInterval</c>, and when only tile counts changed, just the changed counts
/// (<see cref="ClientEvents.PlayerCounts"/>): with 30 phones each getting every update, the whole list was ~9 MB an
/// hour per phone. The room keeps two: phones every 5 s, and a counts-only one for the TV every 2 s, whose top-8
/// panels follow the counts.
/// </summary>
public sealed class PlayerListSync(TimeSpan bigGroupInterval, bool countsOnly = false)
{
    /// <summary>Everything live but the tile counts, as last sent (names, VIP and teams change with a snapshot).</summary>
    private string? _sentDetails;
    private readonly Dictionary<int, (int Rack, int Grid)> _sentCounts = new();
    private DateTimeOffset _sentAt = DateTimeOffset.MinValue;

    /// <summary>What to send now, if anything (and records it as sent). A counts-only sync never sends the list.</summary>
    public PlayerListUpdate? Take(IReadOnlyList<PlayerDto> players, DateTimeOffset now)
    {
        var details = countsOnly ? null : Details(players);
        var changed = players.Where(p => !_sentCounts.TryGetValue(p.Id, out var c) || c != (p.RackCount, p.GridCount)).ToList();
        if (details == _sentDetails && changed.Count == 0) return null;

        bool big = RoomSize.IsBigGroup(players.Count);
        if (big && now - _sentAt < bigGroupInterval) return null; // a later command or the tick sends it
        bool onlyCounts = countsOnly || (big && details == _sentDetails);
        Note(players, details);
        _sentAt = now;
        if (onlyCounts && changed.Count == 0) return null;
        return onlyCounts
            ? new PlayerListUpdate(null, changed.SelectMany(p => new[] { p.Id, p.RackCount, p.GridCount }).ToArray())
            : new PlayerListUpdate(players, null);
    }

    /// <summary>Records counts that reached this sync's listeners some other way (the TV is in the room group too).</summary>
    public void Note(IReadOnlyList<PlayerDto> players) => Note(players, countsOnly ? null : Details(players));

    private void Note(IReadOnlyList<PlayerDto> players, string? details)
    {
        _sentDetails = details;
        _sentCounts.Clear();
        foreach (var p in players) _sentCounts[p.Id] = (p.RackCount, p.GridCount);
    }

    private static string Details(IReadOnlyList<PlayerDto> players) =>
        string.Join(';', players.Select(p => $"{p.Id}:{p.Status}:{p.Connected}:{p.FrozenUntilUtc}:{p.ThemeWords}"));
}

/// <summary>Either the whole list or, for a big group, changed counts as flat [id, rack, grid, …] triples.</summary>
public sealed record PlayerListUpdate(IReadOnlyList<PlayerDto>? Players, int[]? Counts);

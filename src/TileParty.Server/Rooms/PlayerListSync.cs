using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// Decides what the room hears about its players' live state. Small rooms get the whole list
/// (<see cref="ClientEvents.PlayersChanged"/>) on every change. Big groups (<see cref="RoomSize.IsBigGroup"/>)
/// hear at most every <see cref="RoomSize.BigGroupPlayersInterval"/>, and when only tile counts changed, just
/// the changed counts (<see cref="ClientEvents.PlayerCounts"/>): with 30 phones each getting every update, the
/// whole list was ~9 MB an hour per phone, most of Cloud Run's free 1 GiB a month in one party.
/// </summary>
public sealed class PlayerListSync
{
    /// <summary>Everything live but the tile counts, as last sent (names, VIP and teams change with a snapshot).</summary>
    private string? _sentDetails;
    private readonly Dictionary<int, (int Rack, int Grid)> _sentCounts = new();
    private DateTimeOffset _sentAt = DateTimeOffset.MinValue;

    /// <summary>What to send now, if anything (and records it as sent).</summary>
    public PlayerListUpdate? Take(IReadOnlyList<PlayerDto> players, DateTimeOffset now)
    {
        var details = string.Join(';', players.Select(p => $"{p.Id}:{p.Status}:{p.Connected}:{p.FrozenUntilUtc}:{p.ThemeWords}"));
        var changed = players.Where(p => !_sentCounts.TryGetValue(p.Id, out var c) || c != (p.RackCount, p.GridCount)).ToList();
        if (details == _sentDetails && changed.Count == 0) return null;

        bool big = RoomSize.IsBigGroup(players.Count);
        if (big && now - _sentAt < RoomSize.BigGroupPlayersInterval) return null; // a later command or the tick sends it
        bool countsOnly = big && details == _sentDetails;
        _sentDetails = details;
        _sentAt = now;
        _sentCounts.Clear();
        foreach (var p in players) _sentCounts[p.Id] = (p.RackCount, p.GridCount);
        return countsOnly
            ? new PlayerListUpdate(null, changed.SelectMany(p => new[] { p.Id, p.RackCount, p.GridCount }).ToArray())
            : new PlayerListUpdate(players, null);
    }
}

/// <summary>Either the whole list or, for a big group, changed counts as flat [id, rack, grid, …] triples.</summary>
public sealed record PlayerListUpdate(IReadOnlyList<PlayerDto>? Players, int[]? Counts);

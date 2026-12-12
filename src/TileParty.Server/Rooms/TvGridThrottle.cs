using TileParty.Engine;

namespace TileParty.Server.Rooms;

/// <summary>
/// Decides which grids the TV group needs: each player's grid when it changes, at most every 100 ms
/// per player (DESIGN.md §8.5; every second in a big group, <see cref="RoomSize.TvInterval"/>). A change held back here goes out on a later command or the 250 ms
/// tick, so the TV lags by ≤ ~250 ms.
/// </summary>
public sealed class TvGridThrottle
{
    public static readonly TimeSpan Interval = TimeSpan.FromMilliseconds(100);

    /// <summary>Grid version and time last sent, per player.</summary>
    private readonly Dictionary<PlayerId, (int Version, DateTimeOffset At)> _sent = new();

    public void Reset() => _sent.Clear();

    /// <summary>A snapshot just carried every grid: the throttle only spaces out later updates.</summary>
    public void MarkAllSent(GameState state)
    {
        foreach (var p in state.Players) _sent[p.Id] = (state.GridOf(p).Version, DateTimeOffset.MinValue);
    }

    /// <summary>Players whose grids should go out now (and records them as sent).</summary>
    /// <param name="force">Ignore the interval (the TV shows final grids before the results).</param>
    /// <param name="interval">Shortest gap between two of one player's grids (default <see cref="Interval"/>).</param>
    public IReadOnlyList<(PlayerId Player, Grid Grid)> TakeDue(GameState state, DateTimeOffset now, bool force, TimeSpan? interval = null)
    {
        var due = new List<(PlayerId, Grid)>();
        foreach (var p in state.Players)
        {
            var grid = state.GridOf(p);
            bool seen = _sent.TryGetValue(p.Id, out var sent);
            if (seen && sent.Version == grid.Version) continue;
            if (!force && seen && now - sent.At < (interval ?? Interval)) continue;
            _sent[p.Id] = (grid.Version, now);
            due.Add((p.Id, grid));
        }
        return due;
    }
}

using TileParty.Engine;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// Decides which grids the TV group needs: each grid when it changes, at most every 100 ms (DESIGN.md §8.5; every
/// second in a big group, <see cref="RoomSize.TvInterval"/>), and only what changed (<see cref="ClientEvents.TvGridPatched"/>)
/// once the TV has the grid: resending every tile of 30 grids each second was ~8 MB an hour. A change held back here
/// goes out on a later command or the 250 ms tick. Every watcher gets every snapshot together, so one baseline per grid
/// serves the whole TV group.
/// </summary>
public sealed class TvGridThrottle
{
    public static readonly TimeSpan Interval = TimeSpan.FromMilliseconds(100);

    /// <summary>What the TV group last heard, per grid (one per player, or one per team / Co-op table).</summary>
    private readonly Dictionary<OwnerId, SentGrid> _sent = new();

    public void Reset() => _sent.Clear();

    /// <summary>A snapshot just carried every grid: later updates build on it.</summary>
    public void MarkAllSent(GameState state)
    {
        foreach (var p in RoomDtos.GridHolders(state)) For(p.Owner).Mark(p.Owner.Value, state.GridOf(p));
    }

    /// <summary>
    /// The TV messages to send now (and records them as sent): each grid once, under its first player's id (a shared
    /// grid used to go out once per teammate). The TV finds a team's grid by any member.
    /// </summary>
    /// <param name="force">Ignore the interval (the TV shows final grids before the results).</param>
    /// <param name="interval">Shortest gap between two of one grid's updates (default <see cref="Interval"/>).</param>
    public IReadOnlyList<(string Method, object Dto)> TakeDue(GameState state, DateTimeOffset now, bool force, TimeSpan? interval = null)
    {
        var due = new List<(string, object)>();
        foreach (var p in RoomDtos.GridHolders(state))
        {
            if (For(p.Owner).Take(p.Owner.Value, state.GridOf(p), now, force ? TimeSpan.Zero : interval ?? Interval) is not { } update) continue;
            due.Add(update.Dto switch
            {
                GridPatchedDto patch => (ClientEvents.TvGridPatched, new TvGridPatchedDto(p.Id.Value, patch.Version, patch.Tiles, patch.Removed)),
                GridChangedDto full => (ClientEvents.TvGrid, new OwnerGridDto(p.Id.Value, full.Version, full.Tiles)),
                _ => throw new InvalidOperationException("Unknown grid update."),
            });
        }
        return due;
    }

    private SentGrid For(OwnerId owner) => _sent.TryGetValue(owner, out var s) ? s : _sent[owner] = new SentGrid();
}

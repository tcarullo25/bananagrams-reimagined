using System.Collections.Concurrent;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using TileParty.Server;
using TileParty.Server.Contracts;
using TileParty.Server.Dictionary;
using TileParty.Server.Rooms;

namespace TileParty.Server.Tests;

public sealed record Sent(string Target, string Method, object? Arg);

public sealed class RecordingPublisher : IRoomPublisher
{
    public ConcurrentQueue<Sent> Messages { get; } = new();

    public Task SendToConnectionAsync(string connectionId, string method, object? arg) { Messages.Enqueue(new(connectionId, method, arg)); return Task.CompletedTask; }
    public Task SendToGroupAsync(string group, string method, object? arg) { Messages.Enqueue(new(group, method, arg)); return Task.CompletedTask; }
    public Task AddToGroupAsync(string connectionId, string group) => Task.CompletedTask;
    public Task RemoveFromGroupAsync(string connectionId, string group) => Task.CompletedTask;

    public List<Sent> To(string target) => Messages.Where(m => m.Target == target).ToList();
    public List<T> Of<T>(string target, string method) => To(target).Where(m => m.Method == method).Select(m => (T)m.Arg!).ToList();
    public T Last<T>(string target, string method) => Of<T>(target, method).Last();
    public void Clear() => Messages.Clear();

    /// <summary>The grid a connection has heard so far: snapshots, then GridChanged / GridPatched applied in order, as a phone does.</summary>
    public List<PlacedTileDto> GridHeard(string connectionId)
    {
        var grid = new Dictionary<int, PlacedTileDto>();
        foreach (var m in To(connectionId))
        {
            switch (m.Arg)
            {
                case RoomSnapshotDto { Game.YourGrid: { } g }: grid = g.ToDictionary(t => t.Id); break;
                case GridChangedDto full: grid = full.Tiles.ToDictionary(t => t.Id); break;
                case GridPatchedDto patch:
                    foreach (var id in patch.Removed) grid.Remove(id);
                    foreach (var t in patch.Tiles) grid[t.Id] = t;
                    break;
            }
        }
        return grid.Values.OrderBy(t => t.Y).ThenBy(t => t.X).ToList();
    }

    /// <summary>TV group messages that carry grids (whole or patched).</summary>
    public List<object> TvGridMessages(string tvGroup) =>
        To(tvGroup).Where(m => m.Method is ClientEvents.TvGrid or ClientEvents.TvGridPatched).Select(m => m.Arg!).ToList();

    /// <summary>A player's grid as the TV holds it: the last whole grid, then patches applied in order.</summary>
    public List<PlacedTileDto> TvGridHeard(string tvConnection, string tvGroup, int playerId)
    {
        var grid = new Dictionary<int, PlacedTileDto>();
        foreach (var m in Messages.Where(m => m.Target == tvConnection || m.Target == tvGroup))
        {
            switch (m.Arg)
            {
                case RoomSnapshotDto { Grids: { } gs } when gs.FirstOrDefault(g => g.PlayerId == playerId) is { } g: grid = g.Tiles.ToDictionary(t => t.Id); break;
                case OwnerGridDto full when full.PlayerId == playerId: grid = full.Tiles.ToDictionary(t => t.Id); break;
                case TvGridPatchedDto patch when patch.PlayerId == playerId:
                    foreach (var id in patch.Removed) grid.Remove(id);
                    foreach (var t in patch.Tiles) grid[t.Id] = t;
                    break;
            }
        }
        return grid.Values.OrderBy(t => t.Y).ThenBy(t => t.X).ToList();
    }
}

public static class ServerTestKit
{
    private static readonly Lazy<WordListProvider> SharedWords = new(() => Words(null));

    public static WordListProvider Words(string? dataDir)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(dataDir is null ? [] : [new("TileParty:DataDirectory", dataDir)])
            .Build();
        return new WordListProvider(config, NullLogger<WordListProvider>.Instance);
    }

    public static WordListProvider SharedWordList => SharedWords.Value;

    public static TilePartyOptions Options(bool allowTestTiles = true) =>
        new() { AllowTestTiles = allowTestTiles, BotSpeedMultiplier = 0 };

    public static (Room Room, RecordingPublisher Pub, FakeTimeProvider Time) NewRoom(
        GameModeKind mode = GameModeKind.Solo, RoomSettingsDto? settings = null, TilePartyOptions? options = null)
    {
        var pub = new RecordingPublisher();
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 1, 1, 12, 0, 0, TimeSpan.Zero));
        var room = new Room("BCDF", mode, settings ?? new RoomSettingsDto(), pub, time, SharedWordList,
            options ?? Options(), () => 42UL);
        return (room, pub, time);
    }

    public static RoomManager NewManager(FakeTimeProvider time) =>
        new(new RecordingPublisher(), time, SharedWordList, Microsoft.Extensions.Options.Options.Create(Options()),
            NullLogger<RoomManager>.Instance);
}

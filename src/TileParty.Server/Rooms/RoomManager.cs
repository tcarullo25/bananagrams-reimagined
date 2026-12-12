using System.Collections.Concurrent;
using Microsoft.Extensions.Options;
using TileParty.Server.Contracts;
using TileParty.Server.Dictionary;
using TileParty.Server.Leaderboard;

namespace TileParty.Server.Rooms;

public sealed class RoomManager(
    IRoomPublisher publisher, TimeProvider time, WordListProvider words, IOptions<TilePartyOptions> options,
    ILogger<RoomManager> logger, LeaderboardStore? leaderboard = null)
{
    private readonly ConcurrentDictionary<string, Room> _rooms = new();
    private readonly ConcurrentDictionary<string, string> _connectionRooms = new();
    private readonly Random _codeRng = new();
    private readonly object _codeLock = new();

    public int Count => _rooms.Count;

    public Room Create(GameModeKind mode, RoomSettingsDto settings)
    {
        // Validate settings up front so a bad request never creates a room.
        RoomRules.BuildEngineSettings(settings, options.Value, RoomRules.MinPlayers(mode), mode);
        RoomRules.ValidateTheme(RoomRules.Normalize(mode, settings), words.Themes);
        for (int attempt = 0; attempt < 100; attempt++)
        {
            string code;
            lock (_codeLock) code = RoomCodes.Generate(_codeRng);
            if (_rooms.ContainsKey(code)) continue;
            var room = new Room(code, mode, settings, publisher, time, words, options.Value,
                () => (ulong)Random.Shared.NextInt64(), leaderboard, logger);
            room.OnKicked(Untrack);
            if (_rooms.TryAdd(code, room))
            {
                logger.LogInformation("Created {Mode} room {Code}", mode, code);
                return room;
            }
            _ = room.DisposeAsync();
        }
        throw new RoomException("Could not allocate a room code. Try again.");
    }

    public Room? Get(string? code) => RoomCodes.Normalize(code) is { } c && _rooms.TryGetValue(c, out var r) ? r : null;

    public void Track(string connectionId, string code) => _connectionRooms[connectionId] = code;
    public void Untrack(string connectionId) => _connectionRooms.TryRemove(connectionId, out _);

    public Room? ForConnection(string connectionId) =>
        _connectionRooms.TryGetValue(connectionId, out var code) ? Get(code) : null;

    /// <summary>
    /// Removes rooms empty for 30 min, or older than 4 h (DESIGN.md §8.3), rooms only a TV or spectators have been in
    /// for 10 min, and rooms nobody has done anything in for 30 min: an open screen keeps the server billed.
    /// </summary>
    public async Task SweepAsync()
    {
        var now = time.GetUtcNow();
        var o = options.Value;
        foreach (var (code, room) in _rooms)
        {
            bool expired = now - room.CreatedAt >= o.MaxRoomLifetime
                || (room.EmptySince is { } empty && now - empty >= o.EmptyRoomLifetime);
            bool idle = (room.WatchersOnlySince is { } since && now - since >= o.WatchersOnlyLifetime)
                || now - room.LastHumanActivity >= o.IdleRoomLifetime;
            if (!expired && !idle) continue;
            var message = expired ? "This room has closed. Start a new one to keep playing."
                : "Nobody has played for a while, so this room closed to save the server. Start a new one to keep playing.";
            await RemoveAsync(room, async () => { try { await room.NotifyClosingAsync(message); } catch (RoomException) { } });
        }
    }

    /// <summary>The TV closes its room ("New room"). Only a TV in the room may.</summary>
    public Task CloseAsync(Room room, string connectionId) => RemoveAsync(room, () => room.CloseAsync(connectionId));

    /// <summary>Tells the room's members (<paramref name="notify"/>), then forgets and disposes it.</summary>
    private async Task RemoveAsync(Room room, Func<Task> notify)
    {
        if (Get(room.Code) != room) return; // already gone
        await notify(); // a refusal (RoomException) leaves the room as it was
        if (!_rooms.TryRemove(room.Code, out _)) return;
        foreach (var (conn, c) in _connectionRooms)
            if (c == room.Code) _connectionRooms.TryRemove(conn, out _);
        await room.DisposeAsync();
        logger.LogInformation("Removed room {Code}", room.Code);
    }
}

public sealed class RoomSweeper(RoomManager rooms, TimeProvider time) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1), time);
        while (await timer.WaitForNextTickAsync(stoppingToken)) await rooms.SweepAsync();
    }
}

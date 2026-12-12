using Microsoft.AspNetCore.SignalR;
using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;

namespace TileParty.Server.Hubs;

/// <summary>
/// Thin adapter: every call becomes a command on the caller's room. Client → server contract is
/// DESIGN.md §8.5; RoomException becomes a HubException the client can show.
/// </summary>
public sealed class GameHub(RoomManager rooms, HubRateLimiter limiter) : Hub
{
    public Task<CreateRoomResult> CreateRoom(GameModeKind mode, RoomSettingsDto? settings) => Guard(() =>
    {
        var room = rooms.Create(mode, settings ?? new RoomSettingsDto());
        return Task.FromResult(new CreateRoomResult(room.Code));
    });

    public Task<JoinRoomResult> JoinRoom(string code, string name, RoomRole role, string? playerToken) => Guard(async () =>
    {
        var room = rooms.Get(code) ?? throw new RoomException("No room with that code.");
        if (rooms.ForConnection(Context.ConnectionId) is { } current && current != room)
            await current.LeaveAsync(Context.ConnectionId);
        var result = await room.JoinAsync(Context.ConnectionId, name, role, playerToken);
        rooms.Track(Context.ConnectionId, room.Code);
        return result;
    });

    public Task StartRound() => Guard(() => Current().StartRoundAsync(Context.ConnectionId));

    public Task UpdateSettings(RoomSettingsDto settings) => Guard(() => Current().UpdateSettingsAsync(Context.ConnectionId, settings));

    public Task SetTeam(int playerId, int team) => Guard(() => Current().SetTeamAsync(Context.ConnectionId, playerId, team));

    public Task BalanceTeams() => Guard(() => Current().BalanceTeamsAsync(Context.ConnectionId));

    public Task Ping(string kind, CellDto? cell) => Guard(() =>
    {
        if (!limiter.TryTake(Context.ConnectionId)) throw new RoomException("Slow down!");
        return Current().PingAsync(Context.ConnectionId, kind, cell);
    });

    public Task EndRound() => Guard(() => Current().EndRoundAsync(Context.ConnectionId));

    public Task CloseRoom() => Guard(() => rooms.CloseAsync(Current(), Context.ConnectionId));

    public Task Kick(int playerId) => Guard(() => Current().KickAsync(Context.ConnectionId, playerId));

    public Task PlaceTile(string clientActionId, int tileId, int x, int y) =>
        Act(clientActionId, (g, p, now) => g.PlaceTile(p, new TileId(tileId), new Cell(x, y), now));

    public Task MoveTile(string clientActionId, int tileId, int x, int y) =>
        Act(clientActionId, (g, p, now) => g.MoveTile(p, new TileId(tileId), new Cell(x, y), now));

    public Task ReturnTile(string clientActionId, int tileId) =>
        Act(clientActionId, (g, p, now) => g.ReturnTile(p, new TileId(tileId), now));

    public Task MoveTiles(string clientActionId, TileMoveDto[] moves) =>
        Act(clientActionId, (g, p, now) => g.MoveTiles(p, moves.Select(m => (new TileId(m.TileId), new Cell(m.X, m.Y))).ToList(), now));

    public Task Draw(string clientActionId) => Act(clientActionId, (g, p, now) => g.Draw(p, now));

    public Task Swap(string clientActionId, int tileId) => Act(clientActionId, (g, p, now) => g.Swap(p, new TileId(tileId), now));

    public Task Done(string clientActionId) => Act(clientActionId, (g, p, now) => g.Done(p, now));

    public Task LeaveRoom() => Guard(async () =>
    {
        if (rooms.ForConnection(Context.ConnectionId) is { } room) await room.LeaveAsync(Context.ConnectionId);
        rooms.Untrack(Context.ConnectionId);
    });

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (rooms.ForConnection(Context.ConnectionId) is { } room)
        {
            try { await room.DisconnectAsync(Context.ConnectionId); } catch (RoomException) { }
        }
        rooms.Untrack(Context.ConnectionId);
        limiter.Forget(Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }

    private Task Act(string clientActionId, Func<Game, PlayerId, DateTimeOffset, ActionResult> action) =>
        Guard(() =>
        {
            if (!limiter.TryTake(Context.ConnectionId)) throw new RoomException("Slow down! Too many moves at once.");
            return Current().ActAsync(Context.ConnectionId, clientActionId, action);
        });

    private Room Current() => rooms.ForConnection(Context.ConnectionId) ?? throw new RoomException("Join a room first.");

    private static async Task Guard(Func<Task> work)
    {
        try { await work(); }
        catch (RoomException ex) { throw new HubException(ex.Message); }
    }

    private static async Task<T> Guard<T>(Func<Task<T>> work)
    {
        try { return await work(); }
        catch (RoomException ex) { throw new HubException(ex.Message); }
    }
}

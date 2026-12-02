using Microsoft.AspNetCore.SignalR;
using TileParty.Server.Hubs;

namespace TileParty.Server.Rooms;

/// <summary>Outbound side of a room. Abstracted so room logic can be tested without SignalR.</summary>
public interface IRoomPublisher
{
    Task SendToConnectionAsync(string connectionId, string method, object? arg);
    Task SendToGroupAsync(string group, string method, object? arg);
    Task AddToGroupAsync(string connectionId, string group);
    Task RemoveFromGroupAsync(string connectionId, string group);
}

public sealed class SignalRRoomPublisher(IHubContext<GameHub> hub) : IRoomPublisher
{
    public Task SendToConnectionAsync(string connectionId, string method, object? arg) =>
        hub.Clients.Client(connectionId).SendAsync(method, arg);

    public Task SendToGroupAsync(string group, string method, object? arg) =>
        hub.Clients.Group(group).SendAsync(method, arg);

    public Task AddToGroupAsync(string connectionId, string group) => hub.Groups.AddToGroupAsync(connectionId, group);
    public Task RemoveFromGroupAsync(string connectionId, string group) => hub.Groups.RemoveFromGroupAsync(connectionId, group);
}

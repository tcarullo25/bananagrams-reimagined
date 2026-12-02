namespace TileParty.Server.Rooms;

/// <summary>A request that can't be served (bad code, room full, not VIP...). The hub turns it into a HubException.</summary>
public sealed class RoomException(string message) : Exception(message);

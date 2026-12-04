using TileParty.Engine;
using TileParty.Engine.Bots;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// Someone in a room: a human player, a CPU player, the TV (Host) or a spectator. Also remembers
/// what this member's connection was last sent, so the room only pushes rack / grid changes.
/// </summary>
public sealed class RoomMember(string token, string name, RoomRole role, string? connectionId)
{
    public string Token { get; } = token;
    public string Name { get; } = name;
    public RoomRole Role { get; } = role;
    public PlayerId? PlayerId { get; init; }
    /// <summary>Set for CPU players.</summary>
    public BotDifficulty? Bot { get; init; }
    /// <summary>Team number when teams are on.</summary>
    public int? Team { get; set; }
    public string? ConnectionId { get; set; } = connectionId;
    public DateTimeOffset? DisconnectedAt { get; set; }

    public bool IsBot => Bot is not null;
    public bool IsPlayer => Role == RoomRole.Player;
    public bool IsHumanPlayer => IsPlayer && !IsBot;
    /// <summary>The TV and spectators see every grid.</summary>
    public bool IsWatcher => Role is RoomRole.Host or RoomRole.Spectator;
    public bool IsConnected => ConnectionId is not null;

    // ---- What this member's connection has seen -----------------------------------------------

    private string? _sentRack;
    private int _sentGridVersion = -1;

    /// <summary>Forget what was sent, so the next sync sends everything (reconnects, new rounds).</summary>
    internal void ResetSent()
    {
        _sentRack = null;
        _sentGridVersion = -1;
    }

    /// <summary>Records the rack and grid as sent (a snapshot just carried them).</summary>
    internal void MarkSent(Game game)
    {
        if (PlayerId is not { } pid || game.State.FindPlayer(pid) is not { } p) return;
        TryMarkRack(p.Rack);
        TryMarkGrid(game.State.GridOf(p));
    }

    /// <summary>True (and recorded) when the rack differs from what was last sent.</summary>
    internal bool TryMarkRack(Rack rack)
    {
        var signature = string.Join(',', rack.Tiles.Select(t => t.Id.Value));
        if (signature == _sentRack) return false;
        _sentRack = signature;
        return true;
    }

    /// <summary>True (and recorded) when the grid's version differs from what was last sent.</summary>
    internal bool TryMarkGrid(Grid grid)
    {
        if (grid.Version == _sentGridVersion) return false;
        _sentGridVersion = grid.Version;
        return true;
    }
}

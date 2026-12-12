using TileParty.Engine;

namespace TileParty.Server.Rooms;

/// <summary>
/// The people (and CPUs) in a room, in join order. Answers the room's questions about them: who is
/// the VIP, who is on which team, which name is free. Not thread-safe: only the room's queue uses it.
/// </summary>
public sealed class RoomMembers
{
    public const int MaxNameLength = 16;

    private readonly List<RoomMember> _members = new();
    private int _nextPlayerId = 1;

    public IReadOnlyList<RoomMember> All => _members;
    public IEnumerable<RoomMember> Players => _members.Where(m => m.IsPlayer);
    public IEnumerable<RoomMember> Bots => _members.Where(m => m.IsBot);
    public IEnumerable<RoomMember> Connected => _members.Where(m => m.IsConnected);

    /// <summary>
    /// The first human player to join starts rounds and picks settings; passes on when they leave. While
    /// they're disconnected the next connected human stands in (else a closed tab would lock the room),
    /// and it comes back to them when they reconnect.
    /// </summary>
    public RoomMember? Vip => _members.FirstOrDefault(m => m.IsHumanPlayer && m.IsConnected) ?? _members.FirstOrDefault(m => m.IsHumanPlayer);

    public int HumanPlayerCount => _members.Count(m => m.IsHumanPlayer);
    public int BotCount => _members.Count(m => m.IsBot);

    /// <summary>True when no human is connected (CPUs alone don't keep a room alive).</summary>
    public bool NoHumansConnected => _members.Where(m => !m.IsBot).All(m => !m.IsConnected);

    /// <summary>True when no human player is connected (a TV or spectators alone are just watching nothing).</summary>
    public bool NoPlayersConnected => !_members.Any(m => m.IsHumanPlayer && m.IsConnected);

    public bool AnyWatcherConnected => _members.Any(m => m.IsWatcher && m.IsConnected);

    public PlayerId NextPlayerId() => new(_nextPlayerId++);

    public void Add(RoomMember member) => _members.Add(member);
    public void Remove(RoomMember member) => _members.Remove(member);
    public void RemoveBots() => _members.RemoveAll(m => m.IsBot);

    public RoomMember? WithToken(string? token) => token is null ? null : _members.Find(m => m.Token == token);
    public RoomMember? WithConnection(string connectionId) => _members.Find(m => m.ConnectionId == connectionId);
    public RoomMember? WithPlayerId(PlayerId id) => _members.Find(m => m.PlayerId == id);
    public RoomMember? WithPlayerId(int id) => _members.Find(m => m.PlayerId?.Value == id);

    public RoomMember RequireConnection(string connectionId) =>
        WithConnection(connectionId) ?? throw new RoomException("You are not in this room.");

    /// <summary>The caller, who must be the VIP.</summary>
    public RoomMember RequireVip(string connectionId, string notVipMessage)
    {
        var member = RequireConnection(connectionId);
        if (member != Vip) throw new RoomException(notVipMessage);
        return member;
    }

    public string NameOf(PlayerId id) => WithPlayerId(id)?.Name ?? "Player";

    /// <summary>The name, or with " 2", " 3"… appended (trimmed to fit) if someone has it already.</summary>
    public string UniqueName(string name)
    {
        bool Taken(string n) => _members.Any(m => string.Equals(m.Name, n, StringComparison.OrdinalIgnoreCase));
        if (!Taken(name)) return name;
        for (int i = 2; ; i++)
        {
            var suffix = $" {i}";
            var candidate = (name.Length + suffix.Length > MaxNameLength ? name[..(MaxNameLength - suffix.Length)] : name) + suffix;
            if (!Taken(candidate)) return candidate;
        }
    }

    // ---- Teams ------------------------------------------------------------------------------------

    /// <summary>The team with the fewest players (lowest number on a tie).</summary>
    public int SmallestTeam(int teamCount) =>
        Enumerable.Range(1, teamCount)
            .OrderBy(t => _members.Count(m => m.IsPlayer && m.Team == t)).ThenBy(t => t).First();

    /// <summary>"Team 2 (Maya &amp; Leo)", or "Team 2" when it's empty.</summary>
    public string TeamLabel(int team)
    {
        var names = Players.Where(m => m.Team == team).Select(m => m.Name).ToList();
        return names.Count == 0 ? $"Team {team}" : $"Team {team} ({string.Join(" & ", names)})";
    }

    /// <summary>Spreads players evenly over the teams, optionally in a shuffled order; clears teams when off.</summary>
    public void BalanceTeams(int teamCount, Func<ulong>? shuffleKey)
    {
        var players = Players.ToList();
        if (teamCount < 2) { players.ForEach(m => m.Team = null); return; }
        if (shuffleKey is not null) players = players.OrderBy(_ => shuffleKey()).ToList();
        for (int i = 0; i < players.Count; i++) players[i].Team = i % teamCount + 1;
    }
}

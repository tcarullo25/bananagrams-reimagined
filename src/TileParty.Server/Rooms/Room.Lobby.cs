using TileParty.Engine;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

// Who is in the room and how it's set up: joining, leaving, kicking, settings, teams and pings.
public sealed partial class Room
{
    private static readonly HashSet<string> PingKinds = ["NeedVowel", "NeedConsonant", "Stuck", "LookHere"];

    private JoinRoomResult Join(string connectionId, string name, RoomRole role, string? playerToken)
    {
        // Joining again on the same connection (no token, or this member's token) is the same member.
        var vipBefore = _members.Vip;
        var member = _members.WithToken(playerToken) is { } existing
            ? Rejoin(existing, connectionId)
            : _members.WithConnection(connectionId) ?? AddMember(connectionId, name, role);

        UpdateEmptySince();
        AddToGroups(connectionId, member);
        SnapshotsAfterComingOrGoing(vipBefore, connectionId);
        return new JoinRoomResult(member.Token, member.PlayerId?.Value);
    }

    /// <summary>Reconnect: rebind the connection; the snapshot that follows sends everything again.</summary>
    private RoomMember Rejoin(RoomMember member, string connectionId)
    {
        if (member.ConnectionId is { } old && old != connectionId) RemoveFromGroups(old, member);
        member.ConnectionId = connectionId;
        member.DisconnectedAt = null;
        member.ResetSent();
        return member;
    }

    private RoomMember AddMember(string connectionId, string name, RoomRole role)
    {
        name = name.Trim();
        if (name.Length is < 1 or > RoomMembers.MaxNameLength) throw new RoomException("Names must be 1–16 characters.");
        if (_words.IsOffensiveName(name)) throw new RoomException("Please pick a different name.");
        name = _members.UniqueName(name);
        if (role == RoomRole.Player && _members.Players.Count() >= MaxPlayers)
        {
            if (OnePlayer) throw new RoomException("This room is full.");
            role = RoomRole.Spectator; // beyond 30 players: watch
        }
        var member = new RoomMember(Guid.NewGuid().ToString("N"), name, role, connectionId)
        {
            PlayerId = role == RoomRole.Player ? _members.NextPlayerId() : null,
        };
        _members.Add(member);
        if (TeamsOn && member.IsPlayer) member.Team = _members.SmallestTeam(Settings.TeamCount);
        return member;
    }

    private void Leave(string connectionId)
    {
        var member = _members.WithConnection(connectionId);
        if (member is null) return;
        RemoveFromGroups(connectionId, member);
        _members.Remove(member);
        RemoveFromRound(member);
        EndIfOnlyCpusLeft();
        UpdateEmptySince();
        BroadcastSnapshots();
    }

    private void Disconnect(string connectionId)
    {
        var member = _members.WithConnection(connectionId);
        if (member is null) return;
        var vipBefore = _members.Vip;
        member.ConnectionId = null;
        member.DisconnectedAt = _time.GetUtcNow();
        UpdateEmptySince();
        SnapshotsAfterComingOrGoing(vipBefore, null);
    }

    /// <summary>
    /// Someone connected or dropped. Mid-round only they need a snapshot (phones locking and waking in a 30-player room
    /// sent every screen a full snapshot each time): the others hear the connected flag and newcomers through
    /// PlayersChanged. In the lobby or between rounds, or when the VIP moves, everyone gets one.
    /// </summary>
    private void SnapshotsAfterComingOrGoing(RoomMember? vipBefore, string? connectionId)
    {
        if (Phase != RoomPhase.Playing || _members.Vip != vipBefore) BroadcastSnapshots();
        else if (connectionId is not null) SnapshotFor(connectionId);
    }

    private void Kick(string connectionId, int playerId)
    {
        var vip = _members.RequireVip(connectionId, "Only the VIP can remove players.");
        var target = _members.WithPlayerId(playerId) ?? throw new RoomException("No such player.");
        if (target == vip) throw new RoomException("You can't remove yourself. Leave instead.");

        _members.Remove(target);
        RemoveFromRound(target);
        EndIfOnlyCpusLeft();
        if (target.IsBot)
        {
            Settings = Settings with { CpuOpponents = _members.BotCount };
        }
        else if (target.ConnectionId is { } conn)
        {
            ToConnection(conn, ClientEvents.Kicked, "The VIP removed you from the room.");
            RemoveFromGroups(conn, target);
            _outbox.Add(() => { _onKicked?.Invoke(conn); return Task.CompletedTask; });
        }
        UpdateEmptySince();
        BroadcastSnapshots();
    }

    private void UpdateSettings(string connectionId, RoomSettingsDto settings)
    {
        _members.RequireVip(connectionId, "Only the VIP can change settings.");
        if (Phase == RoomPhase.Playing) throw new RoomException("Settings can change between rounds.");
        // Snapshots never show TestTiles, so a client can't send them back; keep the room's.
        settings = RoomRules.Normalize(Mode, settings with
        {
            TestTiles = settings.TestTiles ?? Settings.TestTiles,
            TestSeed = settings.TestSeed ?? Settings.TestSeed,
        });
        int humans = _members.HumanPlayerCount;
        if (!OnePlayer && humans + settings.CpuOpponents > MaxPlayers)
            throw new RoomException($"Rooms hold {MaxPlayers} players, CPUs included.");
        RoomRules.BuildEngineSettings(settings, _options, Math.Max(MinPlayers, humans + settings.CpuOpponents), Mode); // validates
        RoomRules.ValidateTheme(settings, _words.Themes);

        bool botsChanged = settings.CpuOpponents != Settings.CpuOpponents
            || RoomRules.ParseDifficulty(settings.CpuDifficulty) != RoomRules.ParseDifficulty(Settings.CpuDifficulty);
        bool teamsChanged = settings.TeamCount != Settings.TeamCount;
        Settings = settings;
        if (botsChanged)
        {
            _members.RemoveBots();
            AddBots();
            if (TeamsOn && !teamsChanged) foreach (var b in _members.Bots) b.Team = _members.SmallestTeam(Settings.TeamCount);
        }
        if (teamsChanged) BalanceTeams(connectionId, shuffle: false);
        BroadcastSnapshots();
    }

    // ---- Teams ------------------------------------------------------------------------------------

    private void SetTeam(string connectionId, int playerId, int team)
    {
        RequireVipBetweenRounds(connectionId);
        if (!TeamsOn) throw new RoomException("Turn teams on first.");
        if (team < 1 || team > Settings.TeamCount) throw new RoomException($"Pick a team from 1 to {Settings.TeamCount}.");
        var target = _members.WithPlayerId(playerId) is { IsPlayer: true } p ? p : throw new RoomException("No such player.");
        target.Team = team;
        BroadcastSnapshots();
    }

    /// <summary>Spreads players evenly over the teams (shuffled for "Shuffle teams"); clears teams when off.</summary>
    private void BalanceTeams(string connectionId, bool shuffle)
    {
        RequireVipBetweenRounds(connectionId);
        _members.BalanceTeams(Settings.TeamCount, shuffle ? _seedSource : null);
        BroadcastSnapshots();
    }

    private void RequireVipBetweenRounds(string connectionId)
    {
        _members.RequireVip(connectionId, "Only the VIP can change teams.");
        if (Phase == RoomPhase.Playing) throw new RoomException("Teams can change between rounds.");
    }

    /// <summary>A quick ping to the sender's teammates (no free-text chat in v1).</summary>
    private void Ping(string connectionId, string kind, CellDto? cell)
    {
        var from = _members.WithConnection(connectionId);
        if (from?.Team is not { } team || Phase != RoomPhase.Playing) return;
        if (!PingKinds.Contains(kind)) throw new RoomException("Unknown ping.");
        var dto = new TeamPingDto(from.PlayerId!.Value.Value, from.Name, kind, kind == "LookHere" ? cell : null);
        foreach (var mate in _members.Connected.Where(m => m.Team == team && m != from))
            ToConnection(mate.ConnectionId, ClientEvents.TeamPing, dto);
    }

    // ---- Helpers ----------------------------------------------------------------------------------

    /// <summary>Takes a departing player out of the round in progress (their tiles go back to the pool).</summary>
    private void RemoveFromRound(RoomMember member)
    {
        if (member.PlayerId is { } pid && _game?.State.Phase == GamePhase.Playing && IsInRound(pid))
            _game.RemovePlayer(pid, _time.GetUtcNow());
    }

    /// <summary>
    /// A round that no person is still playing ends with no winner, so CPUs don't race on for an
    /// empty room (or just a TV, which counts as someone there and keeps the room open).
    /// </summary>
    private void EndIfOnlyCpusLeft()
    {
        if (_game?.State.Phase != GamePhase.Playing) return;
        if (_members.Players.Any(m => !m.IsBot && m.PlayerId is { } p && IsInRound(p))) return;
        var now = _time.GetUtcNow();
        foreach (var bot in _members.Bots)
            if (bot.PlayerId is { } p && IsInRound(p)) _game.RemovePlayer(p, now);
    }

    /// <summary>The TV that set the room up closes it ("New room"): everyone in it is told.</summary>
    private void Close(string connectionId)
    {
        if (_members.WithConnection(connectionId) is not { Role: RoomRole.Host })
            throw new RoomException("Only the TV can close the room.");
        _botCts?.Cancel();
        ToRoom(ClientEvents.RoomClosed, "The TV closed this room. Join its new room with the code on the TV.");
    }

    private void UpdateEmptySince()
    {
        var now = _time.GetUtcNow();
        if (_members.NoHumansConnected) EmptySince ??= now;
        else EmptySince = null;
        // Only a TV or spectators connected: their sockets keep the server up for nobody.
        if (_members.NoPlayersConnected && _members.AnyWatcherConnected) WatchersOnlySince ??= now;
        else WatchersOnlySince = null;
    }
}

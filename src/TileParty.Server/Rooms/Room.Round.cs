using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Leaderboard;

namespace TileParty.Server.Rooms;

// Rounds: starting them, player actions, ticks, and keeping every client in sync with the engine.
public sealed partial class Room
{
    private Game? _game;
    private int _round;
    private RoundResultsDto? _results;
    /// <summary>The current round's Solitaire rules, which count swaps and bad DONEs for the score.</summary>
    private SolitaireMode? _solitaire;
    private readonly PartyScoreboard _scoreboard = new();
    private readonly TvGridThrottle _tvGrids = new();
    private readonly PlayerListSync _playerList = new(RoomSize.BigGroupPlayersInterval);
    private readonly PlayerListSync _tvCounts = new(RoomSize.BigGroupTvPlayersInterval, countsOnly: true);
    /// <summary>The pool count clients last heard (snapshots, Draw / Swap events, PoolChanged).</summary>
    private int _sentPool;
    private DateTimeOffset _sentPoolAt;
    /// <summary>Theme Race: last round's theme, so Surprise picks a different one.</summary>
    private string? _lastThemeId;
    /// <summary>Set while the TV ends the round, so it scores no points.</summary>
    private bool _endingEarly;

    private RoomPhase Phase => _game is null ? RoomPhase.Lobby
        : _game.State.Phase == GamePhase.Playing ? RoomPhase.Playing : RoomPhase.Ended;

    private bool IsInRound(PlayerId pid) => _game?.State.FindPlayer(pid) is { IsActive: true };

    private void StartRound(string connectionId)
    {
        _members.RequireVip(connectionId, "Only the VIP can start the round.");
        if (Phase == RoomPhase.Playing) throw new RoomException("A round is already in progress.");
        // Players who are disconnected when the round starts sit it out (they rejoin for the next one).
        var seated = _members.Players.Where(m => m.PlayerId is not null && (m.IsBot || m.IsConnected)).ToList();
        var players = seated.Select(m => m.PlayerId!.Value).ToList();
        if (players.Count < MinPlayers) throw new RoomException($"Need at least {MinPlayers} players.");

        _solitaire = Mode == GameModeKind.Solitaire ? new SolitaireMode() : null;
        var mode = RoomRules.CreateGameMode(Mode, Settings, _solitaire, TeamsOn ? AssignTeams(seated) : null);
        var theme = Settings.Theme is { } themeId ? _words.Themes.Resolve(themeId, _lastThemeId, _seedSource) : null;
        if (Settings.Theme is not null && theme is null) throw new RoomException("That theme isn't available.");
        var settings = RoomRules.BuildEngineSettings(Settings, _options, players.Count, Mode, clampPool: true, roundTheme: theme);
        _lastThemeId = theme?.Id;
        IWordList words = (RoomRules.UsesFamilyFilter(Settings) ? _words.FamilyFiltered : _words.Standard).WithHouseWords(Settings.HouseWords);

        ulong seed = Settings.TestSeed is { } testSeed && _options.AllowTestTiles ? (ulong)testSeed : _seedSource();
        _game = Game.Start(mode, players, settings, words, seed, _time.GetUtcNow());
        _sentPool = _game.State.Pool.Count;
        _round++;
        _results = null;
        _tvGrids.Reset();
        _scoreboard.StartRound();
        StartBots(_round);
        foreach (var m in _members.All)
        {
            m.ResetSent();
            var snapshot = BuildSnapshot(m);
            m.MarkSent(_game);
            ToConnection(m.ConnectionId, ClientEvents.RoundStarted, snapshot);
        }
    }

    /// <summary>The TV stops the round ("End round"): nobody wins it and it scores no Party points.</summary>
    private void EndRoundEarly(string connectionId)
    {
        if (_members.WithConnection(connectionId) is not { Role: RoomRole.Host })
            throw new RoomException("Only the TV can end the round.");
        if (Phase != RoomPhase.Playing) throw new RoomException("No round is in progress.");
        _endingEarly = true;
        _game!.EndRound(_time.GetUtcNow());
    }

    /// <summary>Puts anyone without a valid team on the smallest one; a round needs two teams.</summary>
    private Dictionary<PlayerId, int> AssignTeams(List<RoomMember> seated)
    {
        foreach (var m in seated.Where(m => m.Team is null || m.Team > Settings.TeamCount)) m.Team = _members.SmallestTeam(Settings.TeamCount);
        if (seated.Select(m => m.Team).Distinct().Count() < 2) throw new RoomException("Teams need players on at least two teams.");
        return seated.ToDictionary(m => m.PlayerId!.Value, m => m.Team!.Value);
    }

    private void Act(string connectionId, string clientActionId, Func<Game, PlayerId, DateTimeOffset, ActionResult> action)
    {
        var member = _members.WithConnection(connectionId);
        ActionResult result;
        if (member?.PlayerId is not { } pid) result = ActionResult.Reject(RejectReason.UnknownPlayer);
        else if (_game is null) result = ActionResult.Reject(RejectReason.WrongPhase);
        else result = action(_game, pid, _time.GetUtcNow());

        _actingConnection = connectionId;
        try { SyncState(); } // state updates go out before the ack so the client can drop its pending action cleanly
        finally { _actingConnection = null; }
        if (result.IsSuccess)
        {
            ToConnection(connectionId, ClientEvents.ActionAck, clientActionId);
        }
        else
        {
            var v = result.Validation;
            ToConnection(connectionId, ClientEvents.ActionRejected, new ActionRejectedDto(
                clientActionId, result.Reason.ToString(), v?.InvalidWordTexts ?? [], v?.IsConnected));
        }
    }

    /// <summary>Timers (freezes, the Co-op clock) and dropping players who stayed away too long.</summary>
    private void Tick()
    {
        var now = _time.GetUtcNow();
        if (_game is null || _game.State.Phase != GamePhase.Playing)
        {
            DropAwayPlayers(now);
            return;
        }
        _game.Tick(now);
        // One-player rooms (Solo, Solitaire) wait for the player: a phone put down for a minute drops its
        // connection, and nobody else is waiting. The sweeper closes the room after 30 minutes away.
        if (OnePlayer) return;
        foreach (var m in _members.All)
        {
            if (m.PlayerId is { } pid && m.DisconnectedAt is { } at && now - at >= _options.ReconnectGrace && IsInRound(pid)
                && _game.State.Phase == GamePhase.Playing)
            {
                _game.RemovePlayer(pid, now);
                BroadcastSnapshots();
            }
        }
        EndIfOnlyCpusLeft();
    }

    /// <summary>
    /// Between rounds, human players away longer than the reconnect grace leave the room, so they stop
    /// holding a seat (and the VIP role). They can rejoin with the code as a new player. The TV and
    /// spectators stay: they hold no seat.
    /// </summary>
    private void DropAwayPlayers(DateTimeOffset now)
    {
        var away = _members.Players.Where(m => !m.IsBot && m.DisconnectedAt is { } at && now - at >= _options.ReconnectGrace).ToList();
        if (away.Count == 0) return;
        foreach (var m in away) _members.Remove(m);
        UpdateEmptySince();
        BroadcastSnapshots();
    }

    // ---- State sync -------------------------------------------------------------------------------

    /// <summary>Turns engine events into broadcasts and sends each player any rack / grid change.</summary>
    private void SyncState()
    {
        if (_game is null) return;
        foreach (var e in _game.DrainEvents()) Publish(e);
        SyncPool();
        SyncTvGrids(force: false);
        SyncPlayers();
        SyncRacksAndGrids();
    }

    private void Publish(GameEvent e)
    {
        switch (e)
        {
            case DrawHappened d: ToRoom(ClientEvents.DrawHappened, new PoolEventDto(d.By.Value, d.PoolCount)); _sentPool = d.PoolCount; break;
            case SwapHappened s: ToRoom(ClientEvents.SwapHappened, new PoolEventDto(s.By.Value, s.PoolCount)); _sentPool = s.PoolCount; break;
            case PlayerFrozen f: ToRoom(ClientEvents.PlayerFrozen, new PlayerFrozenDto(f.Player.Value, f.Until, f.InvalidWords)); break;
            case PlayerUnfrozen u: ToRoom(ClientEvents.PlayerUnfrozen, u.Player.Value); break;
            case PlayerEliminated or PlayerRemoved: BroadcastSnapshots(); break;
            case RoundEnded r: EndRound(r.Results); break;
        }
    }

    private void EndRound(RoundResults r)
    {
        _botCts?.Cancel();
        _results = RoomDtos.Results(r, _game!.State, _round, _members, TeamsOn, Settings.Coop) with { Solitaire = RecordSolitaire(r) };
        SyncTvGrids(force: true); // the TV shows final grids before the results
        ToRoom(ClientEvents.RoundEnded, _results);
        bool early = _endingEarly;
        _endingEarly = false;
        if (Mode == GameModeKind.Party && !Settings.Coop && !early)
        {
            _scoreboard.ScoreRound(_game.State, r, TeamsOn, Settings.PointsToWin);
            ToRoom(ClientEvents.Scoreboard, _scoreboard.ToDto(_members, Settings.PointsToWin));
        }
        BroadcastSnapshots();
    }

    /// <summary>The pool count, when it changed without a Draw or Swap saying so (Co-op refills, leavers' tiles).</summary>
    private void SyncPool()
    {
        if (_game is null) return;
        var now = _time.GetUtcNow();
        bool big = RoomSize.IsBigGroup(_game.State.Players.Count);
        if (!RoomSize.PoolUpdateDue(big, _sentPool, _game.State.Pool.Count, now - _sentPoolAt)) return;
        _sentPool = _game.State.Pool.Count;
        _sentPoolAt = now;
        ToRoom(ClientEvents.PoolChanged, _sentPool);
    }

    /// <summary>Live rack / grid counts and statuses for everyone, when any of them changed.</summary>
    private void SyncPlayers()
    {
        var players = RoomDtos.Players(_members, _game?.State);
        var now = _time.GetUtcNow();
        var update = _playerList.Take(players, now);
        if (update?.Players is { } list) ToRoom(ClientEvents.PlayersChanged, list);
        else if (update?.Counts is { } counts) ToRoom(ClientEvents.PlayerCounts, counts);
        if (update is not null) _tvCounts.Note(players); // the TV is in the room group too
        // Between the phones' updates, the TV (and spectators) hear changed counts more often.
        if (RoomSize.IsBigGroup(players.Count) && _members.AnyWatcherConnected && _tvCounts.Take(players, now)?.Counts is { } tv)
            ToTv(ClientEvents.PlayerCounts, tv);
    }

    /// <summary>The connection whose action is being synced (it hears its own grid change at once).</summary>
    private string? _actingConnection;

    /// <summary>Each connected player gets their own rack and grid when they change.</summary>
    private void SyncRacksAndGrids()
    {
        foreach (var m in _members.Connected)
        {
            if (m.PlayerId is not { } pid || _game!.State.FindPlayer(pid) is not { } player) continue;
            if (m.TryMarkRack(player.Rack))
                ToConnection(m.ConnectionId, ClientEvents.RackChanged, RoomDtos.Rack(player));
            // A big group's shared grid (Teams, Co-op) reaches teammates at most every second; whoever just moved hears at once.
            var gap = RoomSize.IsBigGroup(_game.State.Players.Count) && m.ConnectionId != _actingConnection ? RoomSize.BigGroupGridInterval : TimeSpan.Zero;
            if (m.SentGrid.Take(player.Owner.Value, _game.State.GridOf(player), _time.GetUtcNow(), gap) is { } update)
                ToConnection(m.ConnectionId, update.Method, update.Dto);
        }
    }

    private void SyncTvGrids(bool force)
    {
        if (_game is null || !_members.AnyWatcherConnected) return;
        foreach (var (method, dto) in _tvGrids.TakeDue(_game.State, _time.GetUtcNow(), force, RoomSize.TvInterval(_game.State.Players.Count)))
            ToTv(method, dto);
    }

    // ---- Snapshots --------------------------------------------------------------------------------

    private RoomSnapshotDto BuildSnapshot(RoomMember m)
    {
        var state = _game?.State;
        var game = state is null ? null : RoomDtos.Game(state, _round, m.PlayerId);
        // The TV and spectators see every grid; players never see each other's mid-round (§8.6).
        List<OwnerGridDto>? grids = null;
        if (m.IsWatcher && state is not null)
        {
            grids = RoomDtos.AllGrids(state);
            _tvGrids.MarkAllSent(state);
        }
        return new RoomSnapshotDto(Code, Mode, Phase, Settings with { TestTiles = null, TestSeed = null },
            new YouDto(m.PlayerId?.Value, m.Role, m == _members.Vip), RoomDtos.Players(_members, state), game, _results, _time.GetUtcNow(),
            grids, Mode == GameModeKind.Party ? _scoreboard.ToDto(_members, Settings.PointsToWin) : null);
    }

    // ---- Solitaire --------------------------------------------------------------------------------

    /// <summary>Scores a finished Solitaire round and puts it on the leaderboard.</summary>
    private SolitaireResultDto? RecordSolitaire(RoundResults r)
    {
        if (_solitaire is null || r.WinningPlayer is not { } pid) return null;
        var score = SolitaireScore.Compute(r.Elapsed, r.WinningWords.Select(w => w.Text).ToList(), _solitaire.Swaps, _solitaire.BadDones);
        var entry = new LeaderboardEntry(Guid.NewGuid().ToString("N")[..12], _members.NameOf(pid), score.Total, Math.Round(r.Elapsed.TotalSeconds, 1),
            r.WinningWords.Count, r.LongestWord?.Word, _solitaire.Swaps, _solitaire.BadDones, _time.GetUtcNow(), score.AverageWordLength);
        var (week, all) = _leaderboard?.Record(entry) ?? (0, 0);
        return new SolitaireResultDto(score.Total, score.Speed, score.AverageWordLength, score.WordMultiplier, score.WordBonus,
            score.SwapPenalty, score.BadDonePenalty,
            _solitaire.Swaps, _solitaire.BadDones, week, all, entry.Id);
    }
}

using System.Threading.Channels;
using TileParty.Engine;
using TileParty.Engine.Bots;
using TileParty.Server.Contracts;
using TileParty.Server.Dictionary;
using TileParty.Server.Leaderboard;

namespace TileParty.Server.Rooms;

/// <summary>
/// One game room. Every public operation is queued onto a single-consumer channel, so room and
/// game state are only ever touched by one task at a time (no locks). After each operation the
/// queued outbound messages are flushed in order.
/// </summary>
public sealed class Room : IAsyncDisposable
{
    private readonly Channel<Func<Task>> _queue =
        Channel.CreateUnbounded<Func<Task>>(new UnboundedChannelOptions { SingleReader = true });
    private readonly CancellationTokenSource _cts = new();
    private readonly Task _consumer;
    private readonly Task _ticker;

    private readonly IRoomPublisher _publisher;
    private readonly TimeProvider _time;
    private readonly WordListProvider _words;
    private readonly TilePartyOptions _options;
    private readonly Func<ulong> _seedSource;

    private readonly List<Member> _members = new();
    private readonly List<Func<Task>> _outbox = new();
    private int _nextPlayerId = 1;
    private Game? _game;
    private int _round;
    private RoundResultsDto? _results;

    public Room(string code, GameModeKind mode, RoomSettingsDto settings, IRoomPublisher publisher,
        TimeProvider time, WordListProvider words, TilePartyOptions options, Func<ulong> seedSource,
        LeaderboardStore? leaderboard = null)
    {
        Code = code;
        Mode = mode;
        Settings = Normalize(mode, settings);
        _leaderboard = leaderboard;
        _publisher = publisher;
        _time = time;
        _words = words;
        _options = options;
        _seedSource = seedSource;
        CreatedAt = time.GetUtcNow();
        EmptySince = CreatedAt;
        AddBots();
        _consumer = Task.Run(ConsumeAsync);
        _ticker = Task.Run(TickLoopAsync);
    }

    public string Code { get; }
    public GameModeKind Mode { get; }
    public RoomSettingsDto Settings { get; private set; }
    public DateTimeOffset CreatedAt { get; }

    /// <summary>When the last connection left (null while anyone is connected). Read from any thread.</summary>
    public DateTimeOffset? EmptySince { get; private set; }

    private string Group => $"room:{Code}";
    private string TvGroup => $"room:{Code}:tv";
    private bool OnePlayer => Mode is GameModeKind.Solo or GameModeKind.Solitaire;
    private int MaxPlayers => OnePlayer ? 1 : 8;
    private int MinPlayers => OnePlayer ? 1 : 2;
    private readonly LeaderboardStore? _leaderboard;
    /// <summary>The current round's Solitaire rules, which count swaps and bad DONEs for the score.</summary>
    private SolitaireMode? _solitaire;

    private RoomPhase Phase => _game is null ? RoomPhase.Lobby
        : _game.State.Phase == GamePhase.Playing ? RoomPhase.Playing : RoomPhase.Ended;

    private Member? Vip => _members.FirstOrDefault(m => m.Role == RoomRole.Player && !m.IsBot);

    private static readonly string[] BotNames = ["Ada", "Bolt", "Pixel", "Gizmo", "Nova", "Echo", "Rivet", "Sprocket"];
    private CancellationTokenSource? _botCts;

    private void AddBots()
    {
        if (OnePlayer || Settings.CpuOpponents <= 0) return;
        var difficulty = ParseDifficulty(Settings.CpuDifficulty);
        var names = BotNames.OrderBy(_ => _seedSource()).Take(Settings.CpuOpponents).ToList();
        foreach (var name in names)
        {
            _members.Add(new Member(Guid.NewGuid().ToString("N"), name, RoomRole.Player, null)
            {
                PlayerId = new PlayerId(_nextPlayerId++),
                Bot = difficulty,
            });
        }
    }

    public static BotDifficulty ParseDifficulty(string? s) =>
        Enum.TryParse<BotDifficulty>(s, ignoreCase: true, out var d) ? d : BotDifficulty.Medium;

    // ---- Public operations (each runs on the room's single consumer) -----------------------------

    public Task<JoinRoomResult> JoinAsync(string connectionId, string name, RoomRole role, string? playerToken) =>
        RunAsync(() => Join(connectionId, name, role, playerToken));

    public Task LeaveAsync(string connectionId) => RunAsync(() => Leave(connectionId));

    public Task DisconnectAsync(string connectionId) => RunAsync(() => Disconnect(connectionId));

    public Task StartRoundAsync(string connectionId) => RunAsync(() => StartRound(connectionId));

    /// <summary>VIP only, between rounds. Re-creates the CPU players if their count or difficulty changed.</summary>
    public Task UpdateSettingsAsync(string connectionId, RoomSettingsDto settings) =>
        RunAsync(() => UpdateSettings(connectionId, settings));

    public Task SetTeamAsync(string connectionId, int playerId, int team) => RunAsync(() => SetTeam(connectionId, playerId, team));
    public Task BalanceTeamsAsync(string connectionId) => RunAsync(() => BalanceTeams(connectionId, shuffle: true));
    public Task PingAsync(string connectionId, string kind, CellDto? cell) => RunAsync(() => Ping(connectionId, kind, cell));

    /// <summary>VIP only. Removes a player (or CPU) from the room; a kicked human can rejoin with the code.</summary>
    public Task KickAsync(string connectionId, int playerId) => RunAsync(() => Kick(connectionId, playerId));

    public Task TickAsync() => RunAsync(Tick);

    /// <summary>Applies a player action and replies with ActionAck / ActionRejected.</summary>
    public Task ActAsync(string connectionId, string clientActionId, Func<Game, PlayerId, DateTimeOffset, ActionResult> action) =>
        RunAsync(() => Act(connectionId, clientActionId, action));

    // ---- Queue plumbing ---------------------------------------------------------------------------

    private Task RunAsync(Action work) => RunAsync(() => { work(); return true; });

    private Task<T> RunAsync<T>(Func<T> work)
    {
        var tcs = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        var queued = _queue.Writer.TryWrite(async () =>
        {
            T result;
            try
            {
                result = work();
                SyncState();
                QueueRequestedSnapshots();
            }
            catch (Exception ex)
            {
                _outbox.Clear();
                _snapshotRequested = false;
                tcs.SetException(ex);
                return;
            }
            await FlushAsync();
            tcs.SetResult(result);
        });
        if (!queued) tcs.SetException(new RoomException("This room has closed."));
        return tcs.Task;
    }

    private async Task ConsumeAsync()
    {
        await foreach (var work in _queue.Reader.ReadAllAsync())
        {
            try { await work(); }
            catch { /* a failed send must not kill the room */ }
        }
    }

    private async Task TickLoopAsync()
    {
        try
        {
            while (!_cts.IsCancellationRequested)
            {
                await Task.Delay(_options.TickInterval, _time, _cts.Token);
                if (_game?.State.Phase == GamePhase.Playing) await TickAsync();
            }
        }
        catch (OperationCanceledException) { }
        catch (RoomException) { }
    }

    private async Task FlushAsync()
    {
        var items = _outbox.ToList();
        _outbox.Clear();
        foreach (var send in items)
        {
            try { await send(); }
            catch { /* connection may have gone away mid-send */ }
        }
    }

    private void ToConnection(string? connectionId, string method, object? arg)
    {
        if (connectionId is null) return;
        _outbox.Add(() => _publisher.SendToConnectionAsync(connectionId, method, arg));
    }

    private void ToRoom(string method, object? arg) => _outbox.Add(() => _publisher.SendToGroupAsync(Group, method, arg));

    // ---- Operations -------------------------------------------------------------------------------

    private JoinRoomResult Join(string connectionId, string name, RoomRole role, string? playerToken)
    {
        var existing = playerToken is null ? null : _members.Find(m => m.Token == playerToken);
        if (existing is not null)
        {
            // Reconnect: rebind the connection and send a full snapshot.
            if (existing.ConnectionId is { } old && old != connectionId) RemoveFromGroups(old, existing);
            existing.ConnectionId = connectionId;
            existing.DisconnectedAt = null;
            existing.ResetSent();
        }
        else
        {
            name = name.Trim();
            if (name.Length is < 1 or > 16) throw new RoomException("Names must be 1–16 characters.");
            if (_words.IsOffensiveName(name)) throw new RoomException("Please pick a different name.");
            name = UniqueName(name);
            if (role == RoomRole.Player && _members.Count(m => m.Role == RoomRole.Player) >= MaxPlayers)
            {
                if (OnePlayer) throw new RoomException("This room is full.");
                role = RoomRole.Spectator; // beyond 8 players: watch
            }
            existing = new Member(Guid.NewGuid().ToString("N"), name, role, connectionId)
            {
                PlayerId = role == RoomRole.Player ? new PlayerId(_nextPlayerId++) : null,
            };
            _members.Add(existing);
            if (TeamsOn && existing.Role == RoomRole.Player) existing.Team = SmallestTeam();
        }

        EmptySince = null;
        _outbox.Add(() => _publisher.AddToGroupAsync(connectionId, Group));
        if (IsWatcher(existing)) _outbox.Add(() => _publisher.AddToGroupAsync(connectionId, TvGroup));
        BroadcastSnapshots();
        return new JoinRoomResult(existing.Token, existing.PlayerId?.Value);
    }

    private void Leave(string connectionId)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId);
        if (member is null) return;
        RemoveFromGroups(connectionId, member);
        _members.Remove(member);
        if (member.PlayerId is { } pid && _game?.State.Phase == GamePhase.Playing && IsInRound(pid))
            _game.RemovePlayer(pid, _time.GetUtcNow());
        UpdateEmptySince();
        BroadcastSnapshots();
    }

    private void Disconnect(string connectionId)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId);
        if (member is null) return;
        member.ConnectionId = null;
        member.DisconnectedAt = _time.GetUtcNow();
        UpdateEmptySince();
        BroadcastSnapshots();
    }

    private void StartRound(string connectionId)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId) ?? throw new RoomException("You are not in this room.");
        if (member != Vip) throw new RoomException("Only the VIP can start the round.");
        if (Phase == RoomPhase.Playing) throw new RoomException("A round is already in progress.");
        // Players who are disconnected when the round starts sit it out (they rejoin for the next one).
        var players = _members.Where(m => m.Role == RoomRole.Player && m.PlayerId is not null && (m.IsBot || m.ConnectionId is not null))
            .Select(m => m.PlayerId!.Value).ToList();
        if (players.Count < MinPlayers) throw new RoomException($"Need at least {MinPlayers} players.");

        _solitaire = Mode == GameModeKind.Solitaire ? new SolitaireMode() : null;
        IGameMode mode = Mode == GameModeKind.Solo ? new SoloMode() : _solitaire ?? (Settings.Coop ? new CoopMode() : new ClassicMode());
        if (TeamsOn)
        {
            var inRound = _members.Where(m => m.PlayerId is { } id && players.Contains(id)).ToList();
            foreach (var m in inRound.Where(m => m.Team is null || m.Team > Settings.TeamCount)) m.Team = SmallestTeam();
            if (inRound.Select(m => m.Team).Distinct().Count() < 2) throw new RoomException("Teams need players on at least two teams.");
            mode = new TeamsMode(inRound.ToDictionary(m => m.PlayerId!.Value, m => m.Team!.Value));
        }
        var settings = BuildEngineSettings(Settings, _options, players.Count, Mode, clampPool: true);
        bool filter = Settings.FamilyFilter || (Settings.Coop && CoopPreset.For(Settings.CoopDifficulty).FamilyFilter);
        IWordList words = (filter ? _words.FamilyFiltered : _words.Standard).WithHouseWords(Settings.HouseWords);

        ulong seed = Settings.TestSeed is { } testSeed && _options.AllowTestTiles ? (ulong)testSeed : _seedSource();
        _game = Game.Start(mode, players, settings, words, seed, _time.GetUtcNow());
        _round++;
        _results = null;
        _tvSent.Clear();
        if (_matchWinner is not null) // the last round won the match: this one starts a new match
        {
            _scores.Clear();
            _lastPoints.Clear();
            _matchWinner = null;
        }
        StartBots(_round);
        foreach (var m in _members)
        {
            m.ResetSent();
            var snapshot = BuildSnapshot(m);
            m.MarkSent(_game);
            ToConnection(m.ConnectionId, ClientEvents.RoundStarted, snapshot);
        }
    }

    private void UpdateSettings(string connectionId, RoomSettingsDto settings)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId) ?? throw new RoomException("You are not in this room.");
        if (member != Vip) throw new RoomException("Only the VIP can change settings.");
        if (Phase == RoomPhase.Playing) throw new RoomException("Settings can change between rounds.");
        // Snapshots never show TestTiles, so a client can't send them back; keep the room's.
        settings = Normalize(Mode, settings with { TestTiles = settings.TestTiles ?? Settings.TestTiles, TestSeed = settings.TestSeed ?? Settings.TestSeed });
        int humans = _members.Count(m => m.Role == RoomRole.Player && !m.IsBot);
        if (!OnePlayer && humans + settings.CpuOpponents > MaxPlayers)
            throw new RoomException($"Rooms hold {MaxPlayers} players, CPUs included.");
        BuildEngineSettings(settings, _options, Math.Max(MinPlayers, humans + settings.CpuOpponents), Mode); // validates

        bool botsChanged = settings.CpuOpponents != Settings.CpuOpponents
            || ParseDifficulty(settings.CpuDifficulty) != ParseDifficulty(Settings.CpuDifficulty);
        bool teamsChanged = settings.TeamCount != Settings.TeamCount;
        Settings = settings;
        if (botsChanged)
        {
            _members.RemoveAll(m => m.IsBot);
            AddBots();
            if (TeamsOn && !teamsChanged) foreach (var b in _members.Where(m => m.IsBot)) b.Team = SmallestTeam();
        }
        if (teamsChanged) BalanceTeams(connectionId, shuffle: false);
        BroadcastSnapshots();
    }

    // ---- Teams ------------------------------------------------------------------------------------

    private bool TeamsOn => Settings.TeamCount >= 2;

    private int SmallestTeam() =>
        Enumerable.Range(1, Settings.TeamCount)
            .OrderBy(t => _members.Count(m => m.Role == RoomRole.Player && m.Team == t)).ThenBy(t => t).First();

    private void SetTeam(string connectionId, int playerId, int team)
    {
        RequireVipBetweenRounds(connectionId);
        if (!TeamsOn) throw new RoomException("Turn teams on first.");
        if (team < 1 || team > Settings.TeamCount) throw new RoomException($"Pick a team from 1 to {Settings.TeamCount}.");
        var target = _members.Find(m => m.PlayerId?.Value == playerId && m.Role == RoomRole.Player) ?? throw new RoomException("No such player.");
        target.Team = team;
        BroadcastSnapshots();
    }

    /// <summary>Spreads players evenly over the teams (shuffled for "Shuffle teams"); clears teams when off.</summary>
    private void BalanceTeams(string connectionId, bool shuffle)
    {
        RequireVipBetweenRounds(connectionId);
        var players = _members.Where(m => m.Role == RoomRole.Player).ToList();
        if (!TeamsOn) { players.ForEach(m => m.Team = null); BroadcastSnapshots(); return; }
        if (shuffle) players = players.OrderBy(_ => _seedSource()).ToList();
        for (int i = 0; i < players.Count; i++) players[i].Team = i % Settings.TeamCount + 1;
        BroadcastSnapshots();
    }

    private static readonly HashSet<string> PingKinds = ["NeedVowel", "NeedConsonant", "Stuck", "LookHere"];

    /// <summary>A quick ping to the sender's teammates (no free-text chat in v1).</summary>
    private void Ping(string connectionId, string kind, CellDto? cell)
    {
        var from = _members.Find(m => m.ConnectionId == connectionId);
        if (from?.Team is not { } team || Phase != RoomPhase.Playing) return;
        if (!PingKinds.Contains(kind)) throw new RoomException("Unknown ping.");
        var dto = new TeamPingDto(from.PlayerId!.Value.Value, from.Name, kind, kind == "LookHere" ? cell : null);
        foreach (var mate in _members.Where(m => m.Team == team && m != from && m.ConnectionId is not null))
            ToConnection(mate.ConnectionId, ClientEvents.TeamPing, dto);
    }

    private void RequireVipBetweenRounds(string connectionId)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId) ?? throw new RoomException("You are not in this room.");
        if (member != Vip) throw new RoomException("Only the VIP can change teams.");
        if (Phase == RoomPhase.Playing) throw new RoomException("Teams can change between rounds.");
    }

    private string TeamLabel(int team)
    {
        var names = _members.Where(m => m.Team == team && m.Role == RoomRole.Player).Select(m => m.Name).ToList();
        return names.Count == 0 ? $"Team {team}" : $"Team {team} ({string.Join(" & ", names)})";
    }

    private void Kick(string connectionId, int playerId)
    {
        var vip = _members.Find(m => m.ConnectionId == connectionId) ?? throw new RoomException("You are not in this room.");
        if (vip != Vip) throw new RoomException("Only the VIP can remove players.");
        var target = _members.Find(m => m.PlayerId?.Value == playerId) ?? throw new RoomException("No such player.");
        if (target == vip) throw new RoomException("You can't remove yourself. Leave instead.");

        _members.Remove(target);
        if (_game?.State.Phase == GamePhase.Playing && IsInRound(target.PlayerId!.Value))
            _game.RemovePlayer(target.PlayerId!.Value, _time.GetUtcNow());
        if (target.IsBot)
        {
            Settings = Settings with { CpuOpponents = _members.Count(m => m.IsBot) };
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

    /// <summary>Lets the manager forget a kicked connection's room mapping.</summary>
    private Action<string>? _onKicked;
    public void OnKicked(Action<string> handler) => _onKicked = handler;

    private string UniqueName(string name)
    {
        bool Taken(string n) => _members.Any(m => string.Equals(m.Name, n, StringComparison.OrdinalIgnoreCase));
        if (!Taken(name)) return name;
        for (int i = 2; ; i++)
        {
            var suffix = $" {i}";
            var candidate = (name.Length + suffix.Length > 16 ? name[..(16 - suffix.Length)] : name) + suffix;
            if (!Taken(candidate)) return candidate;
        }
    }

    private void Act(string connectionId, string clientActionId, Func<Game, PlayerId, DateTimeOffset, ActionResult> action)
    {
        var member = _members.Find(m => m.ConnectionId == connectionId);
        ActionResult result;
        if (member?.PlayerId is not { } pid) result = ActionResult.Reject(RejectReason.UnknownPlayer);
        else if (_game is null) result = ActionResult.Reject(RejectReason.WrongPhase);
        else result = action(_game, pid, _time.GetUtcNow());

        SyncState(); // state updates go out before the ack so the client can drop its pending action cleanly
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

    private void Tick()
    {
        if (_game is null || _game.State.Phase != GamePhase.Playing) return;
        var now = _time.GetUtcNow();
        _game.Tick(now);
        foreach (var m in _members)
        {
            if (m.PlayerId is { } pid && m.DisconnectedAt is { } at && now - at >= _options.ReconnectGrace && IsInRound(pid)
                && _game.State.Phase == GamePhase.Playing)
            {
                _game.RemovePlayer(pid, now);
                BroadcastSnapshots();
            }
        }
    }

    // ---- State sync -------------------------------------------------------------------------------

    /// <summary>Turns engine events into broadcasts and sends each player any rack / grid change.</summary>
    private void SyncState()
    {
        if (_game is null) return;
        foreach (var e in _game.DrainEvents())
        {
            switch (e)
            {
                case DrawHappened d: ToRoom(ClientEvents.DrawHappened, new PoolEventDto(d.By.Value, d.PoolCount)); break;
                case SwapHappened s: ToRoom(ClientEvents.SwapHappened, new PoolEventDto(s.By.Value, s.PoolCount)); break;
                case PlayerFrozen f: ToRoom(ClientEvents.PlayerFrozen, new PlayerFrozenDto(f.Player.Value, f.Until, f.InvalidWords)); break;
                case PlayerUnfrozen u: ToRoom(ClientEvents.PlayerUnfrozen, u.Player.Value); break;
                case PlayerEliminated or PlayerRemoved: BroadcastSnapshots(); break;
                case RoundEnded r:
                    _botCts?.Cancel();
                    _results = BuildResults(r.Results) with { Solitaire = RecordSolitaire(r.Results) };
                    SyncTvGrids(force: true); // the TV shows final grids before the results
                    ToRoom(ClientEvents.RoundEnded, _results);
                    if (Mode == GameModeKind.Party && !Settings.Coop)
                    {
                        ScoreRound(r.Results);
                        ToRoom(ClientEvents.Scoreboard, BuildScoreboard());
                    }
                    BroadcastSnapshots();
                    break;
            }
        }

        SyncTvGrids(force: false);

        var players = BuildPlayers();
        var signature = string.Join(';', players.Select(p => $"{p.Id}:{p.Status}:{p.RackCount}:{p.GridCount}:{p.Connected}:{p.FrozenUntilUtc}"));
        if (signature != _sentPlayers)
        {
            _sentPlayers = signature;
            ToRoom(ClientEvents.PlayersChanged, players);
        }

        foreach (var m in _members)
        {
            if (m.ConnectionId is null || m.PlayerId is not { } pid) continue;
            var player = _game.State.FindPlayer(pid);
            if (player is null) continue;
            var rackSig = string.Join(',', player.Rack.Tiles.Select(t => t.Id.Value));
            if (rackSig != m.SentRack)
            {
                m.SentRack = rackSig;
                ToConnection(m.ConnectionId, ClientEvents.RackChanged, RackDto(player));
            }
            var grid = _game.State.GridOf(player);
            if (grid.Version != m.SentGridVersion)
            {
                m.SentGridVersion = grid.Version;
                ToConnection(m.ConnectionId, ClientEvents.GridChanged, new GridChangedDto(player.Owner.Value, grid.Version, GridDto(grid)));
            }
        }
    }

    /// <summary>Requests a fresh RoomSnapshot for every connected member at the end of this command.</summary>
    private void BroadcastSnapshots() => _snapshotRequested = true;

    private bool _snapshotRequested;
    private string? _sentPlayers;

    private void QueueRequestedSnapshots()
    {
        if (!_snapshotRequested) return;
        _snapshotRequested = false;
        foreach (var m in _members)
            if (m.ConnectionId is not null) ToConnection(m.ConnectionId, ClientEvents.RoomSnapshot, BuildSnapshot(m));
    }

    // ---- CPU players ----------------------------------------------------------------------------

    private void StartBots(int round)
    {
        _botCts?.Cancel();
        var bots = _members.Where(m => m.IsBot).ToList();
        if (bots.Count == 0) return;
        _botCts = CancellationTokenSource.CreateLinkedTokenSource(_cts.Token);
        var ct = _botCts.Token;
        var lexicon = _words.LexiconFor(Settings.FamilyFilter);
        IWordList words = Settings.FamilyFilter ? _words.FamilyFiltered : _words.Standard;
        foreach (var bot in bots)
        {
            var brain = new BotBrain(lexicon, words, BotProfile.For(bot.Bot!.Value), new SeededRandom(_seedSource()));
            _ = Task.Run(() => RunBotAsync(bot.PlayerId!.Value, brain, round, ct), ct);
        }
    }

    /// <summary>
    /// A CPU player behaves like a client: it looks at its own view, thinks off the room's queue,
    /// then sends ordinary actions back through the queue, paced like a person.
    /// </summary>
    private async Task RunBotAsync(PlayerId bot, BotBrain brain, int round, CancellationToken ct)
    {
        var profile = brain.Profile;
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await PauseAsync(profile.ThinkTime, ct);
                var view = await RunAsync(() => IsLive(round) ? BotView.From(_game!.State, _game.Mode, bot) with { SharedGrid = SharesGridWithHuman(bot) } : null);
                if (view is null) return;

                switch (brain.Decide(view))
                {
                    // Shared grid: whole words in one checked action, so CPUs never leave half-laid words.
                    case BotPlace place when view.Teammates > 0:
                        await PauseAsync(profile.PerTileTime * place.Placements.Count, ct);
                        await BotActAsync(round, bot, (g, p, now) => BotRunner.PlaceChecked(g, p, place, now));
                        break;
                    case BotRearrange re when view.Teammates > 0:
                        await PauseAsync(profile.PerTileTime * Math.Max(2, re.Moves.Count / 3), ct);
                        await BotActAsync(round, bot, (g, p, now) => BotRunner.RearrangeChecked(g, p, re, now));
                        break;
                    case BotPlace place:
                        foreach (var (tile, cell) in place.Placements)
                        {
                            await PauseAsync(profile.PerTileTime, ct);
                            if (!await BotActAsync(round, bot, (g, p, now) => g.PlaceTile(p, tile.Id, cell, now))) break;
                        }
                        break;
                    case BotRearrange re:
                        await PauseAsync(profile.PerTileTime * Math.Max(2, re.Moves.Count / 3), ct);
                        await BotActAsync(round, bot, (g, p, now) => g.MoveTiles(p, re.Moves, now));
                        break;
                    case BotReturn ret:
                        foreach (var id in ret.Tiles)
                            if (!await BotActAsync(round, bot, (g, p, now) => g.ReturnTile(p, id, now))) break;
                        break;
                    case BotSwap swap:
                        await BotActAsync(round, bot, (g, p, now) => g.Swap(p, swap.Tile, now));
                        break;
                    case BotDraw:
                        await BotActAsync(round, bot, (g, p, now) => g.Draw(p, now));
                        break;
                    case BotDone:
                        await BotActAsync(round, bot, (g, p, now) => g.Done(p, now));
                        break;
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (RoomException) { }
    }

    /// <summary>A CPU on a team with a human only adds to the shared grid; all-CPU teams may rearrange.</summary>
    private bool SharesGridWithHuman(PlayerId bot)
    {
        var me = _game!.State.FindPlayer(bot)!;
        return _game.State.ActivePlayers.Any(p => p.Owner == me.Owner && p.Id != bot
            && _members.Find(m => m.PlayerId == p.Id) is { IsBot: false });
    }

    private bool IsLive(int round) => _game is { State.Phase: GamePhase.Playing } && _round == round;

    private Task<bool> BotActAsync(int round, PlayerId bot, Func<Game, PlayerId, DateTimeOffset, ActionResult> action) =>
        RunAsync(() => IsLive(round) && action(_game!, bot, _time.GetUtcNow()).IsSuccess);

    private Task PauseAsync(TimeSpan baseDelay, CancellationToken ct)
    {
        var scaled = baseDelay * _options.BotSpeedMultiplier * (0.75 + Random.Shared.NextDouble() * 0.5);
        // Instant bots (tests) still yield 1 ms of real time so a waiting bot never spins a core.
        return scaled <= TimeSpan.Zero ? Task.Delay(TimeSpan.FromMilliseconds(1), ct) : Task.Delay(scaled, _time, ct);
    }

    // ---- TV and Party scoring ---------------------------------------------------------------------

    private static bool IsWatcher(Member m) => m.Role is RoomRole.Host or RoomRole.Spectator;

    /// <summary>Grid version and time last sent to the TV group, per player.</summary>
    private readonly Dictionary<PlayerId, (int Version, DateTimeOffset At)> _tvSent = new();
    private static readonly TimeSpan TvGridInterval = TimeSpan.FromMilliseconds(100);

    /// <summary>
    /// Sends changed grids to the TV group, at most every 100 ms per player (DESIGN.md §8.5). A change
    /// held back here goes out on a later command or the 250 ms tick, so the TV lags by ≤ ~250 ms.
    /// </summary>
    private void SyncTvGrids(bool force)
    {
        if (_game is null || !_members.Any(m => IsWatcher(m) && m.ConnectionId is not null)) return;
        var now = _time.GetUtcNow();
        foreach (var p in _game.State.Players)
        {
            var grid = _game.State.GridOf(p);
            if (_tvSent.TryGetValue(p.Id, out var sent) && sent.Version == grid.Version) continue;
            if (!force && _tvSent.ContainsKey(p.Id) && now - sent.At < TvGridInterval) continue;
            _tvSent[p.Id] = (grid.Version, now);
            _outbox.Add(() => _publisher.SendToGroupAsync(TvGroup, ClientEvents.TvGrid, new OwnerGridDto(p.Id.Value, grid.Version, GridDto(grid))));
        }
    }

    private readonly Dictionary<PlayerId, int> _scores = new();
    private readonly Dictionary<PlayerId, int> _lastPoints = new();
    private PlayerId? _matchWinner;

    /// <summary>Winner +3; +1 for each other player still in the round with 5 or fewer tiles left (§3.6).</summary>
    private void ScoreRound(RoundResults r)
    {
        _lastPoints.Clear();
        foreach (var p in _game!.State.Players)
        {
            // Teams: the whole winning team gets 3; a team "close to finishing" has ≤ 5 tiles left between them.
            bool won = r.Winner is { } w && p.Owner == w && (TeamsOn || p.Id == r.WinningPlayer);
            int left = TeamsOn ? _game.State.Players.Where(x => x.Owner == p.Owner).Sum(x => x.Rack.Count) : p.Rack.Count;
            int pts = won ? 3 : p.IsActive && left <= 5 ? 1 : 0;
            _lastPoints[p.Id] = pts;
            _scores[p.Id] = _scores.GetValueOrDefault(p.Id) + pts;
        }
        var leader = _scores.OrderByDescending(kv => kv.Value).ThenByDescending(kv => _lastPoints.GetValueOrDefault(kv.Key)).FirstOrDefault();
        if (leader.Value >= Settings.PointsToWin) _matchWinner = leader.Key;
    }

    private ScoreboardDto BuildScoreboard()
    {
        string NameOf(PlayerId id) => _members.Find(m => m.PlayerId == id)?.Name ?? "Player";
        var scores = _members.Where(m => m.PlayerId is { } id && (_scores.ContainsKey(id) || m.Role == RoomRole.Player))
            .Select(m => new ScoreDto(m.PlayerId!.Value.Value, m.Name, _scores.GetValueOrDefault(m.PlayerId!.Value), _lastPoints.GetValueOrDefault(m.PlayerId!.Value)))
            .OrderByDescending(s => s.Points).ThenBy(s => s.Name, StringComparer.Ordinal).ToList();
        return new ScoreboardDto(scores, Settings.PointsToWin, _matchWinner?.Value, _matchWinner is { } w ? NameOf(w) : null);
    }

    // ---- Solitaire ------------------------------------------------------------------------------

    /// <summary>Solitaire has one fixed rule set so every score on the leaderboard is comparable.</summary>
    public static RoomSettingsDto Normalize(GameModeKind mode, RoomSettingsDto dto) => mode != GameModeKind.Solitaire ? dto
        : new RoomSettingsDto { HandSize = SolitaireHand, MinWordLength = 3, TestTiles = dto.TestTiles, TestSeed = dto.TestSeed };

    public const int SolitaireHand = 21;

    /// <summary>Scores a finished Solitaire round and puts it on the leaderboard.</summary>
    private SolitaireResultDto? RecordSolitaire(RoundResults r)
    {
        if (_solitaire is null || r.WinningPlayer is not { } pid) return null;
        var score = SolitaireScore.Compute(r.Elapsed, r.WinningWords.Select(w => w.Text).ToList(), _solitaire.Swaps, _solitaire.BadDones);
        var name = _members.Find(m => m.PlayerId == pid)?.Name ?? "Player";
        var entry = new LeaderboardEntry(Guid.NewGuid().ToString("N")[..12], name, score.Total, Math.Round(r.Elapsed.TotalSeconds, 1),
            r.WinningWords.Count, r.LongestWord?.Word, _solitaire.Swaps, _solitaire.BadDones, _time.GetUtcNow(), score.AverageWordLength);
        var (week, all) = _leaderboard?.Record(entry) ?? (0, 0);
        return new SolitaireResultDto(score.Total, score.Speed, score.AverageWordLength, score.WordMultiplier, score.WordBonus,
            score.SwapPenalty, score.BadDonePenalty,
            _solitaire.Swaps, _solitaire.BadDones, week, all, entry.Id);
    }

    // ---- DTO builders -----------------------------------------------------------------------------

    public RoomSnapshotDto BuildSnapshot(Member m)
    {
        GameDto? game = null;
        if (_game is not null)
        {
            var player = m.PlayerId is { } pid ? _game.State.FindPlayer(pid) : null;
            var grid = player is null ? null : _game.State.GridOf(player);
            game = new GameDto(_round, _game.State.StartedAt, _game.State.Pool.Count,
                player is null ? null : RackDto(player),
                grid is null ? null : GridDto(grid),
                grid?.Version ?? 0,
                player?.FrozenUntil,
                _game.State.Settings.TimeLimit is { } limit ? _game.State.StartedAt + limit : null);
        }
        var players = BuildPlayers();
        // The TV and spectators see every grid; players never see each other's mid-round (§8.6).
        var grids = IsWatcher(m) && _game is not null
            ? _game.State.Players.Select(p => { var g = _game.State.GridOf(p); return new OwnerGridDto(p.Id.Value, g.Version, GridDto(g)); }).ToList()
            : null;
        if (grids is not null)
            // The snapshot carries these versions; the throttle only spaces out later updates.
            foreach (var p in _game!.State.Players) _tvSent[p.Id] = (_game.State.GridOf(p).Version, DateTimeOffset.MinValue);
        return new RoomSnapshotDto(Code, Mode, Phase, Settings with { TestTiles = null, TestSeed = null },
            new YouDto(m.PlayerId?.Value, m.Role, m == Vip), players, game, _results, _time.GetUtcNow(),
            grids, Mode == GameModeKind.Party ? BuildScoreboard() : null);
    }

    private List<PlayerDto> BuildPlayers() =>
        _members.Where(x => x.Role == RoomRole.Player && x.PlayerId is not null).Select(x =>
        {
            var p = _game?.State.FindPlayer(x.PlayerId!.Value);
            return new PlayerDto(x.PlayerId!.Value.Value, x.Name, x == Vip, x.IsBot, x.IsBot || x.ConnectionId is not null,
                p?.Status.ToString() ?? "Waiting", p?.Rack.Count ?? 0, p is null ? 0 : _game!.State.GridOf(p).Count,
                p?.FrozenUntil, x.Team);
        }).ToList();

    private RoundResultsDto BuildResults(RoundResults r)
    {
        string NameOf(PlayerId id) => _members.Find(m => m.PlayerId == id)?.Name ?? "Player";
        var winnerGrid = r.Winner is { } w && _game!.State.Grids.TryGetValue(w, out var g) ? GridDto(g) : [];
        var longestPlayer = r.LongestWord is { } lw ? _game!.State.Players.FirstOrDefault(p => p.Owner == lw.Owner) : null;
        return new RoundResultsDto(
            _round,
            r.WinningPlayer?.Value,
            r.WinningPlayer is { } wp ? (Settings.Coop ? "Everyone" : TeamsOn && r.Winner is { } wt ? TeamLabel(wt.Value) : NameOf(wp)) : null,
            winnerGrid,
            r.WinningWords.Select(x => new WordDto(x.Text, x.Direction.ToString(), x.Cells.Select(c => new CellDto(c.X, c.Y)).ToList())).ToList(),
            r.TilesRemaining.Select(kv => new TilesRemainingDto(kv.Key.Value, NameOf(kv.Key), kv.Value)).ToList(),
            r.LongestWord is { } l ? new LongestWordDto(l.Word, longestPlayer?.Id.Value, longestPlayer is null ? null : NameOf(longestPlayer.Id)) : null,
            r.FastestDraw is { } f ? new FastestDrawDto(f.Player.Value, NameOf(f.Player), f.Duration.TotalSeconds) : null,
            r.Elapsed.TotalSeconds,
            TeamsOn && r.Winner is { } team ? team.Value : null,
            r.Coop is { } c ? new CoopResultDto(c.TilesTotal, c.TilesScored, c.Completed, c.TimeLeft.TotalSeconds, c.Stars) : null);
    }

    private static IReadOnlyList<TileDto> RackDto(PlayerState p) =>
        p.Rack.Tiles.Select(t => new TileDto(t.Id.Value, t.Letter.ToString())).ToList();

    private static IReadOnlyList<PlacedTileDto> GridDto(Grid g) =>
        g.Cells.OrderBy(c => c.Key.Y).ThenBy(c => c.Key.X)
            .Select(c => new PlacedTileDto(c.Value.Id.Value, c.Value.Letter.ToString(), c.Key.X, c.Key.Y)).ToList();

    // ---- Helpers ----------------------------------------------------------------------------------

    /// <param name="clampPool">At round start, more players may have joined since the pool was chosen:
    /// shrink it to fit the 144 tiles instead of refusing to start.</param>
    public static GameSettings BuildEngineSettings(RoomSettingsDto dto, TilePartyOptions options, int players, GameModeKind mode,
        bool clampPool = false)
    {
        dto = Normalize(mode, dto);
        TileSetDefinition tileSet;
        int? hand = dto.HandSize;
        if (dto.Coop)
        {
            if (mode is GameModeKind.Solo or GameModeKind.Solitaire) throw new RoomException("Co-op needs a room with friends.");
            if (dto.TeamCount > 0 || dto.CpuOpponents > 0) throw new RoomException("Co-op is everyone together: no teams or CPU players.");
            if (dto.CoopMinutes is < 2 or > 10) throw new RoomException("The co-op timer is 2–10 minutes.");
            var preset = CoopPreset.For(dto.CoopDifficulty);
            var tiles = dto.TestTiles is { Length: > 0 } t && options.AllowTestTiles
                ? new TileSetDefinition("Test", t.ToUpperInvariant().Where(char.IsAsciiLetterUpper).GroupBy(c => c).ToDictionary(g => g.Key, g => g.Count()))
                : TileSetDefinition.Standard.Scaled(Math.Min(TileSetDefinition.Standard.Total, preset.Tiles(players)));
            if (dto.TestTiles is { Length: > 0 } && !options.AllowTestTiles) throw new RoomException("Test tile sets are disabled.");
            var coop = new GameSettings
            {
                TileSet = tiles,
                StartingHandSize = CoopMode.RackSize,
                MinWordLength = dto.MinWordLength,
                TimeLimit = TimeSpan.FromMinutes(dto.CoopMinutes ?? preset.Minutes),
            };
            try { coop.Validate(players); }
            catch (ArgumentException ex) { throw new RoomException(ex.Message); }
            return coop;
        }

        if (dto.TestTiles is { Length: > 0 } test)
        {
            if (!options.AllowTestTiles) throw new RoomException("Test tile sets are disabled.");
            var letters = test.ToUpperInvariant().Where(char.IsAsciiLetterUpper).ToList();
            tileSet = new TileSetDefinition("Test", letters.GroupBy(c => c).ToDictionary(g => g.Key, g => g.Count()));
            // Deal the whole test set, or the chosen hand if smaller (the rest becomes the pool).
            hand = Math.Max(GameSettings.MinHandSize, Math.Min(hand ?? int.MaxValue, letters.Count / players));
        }
        else
        {
            tileSet = dto.TileSet == "Double" ? TileSetDefinition.Double : TileSetDefinition.Standard;
            if (mode == GameModeKind.Solo && hand is { } h && h < 11)
                throw new RoomException("Solo hands are 11–30 tiles.");
            if (dto.PoolSize is { } pool)
            {
                // Build a set that deals everyone's hand and leaves exactly this many in the pool, never
                // more than the real 144 tiles: no letter ever exceeds its standard count (two Qs, etc.).
                int dealt = (hand ?? GameSettings.DefaultHandSize(players)) * players;
                int max = Math.Max(0, TileSetDefinition.Standard.Total - dealt);
                if (clampPool) pool = Math.Clamp(pool, 0, max);
                if (pool < 0 || pool > max) throw new RoomException($"With these hands the pool can hold 0–{max} tiles.");
                tileSet = TileSetDefinition.Standard.Scaled(dealt + pool);
            }
        }

        if (dto.CpuOpponents is < 0 or > 3) throw new RoomException("Choose 0–3 CPU opponents.");
        if (dto.CpuOpponents > 0 && mode == GameModeKind.Solo) throw new RoomException("CPU opponents need a Classic room.");
        if (dto.HouseWords.Count > WordList.MaxHouseWords) throw new RoomException($"Up to {WordList.MaxHouseWords} house words.");
        if (dto.HouseWords.Any(w => WordList.NormalizeWord(w) is null || w.Trim().Length > 15))
            throw new RoomException("House words are 2–15 letters, A–Z only.");
        if (dto.TeamCount is not (0 or 2 or 3 or 4)) throw new RoomException("Teams: off, or 2–4 teams.");
        if (dto.TeamCount > 0 && mode == GameModeKind.Solo) throw new RoomException("Solo has no teams.");
        if (mode == GameModeKind.Party && dto.PointsToWin is < 5 or > 30) throw new RoomException("Points to win must be 5–30.");

        var settings = new GameSettings
        {
            TileSet = tileSet,
            StartingHandSize = hand,
            DonePenalty = dto.DonePenalty == "Strict" ? DonePenaltyKind.Strict : DonePenaltyKind.PartyFreeze,
            FreezeDuration = TimeSpan.FromSeconds(dto.FreezeSeconds),
            MinWordLength = dto.MinWordLength,
        };
        try { settings.Validate(players); }
        catch (ArgumentException ex) { throw new RoomException(ex.Message); }
        return settings;
    }

    private bool IsInRound(PlayerId pid) => _game?.State.FindPlayer(pid) is { IsActive: true };

    private void UpdateEmptySince()
    {
        if (_members.Where(m => !m.IsBot).All(m => m.ConnectionId is null)) EmptySince ??= _time.GetUtcNow();
        else EmptySince = null;
    }

    private void RemoveFromGroups(string connectionId, Member m)
    {
        _outbox.Add(() => _publisher.RemoveFromGroupAsync(connectionId, Group));
        if (IsWatcher(m)) _outbox.Add(() => _publisher.RemoveFromGroupAsync(connectionId, TvGroup));
    }

    public async ValueTask DisposeAsync()
    {
        _botCts?.Cancel();
        _queue.Writer.TryComplete();
        await _cts.CancelAsync();
        try { await Task.WhenAll(_consumer, _ticker); } catch { }
        _cts.Dispose();
    }

    public sealed class Member(string token, string name, RoomRole role, string? connectionId)
    {
        public string Token { get; } = token;
        public string Name { get; } = name;
        public RoomRole Role { get; } = role;
        public PlayerId? PlayerId { get; init; }
        /// <summary>Set for CPU players.</summary>
        public BotDifficulty? Bot { get; init; }
        /// <summary>Team number when teams are on.</summary>
        public int? Team { get; set; }
        public bool IsBot => Bot is not null;
        public string? ConnectionId { get; set; } = connectionId;
        public DateTimeOffset? DisconnectedAt { get; set; }
        internal string? SentRack { get; set; }
        internal int SentGridVersion { get; set; } = -1;

        internal void ResetSent()
        {
            SentRack = null;
            SentGridVersion = -1;
        }

        internal void MarkSent(Game game)
        {
            if (PlayerId is not { } pid || game.State.FindPlayer(pid) is not { } p) return;
            SentRack = string.Join(',', p.Rack.Tiles.Select(t => t.Id.Value));
            SentGridVersion = game.State.GridOf(p).Version;
        }
    }
}

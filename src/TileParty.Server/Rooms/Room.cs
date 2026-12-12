using System.Threading.Channels;
using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Dictionary;
using TileParty.Server.Leaderboard;

namespace TileParty.Server.Rooms;

/// <summary>
/// One game room. Every public operation is queued onto a single-consumer channel, so room and
/// game state are only ever touched by one task at a time (no locks). After each operation the
/// queued outbound messages are flushed in order.
/// </summary>
/// <remarks>
/// The class is split by concern:
/// <list type="bullet">
/// <item><c>Room.cs</c>: construction, the public API and the queue / outbox plumbing.</item>
/// <item><c>Room.Lobby.cs</c>: joining, leaving, kicking, settings, teams and pings.</item>
/// <item><c>Room.Round.cs</c>: starting rounds, player actions, ticks and state sync to clients.</item>
/// <item><c>Room.Bots.cs</c>: CPU players.</item>
/// </list>
/// Pure pieces live in their own types: <see cref="RoomRules"/> (settings), <see cref="RoomMembers"/>,
/// <see cref="RoomDtos"/> (wire mapping), <see cref="PartyScoreboard"/> and <see cref="TvGridThrottle"/>.
/// </remarks>
public sealed partial class Room : IAsyncDisposable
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
    private readonly LeaderboardStore? _leaderboard;
    private readonly ILogger? _logger;

    private readonly RoomMembers _members = new();
    private readonly List<Func<Task>> _outbox = new();
    private bool _snapshotRequested;

    /// <summary>Lets the manager forget a kicked connection's room mapping.</summary>
    private Action<string>? _onKicked;

    public Room(string code, GameModeKind mode, RoomSettingsDto settings, IRoomPublisher publisher,
        TimeProvider time, WordListProvider words, TilePartyOptions options, Func<ulong> seedSource,
        LeaderboardStore? leaderboard = null, ILogger? logger = null)
    {
        _logger = logger;
        Code = code;
        Mode = mode;
        Settings = RoomRules.Normalize(mode, settings);
        _leaderboard = leaderboard;
        _publisher = publisher;
        _time = time;
        _words = words;
        _options = options;
        _seedSource = seedSource;
        CreatedAt = time.GetUtcNow();
        EmptySince = CreatedAt;
        LastHumanActivity = CreatedAt;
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
    /// <summary>Since when only a TV or spectators have been connected (no human player); null otherwise.</summary>
    public DateTimeOffset? WatchersOnlySince { get; private set; }
    /// <summary>When a person last did anything here (joined, played, changed settings). CPUs don't count.</summary>
    public DateTimeOffset LastHumanActivity { get; private set; }

    private void Touch() => LastHumanActivity = _time.GetUtcNow();

    private string Group => $"room:{Code}";
    private string TvGroup => $"room:{Code}:tv";
    private bool OnePlayer => RoomRules.IsOnePlayer(Mode);
    private int MaxPlayers => RoomRules.MaxPlayers(Mode);
    private int MinPlayers => RoomRules.MinPlayers(Mode);
    private bool TeamsOn => Settings.TeamCount >= 2;

    // ---- Public operations (each runs on the room's single consumer) -----------------------------

    public Task<JoinRoomResult> JoinAsync(string connectionId, string name, RoomRole role, string? playerToken) =>
        RunAsync(() => { Touch(); return Join(connectionId, name, role, playerToken); });

    public Task LeaveAsync(string connectionId) => RunAsync(() => Leave(connectionId));

    public Task DisconnectAsync(string connectionId) => RunAsync(() => Disconnect(connectionId));

    public Task StartRoundAsync(string connectionId) => RunAsync(() => { Touch(); StartRound(connectionId); });

    /// <summary>VIP only, between rounds. Re-creates the CPU players if their count or difficulty changed.</summary>
    public Task UpdateSettingsAsync(string connectionId, RoomSettingsDto settings) =>
        RunAsync(() => { Touch(); UpdateSettings(connectionId, settings); });

    public Task SetTeamAsync(string connectionId, int playerId, int team) => RunAsync(() => { Touch(); SetTeam(connectionId, playerId, team); });
    public Task BalanceTeamsAsync(string connectionId) => RunAsync(() => { Touch(); BalanceTeams(connectionId, shuffle: true); });
    public Task PingAsync(string connectionId, string kind, CellDto? cell) => RunAsync(() => { Touch(); Ping(connectionId, kind, cell); });

    /// <summary>VIP only. Removes a player (or CPU) from the room; a kicked human can rejoin with the code.</summary>
    public Task KickAsync(string connectionId, int playerId) => RunAsync(() => { Touch(); Kick(connectionId, playerId); });

    public Task TickAsync() => RunAsync(Tick);

    /// <summary>Applies a player action and replies with ActionAck / ActionRejected.</summary>
    public Task ActAsync(string connectionId, string clientActionId, Func<Game, PlayerId, DateTimeOffset, ActionResult> action) =>
        RunAsync(() => { Touch(); Act(connectionId, clientActionId, action); });

    public void OnKicked(Action<string> handler) => _onKicked = handler;

    /// <summary>The TV ends the round in progress (no winner).</summary>
    public Task EndRoundAsync(string connectionId) => RunAsync(() => { Touch(); EndRoundEarly(connectionId); });

    /// <summary>The TV closes the room; the caller (RoomManager) then removes it.</summary>
    public Task CloseAsync(string connectionId) => RunAsync(() => Close(connectionId));

    /// <summary>Tells everyone still connected that the room is closing (call before disposing it).</summary>
    public Task NotifyClosingAsync(string message = "This room has closed. Start a new one to keep playing.") =>
        RunAsync(() => ToRoom(ClientEvents.RoomClosed, message));

    // ---- Queue plumbing ---------------------------------------------------------------------------

    private Task RunAsync(Action work) => RunAsync(() => { work(); return true; });

    /// <summary>
    /// Queues work for the single consumer. After the work, engine events become messages, then the
    /// outbox is flushed. If the work throws, nothing it queued is sent.
    /// </summary>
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
                _snapshotOnlyFor.Clear();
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
                await TickAsync(); // between rounds too: away players leave after the grace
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

    // ---- Outbox -----------------------------------------------------------------------------------

    private void ToConnection(string? connectionId, string method, object? arg)
    {
        if (connectionId is null) return;
        _outbox.Add(() => _publisher.SendToConnectionAsync(connectionId, method, arg));
    }

    private void ToRoom(string method, object? arg) => _outbox.Add(() => _publisher.SendToGroupAsync(Group, method, arg));

    private void ToTv(string method, object? arg) => _outbox.Add(() => _publisher.SendToGroupAsync(TvGroup, method, arg));

    private void AddToGroups(string connectionId, RoomMember m)
    {
        _outbox.Add(() => _publisher.AddToGroupAsync(connectionId, Group));
        if (m.IsWatcher) _outbox.Add(() => _publisher.AddToGroupAsync(connectionId, TvGroup));
    }

    private void RemoveFromGroups(string connectionId, RoomMember m)
    {
        _outbox.Add(() => _publisher.RemoveFromGroupAsync(connectionId, Group));
        if (m.IsWatcher) _outbox.Add(() => _publisher.RemoveFromGroupAsync(connectionId, TvGroup));
    }

    /// <summary>Requests a fresh RoomSnapshot for every connected member at the end of this command.</summary>
    private void BroadcastSnapshots() => _snapshotRequested = true;

    /// <summary>Requests a RoomSnapshot for one connection only (a reconnect mid-round); everyone else hears PlayersChanged.</summary>
    private void SnapshotFor(string connectionId) => _snapshotOnlyFor.Add(connectionId);
    private readonly HashSet<string> _snapshotOnlyFor = new();

    private void QueueRequestedSnapshots()
    {
        var targets = _snapshotRequested ? _members.Connected.ToList()
            : _members.Connected.Where(m => _snapshotOnlyFor.Contains(m.ConnectionId!)).ToList();
        _snapshotRequested = false;
        _snapshotOnlyFor.Clear();
        if (targets.Count == 0) return;
        // A watcher's snapshot resets the TV group's grid baseline: bring every watcher up to date first, so the
        // ones not getting a snapshot don't miss a held-back change.
        if (targets.Any(m => m.IsWatcher)) SyncTvGrids(force: true);
        foreach (var m in targets)
        {
            ToConnection(m.ConnectionId, ClientEvents.RoomSnapshot, BuildSnapshot(m));
            if (_game is not null) m.MarkSent(_game); // the snapshot carried the rack and grid: later updates build on it
        }
    }

    public async ValueTask DisposeAsync()
    {
        _botCts?.Cancel();
        _queue.Writer.TryComplete();
        await _cts.CancelAsync();
        try { await Task.WhenAll(_consumer, _ticker); } catch { }
        _cts.Dispose();
    }
}

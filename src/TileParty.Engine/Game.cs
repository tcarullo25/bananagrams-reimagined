namespace TileParty.Engine;

/// <summary>
/// Engine façade for one round. Deterministic: the same mode, players, settings, seed and
/// command sequence (with the same timestamps) always produce the same state.
/// Not thread-safe: the host must serialize calls (one command consumer per room).
/// </summary>
public sealed class Game
{
    private Game(IGameMode mode, GameState state)
    {
        Mode = mode;
        State = state;
    }

    public IGameMode Mode { get; }
    public GameState State { get; }

    /// <summary>Deals starting hands and starts the round ("Go").</summary>
    public static Game Start(IGameMode mode, IReadOnlyList<PlayerId> players, GameSettings settings,
        IWordList words, ulong seed, DateTimeOffset now)
    {
        if (players.Distinct().Count() != players.Count) throw new ArgumentException("Duplicate player ids.", nameof(players));
        settings.Validate(players.Count);

        words = WordList.WithMinLength(words, settings.MinWordLength);
        var rng = new SeededRandom(seed);
        var pool = new TileBag(settings.TileSet.CreateTiles(), rng);
        var playerStates = players.Select(p => new PlayerState(p, mode.OwnerFor(p))).ToList();
        var state = new GameState(settings, words, rng, pool, playerStates, now);

        int hand = settings.HandSizeFor(mode.ParticipantCount(state));
        foreach (var p in playerStates) p.Rack.AddRange(pool.Draw(hand)!);

        return new Game(mode, state);
    }

    public RoundResults? Results => State.Results;

    public IReadOnlyList<GameEvent> DrainEvents() => State.DrainEvents();

    // ---- Tile movement (shared by all modes) --------------------------------------------------

    public ActionResult PlaceTile(PlayerId playerId, TileId tile, Cell cell, DateTimeOffset now)
    {
        if (Precheck(playerId, now, out var player) is { } fail) return fail;
        if (!player.Rack.Contains(tile)) return ActionResult.Reject(RejectReason.TileNotInRack);
        var grid = State.GridOf(player);
        player.Rack.TryRemove(tile, out var t);
        var reason = grid.Place(t, cell);
        if (reason != RejectReason.None)
        {
            player.Rack.Add(t);
            return ActionResult.Reject(reason);
        }
        Mode.AfterPlace(State, player);
        return ActionResult.Ok;
    }

    public ActionResult MoveTile(PlayerId playerId, TileId tile, Cell cell, DateTimeOffset now)
    {
        if (Precheck(playerId, now, out var player) is { } fail) return fail;
        var reason = State.GridOf(player).Move(tile, cell);
        return reason == RejectReason.None ? ActionResult.Ok : ActionResult.Reject(reason);
    }

    /// <summary>Grid → rack. The tile goes to the rack of the player who returned it (matters in Teams).</summary>
    public ActionResult ReturnTile(PlayerId playerId, TileId tile, DateTimeOffset now)
    {
        if (Precheck(playerId, now, out var player) is { } fail) return fail;
        if (!State.GridOf(player).TryRemove(tile, out var t)) return ActionResult.Reject(RejectReason.TileNotOnGrid);
        player.Rack.Add(t);
        return ActionResult.Ok;
    }

    /// <summary>Atomic multi-tile move (word drag). Tiles may come from the rack or the player's grid.</summary>
    public ActionResult MoveTiles(PlayerId playerId, IReadOnlyList<(TileId Id, Cell To)> moves, DateTimeOffset now)
    {
        if (Precheck(playerId, now, out var player) is { } fail) return fail;
        var grid = State.GridOf(player);
        var fromRack = player.Rack.Tiles.Where(t => moves.Any(m => m.Id == t.Id)).ToDictionary(t => t.Id);
        var reason = grid.PlaceMany(moves, fromRack);
        if (reason != RejectReason.None) return ActionResult.Reject(reason);
        foreach (var id in fromRack.Keys) player.Rack.TryRemove(id, out _);
        if (fromRack.Count > 0) Mode.AfterPlace(State, player);
        return ActionResult.Ok;
    }

    // ---- Mode actions -------------------------------------------------------------------------

    public ActionResult Draw(PlayerId playerId, DateTimeOffset now) =>
        Precheck(playerId, now, out var p) ?? ThemeCheck(Mode.CanDraw, p, draw: true) ?? Mode.ApplyDraw(State, p, now);

    public ActionResult Swap(PlayerId playerId, TileId tile, DateTimeOffset now) =>
        Precheck(playerId, now, out var p) ?? Mode.ApplySwap(State, p, tile, now);

    public ActionResult Done(PlayerId playerId, DateTimeOffset now) =>
        Precheck(playerId, now, out var p) ?? ThemeCheck(Mode.CanDone, p, draw: false) ?? Mode.ApplyDone(State, p, now);

    /// <summary>Non-mutating checks, e.g. to decide which buttons glow.</summary>
    public ActionResult CanDraw(PlayerId playerId, DateTimeOffset now) =>
        Precheck(playerId, now, out var p) ?? ThemeCheck(Mode.CanDraw, p, draw: true) ?? Mode.CanDraw(State, p);

    public ActionResult CanDone(PlayerId playerId, DateTimeOffset now) =>
        Precheck(playerId, now, out var p) ?? ThemeCheck(Mode.CanDone, p, draw: false) ?? Mode.CanDone(State, p);

    /// <summary>Ends the round now with no winner (the host stopped it).</summary>
    public ActionResult EndRound(DateTimeOffset now)
    {
        if (State.Phase != GamePhase.Playing) return ActionResult.Reject(RejectReason.WrongPhase);
        State.EndRound(null, null, now);
        return ActionResult.Ok;
    }

    /// <summary>A player leaves (or times out). Their tiles return to the pool.</summary>
    public ActionResult RemovePlayer(PlayerId playerId, DateTimeOffset now)
    {
        if (State.Phase != GamePhase.Playing) return ActionResult.Reject(RejectReason.WrongPhase);
        var player = State.FindPlayer(playerId);
        if (player is null) return ActionResult.Reject(RejectReason.UnknownPlayer);
        if (player.Status == PlayerStatus.Removed) return ActionResult.Reject(RejectReason.NotActive);

        State.ReturnAllTilesToPool(player);
        player.Status = PlayerStatus.Removed;
        player.FrozenUntil = null;
        State.Emit(new PlayerRemoved(player.Id, State.Pool.Count));
        State.EndIfNoActivePlayers(now);
        return ActionResult.Ok;
    }

    public void Tick(DateTimeOffset now)
    {
        if (State.Phase == GamePhase.Playing) Mode.Tick(State, now);
    }

    // ---- Helpers ------------------------------------------------------------------------------

    /// <summary>
    /// Theme Race (every mode): after the mode's own checks pass (so "place all your tiles" still comes
    /// first), the grid needs enough theme words. Null = carry on. Short is a plain rejection, no penalty.
    /// </summary>
    private ActionResult? ThemeCheck(Func<GameState, PlayerState, ActionResult> modeCheck, PlayerState player, bool draw)
    {
        if (State.Settings.Theme is not { } rule || !rule.AppliesTo(draw)) return null;
        var check = modeCheck(State, player);
        return check.IsSuccess ? rule.Check(State.GridOf(player), draw) : check;
    }

    private ActionResult? Precheck(PlayerId playerId, DateTimeOffset now, out PlayerState player)
    {
        player = State.FindPlayer(playerId)!;
        if (State.Phase != GamePhase.Playing) return ActionResult.Reject(RejectReason.WrongPhase);
        if (player is null) return ActionResult.Reject(RejectReason.UnknownPlayer);
        if (!player.IsActive) return ActionResult.Reject(RejectReason.NotActive);
        if (player.IsFrozen(now)) return ActionResult.Reject(RejectReason.Frozen);
        return null;
    }
}

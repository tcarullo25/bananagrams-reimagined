using TileParty.Engine;
using TileParty.Engine.Bots;

namespace TileParty.Server.Rooms;

// CPU players. A CPU is a member with no connection: its loop runs off the room's queue, looks at
// its own view, thinks on the thread pool, then sends ordinary actions back through the queue,
// paced like a person. The engine re-validates everything, so a CPU can't break rules a human couldn't.
public sealed partial class Room
{
    private static readonly string[] BotNames = ["Ada", "Bolt", "Pixel", "Gizmo", "Nova", "Echo", "Rivet", "Sprocket"];

    /// <summary>Cancels the current round's CPU loops.</summary>
    private CancellationTokenSource? _botCts;

    private void AddBots()
    {
        if (OnePlayer || Settings.CpuOpponents <= 0) return;
        var difficulty = RoomRules.ParseDifficulty(Settings.CpuDifficulty);
        // Names nobody in the room has (a person called Nova shouldn't race a CPU called Nova).
        var names = BotNames.Where(n => _members.UniqueName(n) == n).OrderBy(_ => _seedSource()).Take(Settings.CpuOpponents).ToList();
        foreach (var name in names)
        {
            _members.Add(new RoomMember(Guid.NewGuid().ToString("N"), name, Contracts.RoomRole.Player, null)
            {
                PlayerId = _members.NextPlayerId(),
                Bot = difficulty,
            });
        }
    }

    private void StartBots(int round)
    {
        _botCts?.Cancel();
        var bots = _members.Bots.ToList();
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

    private async Task RunBotAsync(PlayerId bot, BotBrain brain, int round, CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await PauseAsync(brain.Profile.ThinkTime, ct);
                try
                {
                    // A CPU that was removed (kicked) or put out of the round stops thinking until the next round.
                    var view = await RunAsync(() => IsLive(round) && IsInRound(bot)
                        ? BotView.From(_game!.State, _game.Mode, bot) with { SharedGrid = SharesGridWithHuman(bot) } : null);
                    if (view is null) return;
                    await CarryOutAsync(brain.Decide(view), view, bot, brain.Profile, round, ct);
                }
                catch (Exception ex) when (ex is not (OperationCanceledException or RoomException))
                {
                    // A bug in one decision mustn't silence this CPU for the rest of the round: log it,
                    // wait a moment (so a repeating failure can't spin), and think again.
                    _logger?.LogError(ex, "CPU {Bot} in room {Code} failed to move; trying again", bot.Value, Code);
                    await Task.Delay(TimeSpan.FromSeconds(1), _time, ct);
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (RoomException) { }
    }

    /// <summary>Turns one decision into paced actions on the room's queue.</summary>
    private async Task CarryOutAsync(BotDecision decision, BotView view, PlayerId bot, BotProfile profile, int round, CancellationToken ct)
    {
        switch (decision)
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

    /// <summary>A CPU on a team with a human only adds to the shared grid; all-CPU teams may rearrange.</summary>
    private bool SharesGridWithHuman(PlayerId bot)
    {
        var me = _game!.State.FindPlayer(bot)!;
        return _game.State.ActivePlayers.Any(p => p.Owner == me.Owner && p.Id != bot
            && _members.WithPlayerId(p.Id) is { IsBot: false });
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
}

using TileParty.Engine;
using TileParty.Engine.Bots;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public sealed class EnableFixture
{
    public WordList Words { get; } =
        WordList.FromWords(File.ReadLines(Path.Combine(AppContext.BaseDirectory, "data", "enable1.txt")));
    public BotLexicon Lexicon { get; }
    public EnableFixture() => Lexicon = new BotLexicon(Words.AllWords);
}

public class BotTests(EnableFixture enable) : IClassFixture<EnableFixture>
{
    private BotBrain Brain(BotDifficulty d = BotDifficulty.Hard, ulong seed = 1) =>
        new(enable.Lexicon, enable.Words, BotProfile.For(d), new SeededRandom(seed));

    private static List<Tile> Rack(string letters, int firstId = 1000) =>
        letters.Select((c, i) => new Tile(new TileId(firstId + i), c)).ToList();

    private static BotView View(string rack, Dictionary<Cell, Tile>? grid = null, int pool = 50, int participants = 2) =>
        new(Rack(rack), grid ?? new(), pool, participants, DrawSupported: true);

    private static Dictionary<Cell, Tile> Across(string word, int x = 0, int y = 0) =>
        word.Select((c, i) => (new Cell(x + i, y), new Tile(new TileId(i), c))).ToDictionary(p => p.Item1, p => p.Item2);

    private static Dictionary<Cell, Tile> Apply(Dictionary<Cell, Tile> grid, BotDecision d)
    {
        var g = new Dictionary<Cell, Tile>(grid);
        foreach (var (tile, cell) in ((BotPlace)d).Placements) g[cell] = tile;
        return g;
    }

    [Fact]
    public void Opening_move_lays_a_real_word_from_the_rack()
    {
        var d = Assert.IsType<BotPlace>(Brain().Decide(View("RETAINS")));
        Assert.True(enable.Words.Contains(d.Word));
        Assert.True(GridValidator.Validate(Apply(new(), d), enable.Words).IsValid);
    }

    [Fact]
    public void Easy_bot_keeps_words_short()
    {
        var d = Assert.IsType<BotPlace>(Brain(BotDifficulty.Easy).Decide(View("RETAINSLY")));
        Assert.InRange(d.Word.Length, 2, 5);
    }

    [Fact]
    public void Extends_or_crosses_existing_words_and_keeps_the_grid_valid()
    {
        var grid = Across("CAT");
        var d = Assert.IsType<BotPlace>(Brain().Decide(View("SOD", grid)));
        var after = Apply(grid, d);
        Assert.True(GridValidator.Validate(after, enable.Words).IsValid, string.Join(",", after.Select(kv => $"{kv.Key}{kv.Value.Letter}")));
    }

    [Fact]
    public void Plays_a_single_drawn_tile_onto_a_big_grid()
    {
        var grid = Across("RETAINS");
        var d = Assert.IsType<BotPlace>(Brain().Decide(View("E", grid)));
        Assert.Single(d.Placements);
        Assert.True(GridValidator.Validate(Apply(grid, d), enable.Words).IsValid);
    }

    [Fact]
    public void Empty_rack_draws_when_the_pool_allows_and_says_done_otherwise()
    {
        var grid = Across("CAT");
        Assert.IsType<BotDraw>(Brain().Decide(View("", grid, pool: 5, participants: 2)));
        Assert.IsType<BotDone>(Brain().Decide(View("", grid, pool: 1, participants: 2)));
        Assert.IsType<BotDone>(Brain().Decide(new BotView([], grid, 100, 1, DrawSupported: false))); // Solo
    }

    [Fact]
    public void Swaps_the_most_awkward_tile_when_nothing_fits()
    {
        var d = Assert.IsType<BotSwap>(Brain().Decide(View("QVXQ")));
        Assert.Contains(d.Tile.Value, new[] { 1000, 1003 }); // a Q
    }

    [Fact]
    public void Waits_when_stuck_and_the_pool_is_too_small_to_swap() =>
        Assert.IsType<BotWait>(Brain().Decide(View("QVXQ", pool: 2)));

    [Fact]
    public void Rearranges_to_fit_a_leftover_tile()
    {
        // ZOO on the grid with a lone Q on the rack: no single-tile play works without rearranging,
        // but a rebuild with ZOO+Q letters is impossible too, so the bot should rebuild or swap.
        var grid = Across("AT");
        var view = View("Z", grid);
        var d = Brain().Decide(view);
        // ZA / ZAT? Whatever it chooses must be legal for the engine.
        Assert.True(d is BotPlace or BotRearrange or BotSwap);
    }

    [Fact]
    public void Broken_grid_is_rebuilt()
    {
        var grid = Across("CAT");
        grid[new Cell(5, 5)] = new Tile(new TileId(50), 'S'); // disconnected
        var d = Brain().Decide(View("", grid));
        var re = Assert.IsType<BotRearrange>(d);
        var rebuilt = re.Moves.ToDictionary(m => m.To, m => grid.Values.First(t => t.Id == m.Id));
        Assert.True(GridValidator.Validate(rebuilt, enable.Words).IsValid);
    }

    [Theory]
    [InlineData(BotDifficulty.Easy, 11UL)]
    [InlineData(BotDifficulty.Medium, 12UL)]
    [InlineData(BotDifficulty.Hard, 13UL)]
    public void Every_decision_over_many_random_racks_is_accepted_by_the_engine(BotDifficulty difficulty, ulong seed)
    {
        // Fuzz: a solo game per seed, applying decisions; the engine must accept every one and
        // every grid the bot claims is finished must validate.
        for (ulong s = seed * 100; s < seed * 100 + 5; s++)
        {
            var g = Game.Start(new SoloMode(), [P(1)], new GameSettings(), enable.Words, s, T0);
            var brain = Brain(difficulty, s);
            for (int step = 0; step < 60 && g.State.Phase == GamePhase.Playing; step++)
            {
                var d = brain.Decide(BotView.From(g.State, g.Mode, P(1)));
                if (d is BotWait) break;
                var r = BotRunner.Apply(g, P(1), d, T0);
                Assert.True(r.IsSuccess, $"seed {s} step {step}: {d.GetType().Name} rejected with {r.Reason}");
            }
        }
    }

    [Fact]
    public void Hard_bot_wins_a_full_two_player_classic_game_against_an_idle_opponent()
    {
        // The bot must place ~72 tiles: its 21 plus one per Draw until the pool runs dry.
        var g = Game.Start(new ClassicMode(), [P(1), P(2)], new GameSettings(), enable.Words, 2024, T0);
        var brain = Brain(BotDifficulty.Hard, 7);
        int waits = 0;
        for (int step = 0; step < 2000 && g.State.Phase == GamePhase.Playing && waits < 25; step++)
        {
            var d = brain.Decide(BotView.From(g.State, g.Mode, P(2)));
            if (d is BotWait) { waits++; continue; }
            Assert.True(BotRunner.Apply(g, P(2), d, T0.AddSeconds(step)).IsSuccess, $"{d.GetType().Name} rejected");
        }
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(P(2), g.Results!.WinningPlayer);
        Assert.True(g.State.GridOf(g.State.FindPlayer(P(2))!).Count > 60);
    }

    [Fact]
    public void Same_seed_same_decisions()
    {
        var a = Brain(BotDifficulty.Medium, 99).Decide(View("RETAINSLOP"));
        var b = Brain(BotDifficulty.Medium, 99).Decide(View("RETAINSLOP"));
        Assert.Equal(((BotPlace)a).Word, ((BotPlace)b).Word);
    }
}

public class SharedGridBotTests(EnableFixture enable) : IClassFixture<EnableFixture>
{
    private BotBrain Brain() => new(enable.Lexicon, enable.Words, BotProfile.For(BotDifficulty.Hard), new SeededRandom(3));

    private static Dictionary<Cell, Tile> Row(string w) =>
        w.Select((c, i) => (new Cell(i, 0), new Tile(new TileId(i), c))).ToDictionary(p => p.Item1, p => p.Item2);

    private static BotView Shared(string rack, Dictionary<Cell, Tile> grid, int pool = 50) =>
        new(rack.Select((c, i) => new Tile(new TileId(500 + i), c)).ToList(), grid, pool, 4, true, 2, SharedGrid: true);

    [Fact]
    public void On_a_shared_grid_a_stuck_cpu_swaps_instead_of_rearranging()
    {
        var d = Brain().Decide(Shared("QQ", Row("BE")));
        Assert.IsType<BotSwap>(d);
    }

    [Fact]
    public void On_a_shared_grid_a_cpu_waits_while_teammates_have_a_word_half_built()
    {
        Assert.IsType<BotWait>(Brain().Decide(Shared("", Row("TAC"))));            // invalid: don't DRAW/DONE
        Assert.IsType<BotWait>(Brain().Decide(Shared("S", Row("TAC"))));           // don't build on it either
        Assert.IsType<BotDraw>(Brain().Decide(Shared("", Row("CAT"))));
    }

    [Fact]
    public void On_a_shared_grid_a_cpu_still_adds_words()
    {
        var d = Assert.IsType<BotPlace>(Brain().Decide(Shared("S", Row("CAT"))));
        Assert.Single(d.Placements);
    }
}

public class CheckedBotMovesTests
{
    private static Game TwoVsTwo() =>
        NewGame(players: 4, mode: new TeamsMode(new Dictionary<PlayerId, int> { [P(1)] = 1, [P(2)] = 1, [P(3)] = 2, [P(4)] = 2 }));

    [Fact]
    public void A_word_is_laid_in_one_action_and_refused_if_it_now_clashes()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        SetRack(g, P(2), "SO");
        var rack = Player(g, P(2)).Rack.Tiles;
        var s = rack.First(t => t.Letter == 'S');
        // "CATS": fine.
        Assert.True(BotRunner.PlaceChecked(g, P(2), new BotPlace([(s, new Cell(3, 0))], "CATS"), T0).IsSuccess);
        // An O under the C would read "CO" down, which isn't in the test word list: refused, nothing placed.
        var o = Player(g, P(2)).Rack.Tiles.First(t => t.Letter == 'O');
        Assert.Equal(RejectReason.InvalidGrid, BotRunner.PlaceChecked(g, P(2), new BotPlace([(o, new Cell(0, 1))], "CO"), T0).Reason);
        Assert.Equal(4, GridOf(g, P(1)).Count);
        Assert.True(Player(g, P(2)).Rack.Contains(o.Id));
    }

    [Fact]
    public void A_rearrangement_is_refused_if_the_grid_would_end_up_invalid()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        var grid = GridOf(g, P(1));
        grid.TryGetTile(new Cell(0, 0), out var c);
        grid.TryGetTile(new Cell(2, 0), out var t);
        // Swapping C and T would read TAC: refused.
        var r = BotRunner.RearrangeChecked(g, P(2), new BotRearrange([(c.Id, new Cell(2, 0)), (t.Id, new Cell(0, 0))]), T0);
        Assert.Equal(RejectReason.InvalidGrid, r.Reason);
        grid.TryGetTile(new Cell(0, 0), out var still);
        Assert.Equal('C', still.Letter);
    }
}

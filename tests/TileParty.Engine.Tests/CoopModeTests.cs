using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class CoopModeTests
{
    private static Game Coop(int players = 3, int total = 60, TimeSpan? limit = null) =>
        NewGame(players, new GameSettings
        {
            TileSet = TileSetDefinition.Standard.Scaled(total),
            StartingHandSize = CoopMode.RackSize,
            TimeLimit = limit ?? TimeSpan.FromMinutes(5),
        }, mode: new CoopMode());

    [Fact]
    public void Everyone_shares_one_grid_and_gets_a_rack_of_7()
    {
        var g = Coop();
        Assert.Single(g.State.Grids);
        Assert.Same(GridOf(g, P(1)), GridOf(g, P(3)));
        Assert.All(g.State.Players, p => Assert.Equal(7, p.Rack.Count));
        Assert.Equal(60 - 21, g.State.Pool.Count);
    }

    [Fact]
    public void Placing_refills_your_rack_from_the_pool()
    {
        var g = Coop();
        var t = Player(g, P(1)).Rack.Tiles[0];
        int pool = g.State.Pool.Count;
        Assert.True(g.PlaceTile(P(1), t.Id, new Cell(0, 0), T0).IsSuccess);
        Assert.Equal(7, Player(g, P(1)).Rack.Count);
        Assert.Equal(pool - 1, g.State.Pool.Count);
    }

    [Fact]
    public void Refill_stops_when_the_pool_is_empty()
    {
        var g = Coop();
        SetPoolSize(g, 0);
        var t = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), t.Id, new Cell(0, 0), T0);
        Assert.Equal(6, Player(g, P(1)).Rack.Count);
    }

    [Fact]
    public void An_empty_rack_refills_when_a_leaver_puts_tiles_back_in_the_pool()
    {
        // Bug pass: refills only happened after a placement, so a player with an empty rack had nothing
        // to place and could never get the tiles a leaver returned (stuck until the timer).
        var g = Coop(players: 2, total: 14);
        Assert.Equal(0, g.State.Pool.Count);
        int x = 0;
        foreach (var t in Player(g, P(1)).Rack.Tiles.ToList()) g.PlaceTile(P(1), t.Id, new Cell(x++, 0), T0);
        Assert.True(Player(g, P(1)).Rack.IsEmpty);

        g.RemovePlayer(P(2), T0);
        Assert.Equal(7, g.State.Pool.Count);
        g.Tick(T0);

        Assert.Equal(7, Player(g, P(1)).Rack.Count);
        Assert.Equal(0, g.State.Pool.Count);
    }

    [Fact]
    public void Multi_tile_moves_from_the_rack_refill_too()
    {
        var g = Coop();
        var tiles = Player(g, P(2)).Rack.Tiles.Take(2).ToList();
        Assert.True(g.MoveTiles(P(2), [(tiles[0].Id, new Cell(0, 0)), (tiles[1].Id, new Cell(1, 0))], T0).IsSuccess);
        Assert.Equal(7, Player(g, P(2)).Rack.Count);
    }

    [Fact]
    public void Swap_is_one_for_one_and_draw_does_not_exist()
    {
        var g = Coop();
        int pool = g.State.Pool.Count;
        var r = g.Swap(P(1), Player(g, P(1)).Rack.Tiles[0].Id, T0);
        Assert.Single(r.TilesReceived);
        Assert.Equal(7, Player(g, P(1)).Rack.Count);
        Assert.Equal(pool, g.State.Pool.Count);
        Assert.Equal(RejectReason.NotSupportedInMode, g.Draw(P(1), T0).Reason);
    }

    [Fact]
    public void Done_needs_the_pool_and_every_rack_empty_and_a_valid_grid()
    {
        var g = Coop(players: 2, total: 60);
        SetRack(g, P(1), "CAT");
        SetRack(g, P(2), "S");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.Equal(RejectReason.RackNotEmpty, g.Done(P(1), T0).Reason); // P2 still holds S
        PlaceWord(g, P(2), "CATS", 0, 0);
        var r = g.Done(P(2), T0.AddMinutes(2));
        Assert.True(r.IsSuccess);
        var o = g.Results!.Coop!;
        Assert.True(o.Completed);
        Assert.Equal(3, o.Stars);                      // half+ used, all done, ≥ 1 min left
        Assert.Equal(TimeSpan.FromMinutes(3), o.TimeLeft);
        Assert.Equal(CoopMode.Group, g.Results.Winner);
    }

    [Fact]
    public void Invalid_done_is_rejected_without_penalty()
    {
        var g = Coop(players: 2, total: 60);
        SetRack(g, P(1), "TAC");
        SetRack(g, P(2), "");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "TAC", 0, 0);
        var r = g.Done(P(1), T0);
        Assert.Equal(RejectReason.InvalidGrid, r.Reason);
        Assert.Null(Player(g, P(1)).FrozenUntil);
    }

    [Fact] // Edge case 11
    public void Timer_running_out_ends_the_round_and_only_valid_grid_tiles_count()
    {
        var g = Coop(players: 2, total: 40, limit: TimeSpan.FromMinutes(2));
        SetRack(g, P(1), "CATSD");
        PlaceWord(g, P(1), "CATS", 0, 0);   // valid group of 4
        g.PlaceTile(P(1), Player(g, P(1)).Rack.Tiles.First(t => t.Letter == 'D').Id, new Cell(0, 5), T0); // stray tile
        g.Tick(T0.AddSeconds(119));
        Assert.Equal(GamePhase.Playing, g.State.Phase);
        g.Tick(T0.AddMinutes(2));
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        var o = g.Results!.Coop!;
        Assert.False(o.Completed);
        Assert.Equal(4, o.TilesScored);   // racks and the stray D don't count
        Assert.Equal(0, o.Stars);         // 4 of 40 is under half
        Assert.Null(g.Results.Winner);
    }

    [Theory]
    [InlineData(new[] { "CATS" }, 4)]
    [InlineData(new[] { "CAT", "..O", "..E" }, 5)]             // CAT + TOE
    [InlineData(new[] { "CATX" }, 0)]                          // the only word is invalid
    [InlineData(new[] { "CAT.", "...", "DOG" }, 3)]            // two groups: the biggest counts
    [InlineData(new[] { "CAT", ".QZ" }, 1 - 1)]                // AQ and TZ invalid → C alone → 0
    public void Counting_valid_tiles(string[] rows, int expected) =>
        Assert.Equal(expected, CoopMode.CountValidTiles(GridFrom(rows).Cells, Words));
}

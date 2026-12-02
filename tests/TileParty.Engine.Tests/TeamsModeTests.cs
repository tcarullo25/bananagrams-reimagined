using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class TeamsModeTests
{
    // P1 + P2 = team 1, P3 + P4 = team 2.
    private static Game TwoVsTwo(GameSettings? s = null) =>
        NewGame(players: 4, s, mode: new TeamsMode(new Dictionary<PlayerId, int> { [P(1)] = 1, [P(2)] = 1, [P(3)] = 2, [P(4)] = 2 }));

    [Fact]
    public void Teammates_share_one_grid_and_keep_their_own_racks()
    {
        var g = TwoVsTwo();
        Assert.Same(GridOf(g, P(1)), GridOf(g, P(2)));
        Assert.NotSame(GridOf(g, P(1)), GridOf(g, P(3)));
        Assert.Equal(2, g.State.Grids.Count);
        Assert.All(g.State.Players, p => Assert.Equal(21, p.Rack.Count));
    }

    [Fact]
    public void A_teammate_can_move_a_tile_the_other_placed()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "A");
        var a = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0);
        Assert.True(g.MoveTile(P(2), a.Id, new Cell(3, 3), T0).IsSuccess);
        Assert.Equal(RejectReason.TileNotOnGrid, g.MoveTile(P(3), a.Id, new Cell(1, 1), T0).Reason); // other team
    }

    [Fact] // Edge case 9
    public void Two_teammates_targeting_the_same_cell_the_second_gets_cell_occupied()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "A");
        SetRack(g, P(2), "T");
        g.PlaceTile(P(1), Player(g, P(1)).Rack.Tiles[0].Id, new Cell(0, 0), T0);
        Assert.Equal(RejectReason.CellOccupied, g.PlaceTile(P(2), Player(g, P(2)).Rack.Tiles[0].Id, new Cell(0, 0), T0).Reason);
    }

    [Fact] // Edge case 10
    public void Returning_a_teammates_tile_puts_it_on_the_returners_rack()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "A");
        SetRack(g, P(2), "");
        var a = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0);
        Assert.True(g.ReturnTile(P(2), a.Id, T0).IsSuccess);
        Assert.True(Player(g, P(2)).Rack.Contains(a.Id));
    }

    [Fact]
    public void Draw_needs_every_rack_on_the_team_empty_and_deals_every_player()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "CA");
        SetRack(g, P(2), "T");
        PlaceWord(g, P(1), "CA", 0, 0);
        Assert.Equal(RejectReason.RackNotEmpty, g.Draw(P(1), T0).Reason); // P2 still holds T
        PlaceWord(g, P(2), "CAT", 0, 0);
        int pool = g.State.Pool.Count;
        Assert.True(g.Draw(P(1), T0).IsSuccess);
        Assert.Equal(pool - 4, g.State.Pool.Count);
        Assert.All(g.State.Players, p => Assert.True(p.Rack.Count >= 1));
    }

    [Fact]
    public void Swap_is_from_your_own_rack_only()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "A");
        var a = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0);
        Assert.Equal(RejectReason.TileNotInRack, g.Swap(P(2), a.Id, T0).Reason);
        Assert.True(g.Swap(P(2), Player(g, P(2)).Rack.Tiles[0].Id, T0).IsSuccess);
    }

    [Fact]
    public void Done_needs_the_whole_team_empty_and_wins_for_the_team()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "CA");
        SetRack(g, P(2), "TS");
        SetPoolSize(g, 3);
        PlaceWord(g, P(1), "CA", 0, 0);
        Assert.Equal(RejectReason.RackNotEmpty, g.Done(P(1), T0).Reason);
        PlaceWord(g, P(2), "CATS", 0, 0);
        Assert.True(g.Done(P(1), T0).IsSuccess);
        Assert.Equal(new OwnerId(1), g.Results!.Winner);
        Assert.Equal(P(1), g.Results.WinningPlayer);
    }

    [Fact]
    public void Strict_invalid_done_puts_the_whole_team_out()
    {
        var g = TwoVsTwo(new GameSettings { DonePenalty = DonePenaltyKind.Strict });
        SetRack(g, P(1), "TAC");
        SetRack(g, P(2), "");
        SetPoolSize(g, 3);
        PlaceWord(g, P(1), "TAC", 0, 0);
        var r = g.Done(P(2), T0);
        Assert.Equal(DonePenaltyApplied.Eliminated, r.Penalty);
        Assert.Equal(PlayerStatus.Eliminated, Player(g, P(1)).Status);
        Assert.Equal(PlayerStatus.Eliminated, Player(g, P(2)).Status);
        Assert.True(GridOf(g, P(1)).IsEmpty);
        Assert.Equal(PlayerStatus.Active, Player(g, P(3)).Status);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
    }

    [Fact]
    public void Party_freeze_only_freezes_the_player_who_pressed()
    {
        var g = TwoVsTwo();
        SetRack(g, P(1), "TAC");
        SetRack(g, P(2), "");
        SetPoolSize(g, 3);
        PlaceWord(g, P(1), "TAC", 0, 0);
        Assert.Equal(DonePenaltyApplied.Frozen, g.Done(P(2), T0).Penalty);
        Assert.NotNull(Player(g, P(2)).FrozenUntil);
        Assert.Null(Player(g, P(1)).FrozenUntil);
    }
}

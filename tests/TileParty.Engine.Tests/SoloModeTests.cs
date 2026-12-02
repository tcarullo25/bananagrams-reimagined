using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class SoloModeTests
{
    private static Game Solo(GameSettings? s = null) => NewGame(players: 1, s, mode: new SoloMode());

    [Fact]
    public void Solo_deals_21_and_keeps_the_rest_as_pool()
    {
        var g = Solo();
        Assert.Equal(21, Player(g, P(1)).Rack.Count);
        Assert.Equal(123, g.State.Pool.Count);
    }

    [Fact]
    public void Draw_is_not_available_in_solo()
    {
        var g = Solo();
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.Equal(RejectReason.NotSupportedInMode, g.Draw(P(1), T0).Reason);
    }

    [Fact]
    public void Done_works_with_a_full_pool_once_the_rack_is_empty()
    {
        var g = Solo();
        SetRack(g, P(1), "CATS");
        PlaceWord(g, P(1), "CATS", 0, 0);
        var r = g.Done(P(1), T0.AddSeconds(95));
        Assert.True(r.IsSuccess);
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(TimeSpan.FromSeconds(95), g.Results!.Elapsed);
        Assert.Equal(["CATS"], g.Results.WinningWords.Select(w => w.Text));
    }

    [Fact]
    public void Invalid_done_is_rejected_without_penalty()
    {
        var g = Solo();
        SetRack(g, P(1), "TAC");
        PlaceWord(g, P(1), "TAC", 0, 0);
        var r = g.Done(P(1), T0);
        Assert.Equal(RejectReason.InvalidGrid, r.Reason);
        Assert.Equal(["TAC"], r.Validation!.InvalidWordTexts);
        Assert.Null(Player(g, P(1)).FrozenUntil);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
    }

    [Fact]
    public void Done_with_tiles_on_rack_is_rejected() =>
        Assert.Equal(RejectReason.RackNotEmpty, Solo().Done(P(1), T0).Reason);

    [Fact]
    public void Swap_works_against_the_remaining_tiles()
    {
        var g = Solo();
        Assert.True(g.Swap(P(1), Player(g, P(1)).Rack.Tiles[0].Id, T0).IsSuccess);
        Assert.Equal(23, Player(g, P(1)).Rack.Count);
    }
}

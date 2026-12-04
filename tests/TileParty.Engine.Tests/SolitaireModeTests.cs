using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class SolitaireModeTests
{
    private static (Game, SolitaireMode) Solitaire()
    {
        var mode = new SolitaireMode();
        return (NewGame(players: 1, new GameSettings { StartingHandSize = 21 }, mode: mode), mode);
    }

    [Fact]
    public void Deals_21_and_draws_one_tile_at_a_time()
    {
        var (g, _) = Solitaire();
        Assert.Equal(123, g.State.Pool.Count);
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.True(g.Draw(P(1), T0).IsSuccess);
        Assert.Equal(1, Player(g, P(1)).Rack.Count);
    }

    [Fact]
    public void Done_needs_an_empty_pool_then_finishes()
    {
        var (g, _) = Solitaire();
        SetRack(g, P(1), "CATS");
        PlaceWord(g, P(1), "CATS", 0, 0);
        Assert.Equal(RejectReason.DoneNotAvailable, g.Done(P(1), T0).Reason);
        SetPoolSize(g, 0);
        Assert.True(g.Done(P(1), T0.AddMinutes(6)).IsSuccess);
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(P(1), g.Results!.WinningPlayer);
    }

    [Fact]
    public void Invalid_done_is_rejected_counted_once_and_not_frozen()
    {
        var (g, mode) = Solitaire();
        SetRack(g, P(1), "TAC");
        PlaceWord(g, P(1), "TAC", 0, 0);
        SetPoolSize(g, 0);
        Assert.Equal(RejectReason.InvalidGrid, g.Done(P(1), T0).Reason);
        Assert.Equal(RejectReason.GridUnchanged, g.Done(P(1), T0).Reason);
        Assert.Equal(1, mode.BadDones);
        Assert.Null(Player(g, P(1)).FrozenUntil);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
    }

    [Fact]
    public void Swaps_are_counted()
    {
        var (g, mode) = Solitaire();
        var tile = Player(g, P(1)).Rack.Tiles[0].Id;
        Assert.True(g.Swap(P(1), tile, T0).IsSuccess);
        Assert.Equal(1, mode.Swaps);
        Assert.Equal(23, Player(g, P(1)).Rack.Count);
    }

    [Theory]
    [InlineData(180, 2000)]
    [InlineData(360, 1500)]
    [InlineData(720, 1000)]
    [InlineData(0, 3000)]
    public void Speed_points_halve_every_six_minutes_ish(int seconds, int expected) =>
        Assert.Equal(expected, SolitaireScore.Compute(TimeSpan.FromSeconds(seconds), [], 0, 0).Speed);

    [Fact]
    public void Average_word_length_multiplies_speed()
    {
        // Avg (3 + 7) / 2 = 5 letters → ×1.5 on 1500 speed = +750; then −200 for swaps, −50 for a bad DONE.
        var s = SolitaireScore.Compute(TimeSpan.FromSeconds(360), ["CAT", "QUIZZED"], swaps: 2, badDones: 1);
        Assert.Equal(new SolitaireScore(1500 + 750 - 200 - 50, 1500, 5, 1.5, 750, 200, 50), s);
    }

    [Fact]
    public void Longer_words_beat_shorter_ones_at_the_same_speed()
    {
        var shortWords = SolitaireScore.Compute(TimeSpan.FromMinutes(10), ["CAT", "DOG", "EAT", "TEN"], 0, 0);
        var longWords = SolitaireScore.Compute(TimeSpan.FromMinutes(10), ["QUIZZED", "TILES"], 0, 0);
        Assert.Equal(1.0, shortWords.WordMultiplier);
        Assert.True(longWords.Total > shortWords.Total);
    }

    [Fact]
    public void A_much_faster_game_with_short_words_can_still_win()
    {
        var fastShort = SolitaireScore.Compute(TimeSpan.FromMinutes(5), ["CAT", "DOG"], 0, 0);
        var slowLong = SolitaireScore.Compute(TimeSpan.FromMinutes(20), ["QUIZZED", "TILES"], 0, 0);
        Assert.True(fastShort.Total > slowLong.Total);
    }

    [Fact]
    public void Score_never_goes_negative() =>
        Assert.Equal(0, SolitaireScore.Compute(TimeSpan.FromHours(10), [], swaps: 30, badDones: 0).Total);
}

using TileParty.Engine;
using TileParty.Engine.Bots;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class MinWordLengthTests(EnableFixture enable) : IClassFixture<EnableFixture>
{
    [Fact]
    public void Short_words_are_invalid_under_a_three_letter_minimum()
    {
        var rules = WordList.WithMinLength(Words, 3);
        Assert.False(GridValidator.Validate(GridFrom("AT"), rules).IsValid);
        Assert.Equal(["AT"], GridValidator.Validate(GridFrom("AT"), rules).InvalidWordTexts);
        Assert.True(GridValidator.Validate(GridFrom("CAT"), rules).IsValid);
        // A crossing that makes a 2-letter word is caught too.
        Assert.False(GridValidator.Validate(GridFrom("CAT", "..O"), rules).IsValid); // TO down
    }

    [Fact]
    public void Two_is_the_engine_default_and_out_of_range_is_refused()
    {
        Assert.Equal(2, new GameSettings().MinWordLength);
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { MinWordLength = 1 }.Validate(2));
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { MinWordLength = 4 }.Validate(2));
    }

    [Fact]
    public void Game_applies_the_minimum_to_draw_and_done()
    {
        var g = NewGame(settings: new GameSettings { MinWordLength = 3 });
        SetRack(g, P(1), "AT");
        PlaceWord(g, P(1), "AT", 0, 0);
        var r = g.Draw(P(1), T0);
        Assert.Equal(RejectReason.InvalidGrid, r.Reason);
        Assert.Equal(["AT"], r.Validation!.InvalidWordTexts);
    }

    [Theory]
    [InlineData(BotDifficulty.Easy, 3, 2024UL)]
    [InlineData(BotDifficulty.Hard, 3, 2024UL)]
    // Seed 11 once left a Hard CPU stuck forever on a lone Z with an empty pool (no swapping possible).
    [InlineData(BotDifficulty.Hard, 3, 11UL)]
    public void Cpu_respects_the_minimum_and_still_wins_a_full_game(BotDifficulty difficulty, int minLen, ulong seed)
    {
        var g = Game.Start(new ClassicMode(), [P(1), P(2)], new GameSettings { MinWordLength = minLen }, enable.Words, seed, T0);
        var brain = new BotBrain(enable.Lexicon, enable.Words, BotProfile.For(difficulty), new SeededRandom(seed == 2024 ? 7 : seed));
        int waits = 0;
        for (int step = 0; step < 3000 && g.State.Phase == GamePhase.Playing && waits < 40; step++)
        {
            var d = brain.Decide(BotView.From(g.State, g.Mode, P(2)));
            if (d is BotWait) { waits++; continue; }
            Assert.True(BotRunner.Apply(g, P(2), d, T0).IsSuccess, $"{d.GetType().Name} rejected");
        }
        var grid = g.State.GridOf(g.State.FindPlayer(P(2))!);
        Assert.All(GridValidator.ExtractWords(grid.Cells), w => Assert.True(w.Text.Length >= minLen, w.Text));
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(P(2), g.Results!.WinningPlayer);
    }
}

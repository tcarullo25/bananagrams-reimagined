using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class WordListTests
{
    [Fact]
    public void Words_are_normalized_to_uppercase_and_junk_is_skipped()
    {
        var list = WordList.FromWords(["cat", " Dog ", "a", "it's", "naïve", ""]);
        Assert.True(list.Contains("CAT"));
        Assert.True(list.Contains("DOG"));
        Assert.False(list.Contains("cat"));
        Assert.Equal(2, list.Count);
    }

    [Fact]
    public void Blocklist_removes_words()
    {
        var list = WordList.FromWords(["CAT", "DOG"], blocklist: ["dog"]);
        Assert.True(list.Contains("CAT"));
        Assert.False(list.Contains("DOG"));
    }

    [Fact]
    public void House_words_extend_the_list_without_mutating_it()
    {
        var baseList = WordList.FromWords(["CAT"]);
        var withHouse = baseList.WithHouseWords(["maya", "yeet"]);
        Assert.True(withHouse.Contains("MAYA"));
        Assert.True(withHouse.Contains("CAT"));
        Assert.False(baseList.Contains("MAYA"));
    }

    [Fact]
    public void More_than_50_house_words_is_an_error() =>
        Assert.Throws<ArgumentException>(() =>
            WordList.FromWords(["CAT"]).WithHouseWords(Enumerable.Range(0, 51).Select(i => "W" + (char)('A' + i % 26) + (char)('A' + i / 26))));
}

public class GridValidatorTests
{
    [Fact]
    public void Empty_grid_is_invalid() => Assert.False(GridValidator.Validate(new Grid(), Words).IsValid);

    [Fact]
    public void Single_tile_is_invalid()
    {
        var r = GridValidator.Validate(GridFrom("A"), Words);
        Assert.False(r.IsValid);
        Assert.Empty(r.Words);
    }

    [Fact] // Edge case 5
    public void Grid_with_one_two_letter_word_is_valid() => Assert.True(GridValidator.Validate(GridFrom("AT"), Words).IsValid);

    [Fact] // Edge case 6
    public void Words_that_only_read_correctly_in_reverse_are_invalid()
    {
        var r = GridValidator.Validate(GridFrom("TAC"), Words);
        Assert.False(r.IsValid);
        Assert.Equal(["TAC"], r.InvalidWordTexts);
    }

    [Fact] // Edge case 7
    public void Q_without_U_is_valid_when_in_the_dictionary()
    {
        Assert.True(GridValidator.Validate(GridFrom("QI"), Words).IsValid);
        Assert.True(GridValidator.Validate(GridFrom("QAT"), Words).IsValid);
    }

    [Fact] // Edge case 4 (engine half)
    public void Disconnected_grid_is_invalid_even_if_every_word_is_valid()
    {
        var r = GridValidator.Validate(GridFrom("CAT.DOG"), Words);
        Assert.False(r.IsValid);
        Assert.False(r.IsConnected);
        Assert.Empty(r.InvalidWords);
    }

    [Fact]
    public void Valid_crossword()
    {
        var r = GridValidator.Validate(GridFrom(
            "CAT",
            "..O",
            "..E"), Words);
        Assert.True(r.IsValid);
        Assert.Equal(["CAT", "TOE"], r.Words.Select(w => w.Text));
    }

    [Fact]
    public void Vertical_words_read_top_to_bottom()
    {
        Assert.True(GridValidator.Validate(GridFrom("D", "O", "G"), Words).IsValid);
        Assert.False(GridValidator.Validate(GridFrom("G", "O", "D"), Words).IsValid);
    }

    [Fact]
    public void Runs_are_maximal_so_an_adjacent_letter_extends_the_word()
    {
        // CAT followed directly by D reads CATD, not CAT + a stray D.
        var r = GridValidator.Validate(GridFrom("CATD"), Words);
        Assert.Equal(["CATD"], r.InvalidWordTexts);
    }

    [Fact]
    public void Parallel_placement_creates_two_letter_words_that_are_checked()
    {
        // Row 0: CAT, row 1: ON under A,T → vertical AO (invalid) and TN (invalid).
        var r = GridValidator.Validate(GridFrom(
            "CAT",
            ".ON"), Words);
        Assert.False(r.IsValid);
        Assert.Contains("AO", r.InvalidWordTexts);
        Assert.Contains("TN", r.InvalidWordTexts);
    }

    [Fact]
    public void Invalid_word_reports_its_cells_and_direction()
    {
        var r = GridValidator.Validate(GridFrom("ZOOT"), WordList.FromWords(["ZOO"]));
        var bad = Assert.Single(r.InvalidWords);
        Assert.Equal("ZOOT", bad.Text);
        Assert.Equal(WordDirection.Across, bad.Direction);
        Assert.Equal(4, bad.Cells.Count);
        Assert.Equal(new Cell(0, 0), bad.Start);
    }
}

public class GameSettingsTests
{
    [Theory]
    [InlineData(1, 21)] [InlineData(4, 21)] [InlineData(5, 15)] [InlineData(6, 15)] [InlineData(7, 11)] [InlineData(8, 11)]
    public void Default_hand_size_follows_player_count(int players, int expected) =>
        Assert.Equal(expected, GameSettings.DefaultHandSize(players));

    [Fact]
    public void Hand_size_out_of_range_is_rejected() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { StartingHandSize = 31 }.Validate(2));

    [Fact]
    public void Freeze_out_of_range_is_rejected() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { FreezeDuration = TimeSpan.FromSeconds(60) }.Validate(2));

    [Fact]
    public void Dealing_more_tiles_than_the_set_holds_is_rejected()
    {
        Assert.Throws<ArgumentException>(() => new GameSettings { StartingHandSize = 30 }.Validate(8));
        new GameSettings { StartingHandSize = 30, TileSet = TileSetDefinition.Double }.Validate(8); // 240 ≤ 288
    }
}

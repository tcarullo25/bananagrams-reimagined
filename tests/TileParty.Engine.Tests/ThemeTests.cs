using System.Text.Json;
using TileParty.Engine;
using TileParty.Engine.Bots;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

/// <summary>The shipped themes (data/themes.json), built against the real dictionary.</summary>
public sealed class ThemesFixture
{
    public ThemesFixture()
    {
        var words = File.ReadLines(Path.Combine(AppContext.BaseDirectory, "data", "enable1.txt"));
        Words = WordList.FromWords(words);
        Lexicon = new BotLexicon(Words.AllWords);
        using var json = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "data", "themes.json")));
        Listed = json.RootElement.EnumerateArray().ToDictionary(
            t => t.GetProperty("id").GetString()!,
            t => t.GetProperty("words").EnumerateArray().Select(w => w.GetString()!).ToList());
        Themes = json.RootElement.EnumerateArray().Select(t => Theme.Create(t.GetProperty("id").GetString()!,
            t.GetProperty("name").GetString()!, t.GetProperty("blurb").GetString()!, Listed[t.GetProperty("id").GetString()!], Words)).ToList();
    }

    public WordList Words { get; }
    public BotLexicon Lexicon { get; }
    public IReadOnlyDictionary<string, List<string>> Listed { get; }
    public IReadOnlyList<Theme> Themes { get; }
    public Theme Get(string id) => Themes.Single(t => t.Id == id);
}

public class ThemeTests(ThemesFixture themes) : IClassFixture<ThemesFixture>
{
    private static readonly Theme Pets = Theme.Create("pets", "Pets", "", ["cat", "dog", "ox", "zzz"], Words);

    private static Game Themed(int needed, ThemeGate gate = ThemeGate.Done) =>
        NewGame(settings: new GameSettings { Theme = new ThemeRule(Pets, needed, gate) });

    [Fact]
    public void Create_keeps_dictionary_words_of_three_plus_letters_and_adds_plurals()
    {
        Assert.Equal(["CAT", "CATS", "DOG", "DOGS"], Pets.Words); // OX too short, ZZZ not a word
        Assert.True(Pets.Contains("DOGS"));
        Assert.False(Pets.Contains("OX"));
    }

    [Fact]
    public void Words_on_a_grid_count_once_each()
    {
        // CAT across twice and DOGS down: 2 distinct theme words. TEN isn't on theme.
        var grid = GridFrom("CAT.CAT", ".......", "TEN...D", "......O", "......G", "......S");
        Assert.Equal(["CAT", "DOGS"], Pets.WordsOn(grid.Cells));
    }

    [Fact]
    public void Done_is_rejected_without_penalty_until_the_grid_has_enough_theme_words()
    {
        var g = Themed(2);
        SetRack(g, P(1), "CATEN");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "CAT", 0, 0);
        PlaceWord(g, P(1), "TEN", 2, 0, WordDirection.Down);
        var r = g.Done(P(1), T0);
        Assert.Equal(RejectReason.ThemeWordsShort, r.Reason);
        Assert.Null(Player(g, P(1)).FrozenUntil);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
    }

    [Fact]
    public void A_valid_themed_grid_finishes_and_the_results_show_its_theme_words()
    {
        var g = Themed(2);
        SetRack(g, P(1), "CATSDOG");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "CATS", 0, 0);
        PlaceWord(g, P(1), "DOGS", 3, -3, WordDirection.Down); // shares the S
        var r = g.Done(P(1), T0);
        Assert.True(r.IsSuccess, r.Reason.ToString());
        Assert.Equal(P(1), g.Results!.WinningPlayer);
        Assert.Equal(["CATS", "DOGS"], g.Results.ThemeWords![Player(g, P(1)).Owner]);
        Assert.Empty(g.Results.ThemeWords[Player(g, P(2)).Owner]);
    }

    [Fact]
    public void No_theme_means_no_theme_results()
    {
        var g = NewGame();
        SetRack(g, P(1), "CAT");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.True(g.Done(P(1), T0).IsSuccess);
        Assert.Null(g.Results!.ThemeWords);
    }

    [Fact]
    public void Rack_not_empty_is_still_reported_before_the_theme()
    {
        var g = Themed(1);
        SetRack(g, P(1), "CATS");
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.Equal(RejectReason.RackNotEmpty, g.Done(P(1), T0).Reason);
    }

    [Fact]
    public void Draw_needs_the_theme_only_with_the_draw_gate()
    {
        foreach (var (gate, expected) in new[] { (ThemeGate.Done, RejectReason.None), (ThemeGate.DrawAndDone, RejectReason.ThemeWordsShort) })
        {
            var g = Themed(1, gate);
            SetRack(g, P(1), "TEN");
            PlaceWord(g, P(1), "TEN", 0, 0);
            Assert.Equal(expected, g.Draw(P(1), T0).Reason);
        }
        var ok = Themed(1, ThemeGate.DrawAndDone);
        SetRack(ok, P(1), "DOG");
        PlaceWord(ok, P(1), "DOG", 0, 0);
        Assert.True(ok.Draw(P(1), T0).IsSuccess);
    }

    [Fact]
    public void Words_needed_out_of_range_is_refused()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { Theme = new ThemeRule(Pets, 0) }.Validate(2));
        Assert.Throws<ArgumentOutOfRangeException>(() => new GameSettings { Theme = new ThemeRule(Pets, 6) }.Validate(2));
    }

    // ---- The shipped themes ---------------------------------------------------------------------

    [Fact]
    public void Every_listed_theme_word_is_a_real_word_of_three_plus_letters()
    {
        Assert.NotEmpty(themes.Themes);
        foreach (var (id, listed) in themes.Listed)
        {
            var bad = listed.Where(w => w.Length < Theme.MinWordLength || !themes.Words.Contains(w)).ToList();
            Assert.True(bad.Count == 0, $"{id}: {string.Join(", ", bad)}");
            Assert.True(themes.Get(id).Count >= 150, $"{id} has only {themes.Get(id).Count} words");
        }
    }

    [Theory]
    [InlineData("holidays", BotDifficulty.Hard, 3, ThemeGate.Done, 2024UL)]
    [InlineData("food", BotDifficulty.Easy, 3, ThemeGate.Done, 7UL)]
    [InlineData("spooky", BotDifficulty.Medium, 2, ThemeGate.DrawAndDone, 11UL)]
    [InlineData("music", BotDifficulty.Hard, 5, ThemeGate.Done, 3UL)]
    public void Cpu_wins_a_full_theme_race(string themeId, BotDifficulty difficulty, int needed, ThemeGate gate, ulong seed)
    {
        var rule = new ThemeRule(themes.Get(themeId), needed, gate);
        var g = Game.Start(new ClassicMode(), [P(1), P(2)], new GameSettings { MinWordLength = 3, Theme = rule }, themes.Words, seed, T0);
        var brain = new BotBrain(themes.Lexicon, themes.Words, BotProfile.For(difficulty), new SeededRandom(seed));
        int waits = 0;
        for (int step = 0; step < 4000 && g.State.Phase == GamePhase.Playing && waits < 40; step++)
        {
            var d = brain.Decide(BotView.From(g.State, g.Mode, P(2)));
            if (d is BotWait) { waits++; continue; }
            var r = BotRunner.Apply(g, P(2), d, T0);
            Assert.True(r.IsSuccess, $"{d.GetType().Name} rejected: {r.Reason}");
        }
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(P(2), g.Results!.WinningPlayer);
        var owner = g.State.FindPlayer(P(2))!.Owner;
        Assert.True(g.Results.ThemeWords![owner].Count >= needed, string.Join(",", g.Results.ThemeWords[owner]));
    }
}

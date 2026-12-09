using System.Text.Json;
using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class ThemeRaceTests(TestServerFactory factory) : IClassFixture<TestServerFactory>
{
    private static RoomSettingsDto Themed(string theme, int words = 1, string gate = "Done") =>
        new() { Theme = theme, ThemeWords = words, ThemeGate = gate, TestTiles = "PENGUIN" };

    /// <summary>Solo with the tiles PENGUIN: lay them across and press DONE.</summary>
    private static async Task<(Room Room, RecordingPublisher Pub)> PlayPenguin(RoomSettingsDto settings)
    {
        var (room, pub, _) = NewRoom(GameModeKind.Solo, settings);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        int x = 0;
        foreach (var ch in "PENGUIN")
        {
            var tile = rack.First(t => t.Letter == ch.ToString());
            rack = rack.Where(t => t != tile).ToList();
            int at = x++;
            await room.ActAsync("c1", $"p{at}", (g, p, now) => g.PlaceTile(p, new TileId(tile.Id), new Cell(at, 0), now));
        }
        await room.ActAsync("c1", "done", (g, p, now) => g.Done(p, now));
        return (room, pub);
    }

    [Fact]
    public void Theme_settings_are_validated()
    {
        var themes = SharedWordList.Themes;
        RoomRules.ValidateTheme(new RoomSettingsDto(), themes); // no theme: nothing to check
        RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "surprise" }, themes);
        RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "animals", ThemeWords = 5, ThemeGate = "DrawAndDone" }, themes);
        Assert.Throws<RoomException>(() => RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "pirates" }, themes));
        Assert.Throws<RoomException>(() => RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "animals", ThemeWords = 0 }, themes));
        Assert.Throws<RoomException>(() => RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "animals", ThemeWords = 6 }, themes));
        Assert.Throws<RoomException>(() => RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "animals", ThemeGate = "Always" }, themes));
        Assert.Throws<RoomException>(() => RoomRules.ValidateTheme(new RoomSettingsDto { Theme = "animals", Coop = true }, themes));
        // Solitaire keeps its fixed rules: no theme.
        Assert.Null(RoomRules.Normalize(GameModeKind.Solitaire, new RoomSettingsDto { Theme = "animals" }).Theme);
    }

    [Fact]
    public void Engine_settings_carry_the_round_theme()
    {
        var animals = SharedWordList.Themes.Find("animals")!;
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { Theme = "animals", ThemeWords = 4, ThemeGate = "DrawAndDone" },
            Options(), 2, GameModeKind.Classic, roundTheme: animals);
        Assert.Equal(new ThemeRule(animals, 4, ThemeGate.DrawAndDone), s.Theme);
        Assert.Null(RoomRules.BuildEngineSettings(new RoomSettingsDto(), Options(), 2, GameModeKind.Classic).Theme);
    }

    [Fact]
    public async Task An_on_theme_grid_wins_and_results_list_its_theme_words()
    {
        var (room, pub) = await PlayPenguin(Themed("animals"));
        await using var _ = room;
        var theme = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.Theme!;
        Assert.Equal(("animals", "Animals", 1, "Done"), (theme.Id, theme.Name, theme.WordsNeeded, theme.Gate));
        Assert.Contains("PENGUIN", theme.Words);
        Assert.Contains("PENGUINS", theme.Words); // plurals count too

        var results = pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
        Assert.Equal("Maya", results.WinnerName);
        Assert.Equal(["PENGUIN"], Assert.Single(results.ThemeWords!).Words);
        Assert.Equal(1, pub.Last<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged).Single().ThemeWords);
    }

    [Fact]
    public async Task An_off_theme_grid_is_told_why_and_keeps_playing()
    {
        var (room, pub) = await PlayPenguin(Themed("food"));
        await using var _ = room;
        Assert.Equal("ThemeWordsShort", pub.Last<ActionRejectedDto>("c1", ClientEvents.ActionRejected).ReasonCode);
        Assert.Empty(pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded));
        Assert.Equal(0, pub.Last<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged).Single().ThemeWords);
    }

    [Fact]
    public async Task Surprise_picks_a_new_theme_each_round()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Solo, new RoomSettingsDto { Theme = "surprise", TestTiles = "PENGUIN" });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        var picked = new List<string>();
        for (int round = 0; round < 4; round++)
        {
            await room.StartRoundAsync("c1");
            picked.Add(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.Theme!.Id);
            await room.LeaveAsync("c1");
            await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        }
        Assert.All(picked, id => Assert.NotNull(SharedWordList.Themes.Find(id)));
        for (int i = 1; i < picked.Count; i++) Assert.NotEqual(picked[i - 1], picked[i]);
    }

    [Fact]
    public async Task Api_lists_the_themes_with_examples()
    {
        var json = await factory.CreateClient().GetStringAsync("/api/themes");
        var themes = JsonSerializer.Deserialize<List<ThemeSummaryDto>>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        Assert.Contains(themes, t => t.Id == "holidays" && t.Name == "Holidays" && t.Examples.Contains("SNOW"));
        Assert.All(themes, t => { Assert.InRange(t.WordCount, 150, 2000); Assert.NotEmpty(t.Examples); });
    }
}

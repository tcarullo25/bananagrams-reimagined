using System.Net;
using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class HouseWordsTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task A_house_word_counts_as_a_word_in_that_room(bool houseWord)
    {
        // MAYAPIX isn't in the dictionary; only as a house word does laying it out win.
        var (room, pub, _) = NewRoom(GameModeKind.Solo, new RoomSettingsDto
        {
            TestTiles = "MAYAPIX",
            HouseWords = houseWord ? ["mayapix"] : [],
        });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!.ToList();
        int x = 0;
        foreach (var ch in "MAYAPIX")
        {
            var t = rack.First(r => r.Letter == ch.ToString());
            rack.Remove(t);
            await room.ActAsync("c1", $"p{x}", (g, p, now) => g.PlaceTile(p, new TileId(t.Id), new Cell(x, 0), now));
            x++;
        }
        await room.ActAsync("c1", "done", (g, p, now) => g.Done(p, now));
        if (houseWord) Assert.Equal("MAYAPIX", Assert.Single(pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).WinningWords).Text);
        else Assert.Equal(["MAYAPIX"], pub.Last<ActionRejectedDto>("c1", ClientEvents.ActionRejected).InvalidWords);
    }

    [Fact]
    public void House_words_are_checked()
    {
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { HouseWords = ["ok", "not ok"] }, Options(), 2, GameModeKind.Classic));
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { HouseWords = Enumerable.Range(0, 51).Select(i => "WORD" + (char)('A' + i % 26) + (char)('A' + i / 26)).ToList() }, Options(), 2, GameModeKind.Classic));
        RoomRules.BuildEngineSettings(new RoomSettingsDto { HouseWords = ["Maya", "yeet"] }, Options(), 2, GameModeKind.Classic);
    }
}

public class WordListEndpointTests(TestServerFactory factory) : IClassFixture<TestServerFactory>
{
    [Fact]
    public async Task Serves_the_word_list_compressed_and_cacheable()
    {
        var client = factory.CreateClient();
        var req = new HttpRequestMessage(HttpMethod.Get, "/api/words");
        req.Headers.AcceptEncoding.ParseAdd("gzip");
        var res = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("gzip", res.Content.Headers.ContentEncoding);
        Assert.Contains("max-age", res.Headers.CacheControl!.ToString());
        var body = await factory.CreateClient().GetStringAsync("/api/words");
        var words = body.Split('\n');
        Assert.InRange(words.Length, 172_000, 173_000);
        Assert.Contains("QUIZZED", words);
        Assert.Contains("QI", words); // from data/supplement.txt
        Assert.Contains("ZA", words);
    }
}

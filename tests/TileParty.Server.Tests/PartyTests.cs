using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class PartyTests
{
    // 14 A's, 7 each for two players and an empty pool: whoever lays a staircase of AA first wins.
    private static RoomSettingsDto AllAs(int pointsToWin = 10) =>
        new() { TestTiles = new string('A', 14), HandSize = 7, MinWordLength = 2, PointsToWin = pointsToWin };

    private static readonly (int X, int Y)[] Stairs = [(0, 0), (1, 0), (1, 1), (2, 1), (2, 2), (3, 2), (3, 3)];

    private static async Task<(Room Room, RecordingPublisher Pub)> PartyWithTv(RoomSettingsDto? settings = null)
    {
        var (room, pub, _) = NewRoom(GameModeKind.Party, settings ?? AllAs());
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        return (room, pub);
    }

    private static async Task WinRound(Room room, RecordingPublisher pub, string conn)
    {
        var rack = pub.Last<RoomSnapshotDto>(conn, ClientEvents.RoundStarted).Game!.YourRack!;
        for (int i = 0; i < 7; i++)
            await room.ActAsync(conn, $"p{i}", (g, p, now) => g.PlaceTile(p, new TileId(rack[i].Id), new Cell(Stairs[i].X, Stairs[i].Y), now));
        await room.ActAsync(conn, "done", (g, p, now) => g.Done(p, now));
    }

    [Fact]
    public async Task Tv_is_not_a_player_and_the_first_phone_is_vip()
    {
        var (room, pub) = await PartyWithTv();
        await using var _r = room;
        var tv = pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomRole.Host, tv.You.Role);
        Assert.Null(tv.You.PlayerId);
        Assert.Equal(2, tv.Players.Count);
        Assert.True(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).You.IsVip);
        await Assert.ThrowsAsync<RoomException>(() => room.StartRoundAsync("tv")); // the TV has no controls
    }

    [Fact]
    public async Task Tv_sees_every_grid_and_no_racks_players_see_only_their_own()
    {
        var (room, pub) = await PartyWithTv();
        await using var _r = room;
        await room.StartRoundAsync("c1");
        var tv = pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoundStarted);
        Assert.Equal(2, tv.Grids!.Count);
        Assert.Null(tv.Game!.YourRack);
        Assert.Null(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Grids);

        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        pub.Clear();
        await room.ActAsync("c1", "a", (g, p, now) => g.PlaceTile(p, new TileId(rack[0].Id), new Cell(0, 0), now));
        var update = Assert.Single(pub.Of<OwnerGridDto>("room:BCDF:tv", ClientEvents.TvGrid));
        Assert.Single(update.Tiles);
        Assert.Empty(pub.Of<OwnerGridDto>("c2", ClientEvents.TvGrid)); // never to other players
    }

    [Fact]
    public async Task Tv_grid_updates_are_throttled_but_catch_up_on_the_tick()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Party, AllAs());
        await using var _r = room;
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        int maya = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).You.PlayerId!.Value;
        for (int i = 0; i < 3; i++) // three placements inside 100 ms
            await room.ActAsync("c1", $"p{i}", (g, p, now) => g.PlaceTile(p, new TileId(rack[i].Id), new Cell(i, 0), now));
        Assert.Single(pub.TvGridMessages("room:BCDF:tv"));
        time.Advance(TimeSpan.FromMilliseconds(150));
        await room.TickAsync();
        Assert.Equal(2, pub.TvGridMessages("room:BCDF:tv").Count);
        var patch = Assert.IsType<TvGridPatchedDto>(pub.TvGridMessages("room:BCDF:tv").Last()); // only the two new tiles
        Assert.Equal(2, patch.Tiles.Count);
        Assert.Equal(3, pub.TvGridHeard("tv", "room:BCDF:tv", maya).Count);
    }

    [Fact]
    public async Task Scores_carry_across_rounds_and_the_match_resets_after_a_winner()
    {
        var (room, pub) = await PartyWithTv(AllAs(pointsToWin: 6));
        await using var _r = room;
        await room.StartRoundAsync("c1");
        await WinRound(room, pub, "c1");
        var board = pub.Last<ScoreboardDto>("room:BCDF", ClientEvents.Scoreboard);
        Assert.Equal(3, board.Scores.Single(s => s.Name == "Maya").Points);
        Assert.Equal(0, board.Scores.Single(s => s.Name == "Leo").Points); // 7 tiles left: no point
        Assert.Null(board.MatchWinnerId);

        await room.StartRoundAsync("c1");
        await WinRound(room, pub, "c2");
        board = pub.Last<ScoreboardDto>("room:BCDF", ClientEvents.Scoreboard);
        Assert.Equal(3, board.Scores.Single(s => s.Name == "Leo").Points);

        await room.StartRoundAsync("c1");
        await WinRound(room, pub, "c1");
        board = pub.Last<ScoreboardDto>("room:BCDF", ClientEvents.Scoreboard);
        Assert.Equal(6, board.Scores.Single(s => s.Name == "Maya").Points);
        Assert.Equal("Maya", board.MatchWinnerName);
        Assert.Equal(6, pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoomSnapshot).Scoreboard!.Scores[0].Points);

        await room.StartRoundAsync("c1"); // new match
        Assert.All(pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoundStarted).Scoreboard!.Scores, s => Assert.Equal(0, s.Points));
    }

    [Fact]
    public async Task Players_close_to_finishing_get_a_point()
    {
        // 20 A's: 7 each + 6 pool; Leo places 2 (5 left) before Maya wins.
        var (room, pub, _) = NewRoom(GameModeKind.Party, new RoomSettingsDto { TestTiles = new string('A', 14), HandSize = 7, MinWordLength = 2 });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var leoRack = pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoundStarted).Game!.YourRack!;
        await room.ActAsync("c2", "l1", (g, p, now) => g.PlaceTile(p, new TileId(leoRack[0].Id), new Cell(0, 0), now));
        await room.ActAsync("c2", "l2", (g, p, now) => g.PlaceTile(p, new TileId(leoRack[1].Id), new Cell(1, 0), now));
        await WinRound(room, pub, "c1");
        var board = pub.Last<ScoreboardDto>("room:BCDF", ClientEvents.Scoreboard);
        Assert.Equal(1, board.Scores.Single(s => s.Name == "Leo").LastRound);
    }

    [Fact]
    public async Task Spectators_get_the_tv_view_and_cannot_act()
    {
        var (room, pub) = await PartyWithTv();
        await using var _r = room;
        await room.JoinAsync("s1", "Gran", RoomRole.Spectator, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("s1", ClientEvents.RoundStarted);
        Assert.Equal(2, snap.Grids!.Count);
        Assert.Equal(2, snap.Players.Count);
        await room.ActAsync("s1", "x", (g, p, now) => g.Draw(p, now));
        Assert.Equal("UnknownPlayer", pub.Last<ActionRejectedDto>("s1", ClientEvents.ActionRejected).ReasonCode);
    }

    [Fact]
    public void Points_to_win_must_be_5_to_30() =>
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { PointsToWin = 40 }, Options(), 2, GameModeKind.Party));
}

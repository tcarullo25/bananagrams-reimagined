using Microsoft.Extensions.Time.Testing;
using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Leaderboard;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class SolitaireTests
{
    private static (Room, RecordingPublisher, FakeTimeProvider, LeaderboardStore) NewSolitaire(
        RoomSettingsDto settings, LeaderboardStore? board = null, FakeTimeProvider? time = null)
    {
        var pub = new RecordingPublisher();
        time ??= new FakeTimeProvider(new DateTimeOffset(2026, 1, 1, 12, 0, 0, TimeSpan.Zero));
        board ??= new LeaderboardStore(time);
        var room = new Room("BCDF", GameModeKind.Solitaire, settings, pub, time, SharedWordList, Options(), () => 42UL, board);
        return (room, pub, time, board);
    }

    /// <summary>Plays QUIZZED across from a 7-tile test set, finishing after <paramref name="seconds"/>.</summary>
    private static async Task<RoundResultsDto> PlayQuizzed(Room room, RecordingPublisher pub, FakeTimeProvider time, string name, int seconds)
    {
        var conn = $"c-{name}";
        await room.JoinAsync(conn, name, RoomRole.Player, null);
        await room.StartRoundAsync(conn);
        var rack = pub.Last<RoomSnapshotDto>(conn, ClientEvents.RoundStarted).Game!.YourRack!.ToList();
        for (int i = 0; i < 7; i++)
        {
            var tile = rack.First(t => t.Letter == "QUIZZED"[i].ToString());
            rack.Remove(tile);
            await room.ActAsync(conn, $"p{i}", (g, p, now) => g.PlaceTile(p, new TileId(tile.Id), new Cell(i, 0), now));
        }
        time.Advance(TimeSpan.FromSeconds(seconds));
        await room.ActAsync(conn, "done", (g, p, now) => g.Done(p, now));
        return pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
    }

    [Fact]
    public async Task A_finished_game_is_scored_and_ranked()
    {
        var (room, pub, time, board) = NewSolitaire(new RoomSettingsDto { TestTiles = "QUIZZED" });
        var r = await PlayQuizzed(room, pub, time, "Maya", 360);
        var s = r.Solitaire!;
        Assert.Equal(1500, s.SpeedPoints);
        Assert.Equal(7, s.AverageWordLength);
        Assert.Equal(2.0, s.WordMultiplier); // 1 + 0.25 × (7 − 3)
        Assert.Equal(1500, s.WordBonus);
        Assert.Equal(3000, s.Score);
        Assert.Equal((1, 1), (s.WeekRank, s.AllTimeRank));
        var top = board.Top("week");
        Assert.Equal("Maya", Assert.Single(top.Rows).Name);
        Assert.Equal("QUIZZED", top.Rows[0].LongestWord);
    }

    [Fact]
    public async Task Faster_games_rank_higher()
    {
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 1, 1, 12, 0, 0, TimeSpan.Zero));
        var board = new LeaderboardStore(time);
        var (slow, pub1, _, _) = NewSolitaire(new RoomSettingsDto { TestTiles = "QUIZZED" }, board, time);
        await PlayQuizzed(slow, pub1, time, "Slow", 600);
        var (fast, pub2, _, _) = NewSolitaire(new RoomSettingsDto { TestTiles = "QUIZZED" }, board, time);
        var r = await PlayQuizzed(fast, pub2, time, "Fast", 60);
        Assert.Equal(1, r.Solitaire!.WeekRank);
        Assert.Equal(["Fast", "Slow"], board.Top("all").Rows.Select(x => x.Name));
    }

    [Fact]
    public async Task Rules_are_fixed_so_scores_compare()
    {
        var (room, pub, _, _) = NewSolitaire(new RoomSettingsDto { HandSize = 30, MinWordLength = 2, Assist = true, HouseWords = ["ZZZ"], FamilyFilter = true });
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(21, snap.Game!.YourRack!.Count);
        Assert.Equal(123, snap.Game.PoolCount);
        Assert.False(snap.Settings.Assist);
        Assert.Equal(3, snap.Settings.MinWordLength);
        Assert.Empty(snap.Settings.HouseWords);
        await Assert.ThrowsAsync<RoomException>(() => room.JoinAsync("c2", "Leo", RoomRole.Player, null));
    }

    [Fact]
    public void Old_games_drop_off_the_weekly_board_but_stay_all_time()
    {
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 1, 1, 12, 0, 0, TimeSpan.Zero));
        var board = new LeaderboardStore(time);
        board.Record(Entry("a", "Old", 2000, time.GetUtcNow()));
        time.Advance(TimeSpan.FromDays(8));
        board.Record(Entry("b", "New", 1000, time.GetUtcNow()));
        Assert.Equal(["New"], board.Top("week").Rows.Select(r => r.Name));
        Assert.Equal(["Old", "New"], board.Top("all").Rows.Select(r => r.Name));
    }

    [Fact]
    public void Scores_survive_a_restart_when_saved_to_a_file()
    {
        var path = Path.Combine(Path.GetTempPath(), $"tp-board-{Guid.NewGuid():N}.json");
        try
        {
            var time = new FakeTimeProvider(new DateTimeOffset(2026, 1, 1, 12, 0, 0, TimeSpan.Zero));
            new LeaderboardStore(time, path).Record(Entry("a", "Maya", 1234, time.GetUtcNow()));
            var reloaded = new LeaderboardStore(time, path).Top("all");
            Assert.Equal(1234, Assert.Single(reloaded.Rows).Score);
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public void A_corrupt_file_starts_an_empty_board()
    {
        var path = Path.Combine(Path.GetTempPath(), $"tp-board-{Guid.NewGuid():N}.json");
        File.WriteAllText(path, "{ not json");
        try { Assert.Empty(new LeaderboardStore(TimeProvider.System, path).Top("all").Rows); }
        finally { File.Delete(path); }
    }

    private static LeaderboardEntry Entry(string id, string name, int score, DateTimeOffset at) =>
        new(id, name, score, 300, 10, "WORD", 0, 0, at);
}

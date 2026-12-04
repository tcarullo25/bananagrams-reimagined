using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class CoopTests
{
    private static async Task<(Room Room, RecordingPublisher Pub, Microsoft.Extensions.Time.Testing.FakeTimeProvider Time)> ThreePlayers(RoomSettingsDto settings)
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic, settings);
        foreach (var (c, n) in new[] { ("c1", "Maya"), ("c2", "Leo"), ("c3", "Sam") })
            await room.JoinAsync(c, n, RoomRole.Player, null);
        return (room, pub, time);
    }

    [Theory]
    [InlineData("Chill", 3, 54, 7)]
    [InlineData("Normal", 3, 70, 5)]
    [InlineData("Spicy", 3, 86, 4)]
    [InlineData("Spicy", 8, 144, 4)] // capped at the real 144-tile set
    public void Presets_set_pool_size_and_timer(string difficulty, int players, int tiles, int minutes)
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true, CoopDifficulty = difficulty }, Options(), players, GameModeKind.Classic);
        Assert.Equal(tiles, s.TileSet.Total);
        Assert.Equal(TimeSpan.FromMinutes(minutes), s.TimeLimit);
        Assert.Equal(7, s.StartingHandSize);
    }

    [Fact]
    public void Coop_refuses_teams_cpus_solo_and_odd_timers()
    {
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true, TeamCount = 2 }, Options(), 4, GameModeKind.Classic));
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true, CpuOpponents = 1 }, Options(), 2, GameModeKind.Classic));
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true }, Options(), 1, GameModeKind.Solo));
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true, CoopMinutes = 11 }, Options(), 2, GameModeKind.Classic));
    }

    [Fact]
    public async Task Three_players_finish_together_with_three_stars()
    {
        var (room, pub, time) = await ThreePlayers(new RoomSettingsDto { Coop = true, CoopDifficulty = "Chill", TestTiles = new string('A', 21), MinWordLength = 2 });
        await using var _r = room;
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(7, snap.Game!.YourRack!.Count);
        Assert.Equal(snap.Game.StartedAtUtc + TimeSpan.FromMinutes(7), snap.Game.EndsAtUtc);

        // A staircase of AA words: everyone adds to the same grid.
        var cells = new List<(int, int)>();
        for (int i = 0; i < 21; i++) cells.Add(((i + 1) / 2, i / 2));
        int k = 0;
        foreach (var conn in new[] { "c1", "c2", "c3" })
            foreach (var t in pub.Last<RoomSnapshotDto>(conn, ClientEvents.RoundStarted).Game!.YourRack!)
            {
                var (x, y) = cells[k++];
                await room.ActAsync(conn, $"p{k}", (g, p, now) => g.PlaceTile(p, new TileId(t.Id), new Cell(x, y), now));
            }
        Assert.Equal(21, pub.Last<GridChangedDto>("c3", ClientEvents.GridChanged).Tiles.Count);
        time.Advance(TimeSpan.FromMinutes(2));
        await room.ActAsync("c2", "done", (g, p, now) => g.Done(p, now));

        var results = pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
        Assert.Equal("Everyone", results.WinnerName);
        Assert.Equal(new CoopResultDto(21, 21, true, 300, 3), results.Coop);
    }

    [Fact]
    public async Task The_timer_ends_the_round_and_scores_what_is_on_the_grid()
    {
        var (room, pub, time) = await ThreePlayers(new RoomSettingsDto { Coop = true, CoopDifficulty = "Normal", CoopMinutes = 2 });
        await using var _r = room;
        await room.StartRoundAsync("c1");
        time.Advance(TimeSpan.FromMinutes(2));
        await room.TickAsync();
        var results = pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
        Assert.False(results.Coop!.Completed);
        Assert.Equal(0, results.Coop.TilesScored);
        Assert.Equal(0, results.Coop.Stars);
        Assert.Null(results.WinnerPlayerId);
    }
}

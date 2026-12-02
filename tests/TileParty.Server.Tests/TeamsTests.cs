using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class TeamsTests
{
    private static async Task<(Room Room, RecordingPublisher Pub)> FourPlayers(GameModeKind mode = GameModeKind.Classic, RoomSettingsDto? settings = null)
    {
        var (room, pub, _) = NewRoom(mode, settings);
        foreach (var (c, n) in new[] { ("c1", "Maya"), ("c2", "Leo"), ("c3", "Sam"), ("c4", "Ada") })
            await room.JoinAsync(c, n, RoomRole.Player, null);
        await room.UpdateSettingsAsync("c1", (settings ?? new RoomSettingsDto()) with { TeamCount = 2 });
        return (room, pub);
    }

    private static int Id(RecordingPublisher pub, string name) =>
        pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Single(p => p.Name == name).Id;

    [Fact]
    public async Task Turning_teams_on_balances_players_and_the_vip_can_move_them()
    {
        var (room, pub) = await FourPlayers();
        await using var _r = room;
        var teams = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.GroupBy(p => p.Team).ToList();
        Assert.Equal(2, teams.Count);
        Assert.All(teams, t => Assert.Equal(2, t.Count()));

        await room.SetTeamAsync("c1", Id(pub, "Leo"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Maya"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Sam"), 2);
        await room.SetTeamAsync("c1", Id(pub, "Ada"), 2);
        Assert.Equal(1, pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot).Players.Single(p => p.Name == "Leo").Team);
        await Assert.ThrowsAsync<RoomException>(() => room.SetTeamAsync("c2", Id(pub, "Leo"), 2)); // not VIP
        await Assert.ThrowsAsync<RoomException>(() => room.SetTeamAsync("c1", Id(pub, "Leo"), 3));  // only 2 teams
    }

    [Fact]
    public async Task Late_joiners_go_to_the_smallest_team_and_teams_turn_off_cleanly()
    {
        var (room, pub) = await FourPlayers();
        await using var _r = room;
        await room.JoinAsync("c5", "Gus", RoomRole.Player, null);
        Assert.NotNull(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Single(p => p.Name == "Gus").Team);
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { TeamCount = 0 });
        Assert.All(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players, p => Assert.Null(p.Team));
    }

    [Fact]
    public async Task Teammates_see_each_others_moves_on_the_shared_grid()
    {
        var (room, pub) = await FourPlayers();
        await using var _r = room;
        await room.SetTeamAsync("c1", Id(pub, "Leo"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Maya"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Sam"), 2);
        await room.SetTeamAsync("c1", Id(pub, "Ada"), 2);
        await room.StartRoundAsync("c1");
        var tile = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack![0];
        pub.Clear();
        await room.ActAsync("c1", "a", (g, p, now) => g.PlaceTile(p, new TileId(tile.Id), new Cell(0, 0), now));
        Assert.Single(pub.Last<GridChangedDto>("c2", ClientEvents.GridChanged).Tiles); // teammate Leo
        Assert.Empty(pub.Of<GridChangedDto>("c3", ClientEvents.GridChanged));           // other team
        Assert.Empty(pub.Of<IReadOnlyList<TileDto>>("c2", ClientEvents.RackChanged));    // racks stay private
    }

    [Fact]
    public async Task Pings_go_to_teammates_only()
    {
        var (room, pub) = await FourPlayers();
        await using var _r = room;
        await room.SetTeamAsync("c1", Id(pub, "Leo"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Maya"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Sam"), 2);
        await room.SetTeamAsync("c1", Id(pub, "Ada"), 2);
        await room.StartRoundAsync("c1");
        await room.PingAsync("c1", "LookHere", new CellDto(2, 3));
        var ping = Assert.Single(pub.Of<TeamPingDto>("c2", ClientEvents.TeamPing));
        Assert.Equal(("Maya", "LookHere", new CellDto(2, 3)), (ping.FromName, ping.Kind, ping.Cell));
        Assert.Empty(pub.Of<TeamPingDto>("c1", ClientEvents.TeamPing));
        Assert.Empty(pub.Of<TeamPingDto>("c3", ClientEvents.TeamPing));
        await Assert.ThrowsAsync<RoomException>(() => room.PingAsync("c1", "SayAnything", null));
    }

    [Fact]
    public async Task Team_win_is_named_for_the_team_and_party_points_go_to_every_member()
    {
        var settings = new RoomSettingsDto { TestTiles = new string('A', 28), HandSize = 7, MinWordLength = 2 };
        var (room, pub) = await FourPlayers(GameModeKind.Party, settings);
        await using var _r = room;
        await room.SetTeamAsync("c1", Id(pub, "Leo"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Maya"), 1);
        await room.SetTeamAsync("c1", Id(pub, "Sam"), 2);
        await room.SetTeamAsync("c1", Id(pub, "Ada"), 2);
        await room.StartRoundAsync("c1");
        (int, int)[] stairs = [(-3, -3), (-2, -3), (-2, -2), (-1, -2), (-1, -1), (0, -1), (0, 0), (1, 0), (1, 1), (2, 1), (2, 2), (3, 2), (3, 3), (4, 3)];
        int k = 0;
        foreach (var conn in new[] { "c1", "c2" })
        {
            var rack = pub.Last<RoomSnapshotDto>(conn, ClientEvents.RoundStarted).Game!.YourRack!;
            foreach (var t in rack)
            {
                var (x, y) = stairs[k++];
                await room.ActAsync(conn, $"p{k}", (g, p, now) => g.PlaceTile(p, new TileId(t.Id), new Cell(x, y), now));
            }
        }
        await room.ActAsync("c2", "done", (g, p, now) => g.Done(p, now));
        var results = pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
        Assert.Equal(1, results.WinnerTeam);
        Assert.Equal("Team 1 (Maya & Leo)", results.WinnerName);
        Assert.Equal(14, results.WinningGrid.Count);
        var board = pub.Last<ScoreboardDto>("room:BCDF", ClientEvents.Scoreboard);
        Assert.Equal(3, board.Scores.Single(s => s.Name == "Maya").Points);
        Assert.Equal(3, board.Scores.Single(s => s.Name == "Leo").Points);
        Assert.Equal(0, board.Scores.Single(s => s.Name == "Sam").Points);
    }

    [Fact]
    public async Task Cpus_can_play_on_teams_and_a_cpu_team_wins_against_an_idle_human()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, new RoomSettingsDto());
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { TeamCount = 2, CpuOpponents = 3, CpuDifficulty = "Hard" });
        var players = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players;
        Assert.Equal(4, players.Count);
        Assert.All(players, p => Assert.NotNull(p.Team));
        Assert.Equal(2, players.Count(p => p.Team == 1));
        int mayaTeam = players.Single(p => p.Name == "Maya").Team!.Value;

        await room.StartRoundAsync("c1");
        RoundResultsDto? results = null;
        for (var deadline = DateTime.UtcNow.AddSeconds(90); results is null && DateTime.UtcNow < deadline;)
        {
            await Task.Delay(100);
            results = pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).FirstOrDefault();
        }
        Assert.NotNull(results);
        Assert.NotEqual(mayaTeam, results!.WinnerTeam); // Maya never moved, so her team can't draw or finish
        Assert.True(results.WinningGrid.Count > 40);
    }
}

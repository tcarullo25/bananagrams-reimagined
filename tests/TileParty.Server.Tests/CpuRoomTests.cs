using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class CpuRoomTests
{
    private static RoomSettingsDto Cpu(int n, string difficulty = "Hard") => new() { CpuOpponents = n, CpuDifficulty = difficulty };

    [Fact]
    public async Task Cpu_players_are_in_the_room_from_the_start_and_the_human_is_vip()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, Cpu(2));
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Equal(3, snap.Players.Count);
        Assert.Equal(2, snap.Players.Count(p => p.IsBot && p.Connected));
        Assert.True(snap.You.IsVip);
        Assert.Equal("Maya", snap.Players.Single(p => p.IsVip).Name);
    }

    [Fact]
    public async Task Cpus_never_take_a_name_someone_in_the_room_has()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        string[] cpuNames = ["Ada", "Bolt", "Pixel", "Gizmo", "Nova", "Echo", "Rivet", "Sprocket"];
        for (int i = 0; i < 5; i++) await room.JoinAsync($"c{i}", cpuNames[i], RoomRole.Player, null);
        await room.UpdateSettingsAsync("c0", new RoomSettingsDto { CpuOpponents = 3 });
        var names = pub.Last<RoomSnapshotDto>("c0", ClientEvents.RoomSnapshot).Players.Select(p => p.Name).ToList();
        Assert.Equal(8, names.Count);
        Assert.Equal(names.Count, names.Distinct().Count());
    }

    [Theory]
    [InlineData(GameModeKind.Classic, 4)]
    [InlineData(GameModeKind.Classic, -1)]
    [InlineData(GameModeKind.Solo, 1)]
    public void Bad_cpu_settings_are_refused(GameModeKind mode, int n) =>
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(Cpu(n), Options(), 2, mode));

    [Fact]
    public async Task A_lone_human_with_a_cpu_can_start()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, Cpu(1));
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(21, snap.Game!.YourRack!.Count);
        Assert.Equal(144 - 42, snap.Game.PoolCount);
    }

    [Fact]
    public async Task Room_counts_as_empty_when_only_cpus_are_left()
    {
        var (room, _, _) = NewRoom(GameModeKind.Classic, Cpu(2));
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        Assert.Null(room.EmptySince);
        await room.DisconnectAsync("c1");
        Assert.NotNull(room.EmptySince);
    }

    [Fact]
    public async Task Cpu_plays_a_whole_game_and_beats_an_idle_human()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, Cpu(1));
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        var deadline = DateTime.UtcNow.AddSeconds(90);
        RoundResultsDto? results = null;
        while (results is null && DateTime.UtcNow < deadline)
        {
            await Task.Delay(100);
            results = pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).FirstOrDefault();
        }

        Assert.NotNull(results);
        var cpu = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Single(p => p.IsBot);
        Assert.Equal(cpu.Id, results!.WinnerPlayerId);
        Assert.True(results.WinningGrid.Count > 50, $"CPU grid had {results.WinningGrid.Count} tiles");
        Assert.NotEmpty(pub.Of<PoolEventDto>("room:BCDF", ClientEvents.DrawHappened));
        Assert.NotEmpty(pub.Of<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged));
        // The idle human was dealt a tile on every CPU Draw.
        Assert.True(results.TilesRemaining.Single(t => t.Name == "Maya").Tiles > 21);
    }
}

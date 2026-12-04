using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class PoolSizeTests
{
    [Theory]
    [InlineData(2, 21, 0)]
    [InlineData(2, 15, 40)]
    [InlineData(4, 30, 24)]
    public void Pool_size_and_hand_size_set_the_exact_tile_count(int players, int hand, int pool)
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = hand, PoolSize = pool }, Options(), players, GameModeKind.Classic);
        Assert.Equal(hand * players + pool, s.TileSet.Total);
    }

    [Fact]
    public void A_game_never_uses_more_than_the_144_real_tiles()
    {
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 21, PoolSize = 103 }, Options(), 2, GameModeKind.Classic));
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { PoolSize = -1 }, Options(), 2, GameModeKind.Classic));
        var full = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 21, PoolSize = 102 }, Options(), 2, GameModeKind.Classic);
        Assert.Same(TileParty.Engine.TileSetDefinition.Standard, full.TileSet);
    }

    [Fact]
    public void At_round_start_a_pool_that_no_longer_fits_is_shrunk()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 21, PoolSize = 100 }, Options(), 4, GameModeKind.Classic, clampPool: true);
        Assert.Equal(144, s.TileSet.Total); // 84 dealt + 60 left
    }

    [Fact]
    public async Task Cpu_game_deals_the_chosen_hand_and_pool()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, new RoomSettingsDto { CpuOpponents = 2, HandSize = 12, PoolSize = 30 });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(12, snap.Game!.YourRack!.Count);
        Assert.Equal(30, snap.Game.PoolCount);
    }
}

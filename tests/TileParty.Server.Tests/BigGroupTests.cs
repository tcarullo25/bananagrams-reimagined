using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

/// <summary>Rooms of 9–30 players: more tile sets, hands and pools that fit, slower live updates.</summary>
public class BigGroupTests
{
    [Theory]
    [InlineData(8, 144, 18)]
    [InlineData(9, 288, 30)]
    [InlineData(16, 288, 18)]
    [InlineData(17, 432, 25)]
    [InlineData(30, 576, 19)]
    public void One_tile_set_per_eight_players(int players, int maxTiles, int maxHand)
    {
        Assert.Equal(maxTiles, RoomSize.MaxTiles(players));
        Assert.Equal(maxHand, RoomSize.MaxHand(players));
    }

    [Fact]
    public void A_big_group_by_default_gets_11_tiles_each_and_a_pool_for_about_7_draws()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto(), Options(), 30, GameModeKind.Party);
        Assert.Equal(11, s.HandSizeFor(30));
        Assert.Equal(30 * 11 + 30 * 7, s.TileSet.Total);
        Assert.True(s.TileSet.Counts['Q'] <= 2 * RoomSize.TileSets(30)); // the standard mix, per set
    }

    [Fact]
    public void Small_rooms_keep_the_standard_set()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto(), Options(), 8, GameModeKind.Classic);
        Assert.Same(TileSetDefinition.Standard, s.TileSet);
    }

    [Fact]
    public void A_big_group_can_still_pick_its_hand_and_pool_within_the_room_tiles()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 15, PoolSize = 100 }, Options(), 20, GameModeKind.Classic);
        Assert.Equal(20 * 15 + 100, s.TileSet.Total);
        var tooBig = Assert.Throws<RoomException>(() =>
            RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 20 }, Options(), 30, GameModeKind.Classic));
        Assert.Equal("With 30 players, hands are 7–19 tiles.", tooBig.Message);
        Assert.Throws<RoomException>(() =>
            RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 11, PoolSize = 247 }, Options(), 30, GameModeKind.Classic));
    }

    [Fact]
    public void At_round_start_a_hand_that_no_longer_fits_is_shrunk()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 30 }, Options(), 30, GameModeKind.Classic, clampPool: true);
        Assert.Equal(19, s.HandSizeFor(30));
    }

    [Fact]
    public void Coop_for_a_big_group_fits_everyone()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { Coop = true, CoopDifficulty = "Chill" }, Options(), 30, GameModeKind.Classic);
        Assert.Equal(30 + 8 * 30, s.TileSet.Total);
    }

    [Fact]
    public async Task Thirty_players_play_and_the_31st_watches()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        for (int i = 1; i <= 30; i++) await room.JoinAsync($"c{i}", $"P{i}", RoomRole.Player, null);
        var extra = await room.JoinAsync("c31", "Late", RoomRole.Player, null);
        Assert.Null(extra.PlayerId);

        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c30", ClientEvents.RoundStarted);
        Assert.Equal(11, snap.Game!.YourRack!.Count);
        Assert.Equal(30 * 7, snap.Game.PoolCount);
        Assert.Equal(30, snap.Players.Count);
    }

    [Fact]
    public async Task A_big_group_hears_tile_counts_at_most_every_two_seconds()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        for (int i = 1; i <= 10; i++) await room.JoinAsync($"c{i}", $"P{i}", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        pub.Clear();
        time.Advance(RoomSize.BigGroupPlayersInterval);

        await room.ActAsync("c1", "a1", (g, p, now) => g.PlaceTile(p, new TileId(rack[0].Id), new Cell(0, 0), now));
        await room.ActAsync("c1", "a2", (g, p, now) => g.PlaceTile(p, new TileId(rack[1].Id), new Cell(1, 0), now));
        Assert.Single(pub.Of<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged));

        time.Advance(RoomSize.BigGroupPlayersInterval);
        await room.TickAsync();
        var sent = pub.Of<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged);
        Assert.Equal(2, sent.Count);
        Assert.Equal(2, sent[^1].Single(p => p.Name == "P1").GridCount);
    }
}

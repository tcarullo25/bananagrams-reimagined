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
        var start = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        var rack = start.Game!.YourRack!;
        int p1 = start.Players.Single(p => p.Name == "P1").Id;
        pub.Clear();
        time.Advance(RoomSize.BigGroupPlayersInterval);

        await room.ActAsync("c1", "a1", (g, p, now) => g.PlaceTile(p, new TileId(rack[0].Id), new Cell(0, 0), now));
        await room.ActAsync("c1", "a2", (g, p, now) => g.PlaceTile(p, new TileId(rack[1].Id), new Cell(1, 0), now));
        Assert.Equal([p1, 10, 1], Assert.Single(pub.Of<int[]>("room:BCDF", ClientEvents.PlayerCounts)));

        time.Advance(RoomSize.BigGroupPlayersInterval);
        await room.TickAsync();
        var sent = pub.Of<int[]>("room:BCDF", ClientEvents.PlayerCounts);
        Assert.Equal(2, sent.Count);
        Assert.Equal([p1, 9, 2], sent[^1]); // only P1 changed, so only P1 goes out
        Assert.Empty(pub.Of<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged));
    }

    private static PlayerDto P(int id, int rack, int grid = 0, string status = "Active") =>
        new(id, $"P{id}", false, false, true, status, rack, grid);

    private static List<PlayerDto> Room(int players, Func<int, PlayerDto>? at = null) =>
        Enumerable.Range(1, players).Select(i => at?.Invoke(i) ?? P(i, 11)).ToList();

    [Fact]
    public void A_big_group_hears_only_the_counts_that_changed()
    {
        var sync = new PlayerListSync(TimeSpan.FromSeconds(2));
        var t = DateTimeOffset.UnixEpoch;
        Assert.NotNull(sync.Take(Room(12), t)!.Players); // first: the whole list

        var next = Room(12, i => i == 3 ? P(3, 10, 1) : P(i, 11));
        Assert.Null(sync.Take(next, t.AddSeconds(1))); // held back
        var update = sync.Take(next, t.AddSeconds(2))!;
        Assert.Null(update.Players);
        Assert.Equal([3, 10, 1], update.Counts!);
        Assert.Null(sync.Take(next, t.AddSeconds(5))); // nothing new
    }

    [Fact]
    public void A_big_group_gets_the_whole_list_when_more_than_counts_changed()
    {
        var sync = new PlayerListSync(TimeSpan.FromSeconds(2));
        var t = DateTimeOffset.UnixEpoch;
        sync.Take(Room(12), t);
        var update = sync.Take(Room(12, i => i == 5 ? P(5, 11, 0, "Eliminated") : P(i, 11)), t.AddSeconds(2))!;
        Assert.Equal(12, update.Players!.Count);
    }

    [Fact]
    public void The_tv_sync_sends_only_counts_and_skips_what_the_room_already_heard()
    {
        var tv = new PlayerListSync(TimeSpan.FromSeconds(2), countsOnly: true);
        var t = DateTimeOffset.UnixEpoch;
        Assert.Equal(12 * 3, tv.Take(Room(12), t)!.Counts!.Length); // first: everyone's counts
        var next = Room(12, i => i == 3 ? P(3, 10, 1, "Eliminated") : P(i, 11));
        Assert.Equal([3, 10, 1], tv.Take(next, t.AddSeconds(2))!.Counts!); // never the list
        var later = Room(12, i => i == 3 ? P(3, 9, 2) : P(i, 11));
        tv.Note(later); // the room group (which the TV is in) carried these
        Assert.Null(tv.Take(later, t.AddSeconds(4)));
    }

    [Fact]
    public void A_small_room_hears_the_whole_list_on_every_change()
    {
        var sync = new PlayerListSync(TimeSpan.FromSeconds(2));
        var t = DateTimeOffset.UnixEpoch;
        sync.Take(Room(8), t);
        var update = sync.Take(Room(8, i => i == 2 ? P(2, 10, 1) : P(i, 11)), t)!;
        Assert.Equal(8, update.Players!.Count);
        Assert.Null(update.Counts);
    }

    [Fact]
    public void Double_tiles_in_a_big_group_fall_back_to_a_set_per_eight_players()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { TileSet = "Double" }, Options(), 30, GameModeKind.Classic, clampPool: true);
        Assert.Equal(30 * 11 + 30 * 7, s.TileSet.Total);
        Assert.Same(TileSetDefinition.Double, RoomRules.BuildEngineSettings(new RoomSettingsDto { TileSet = "Double" }, Options(), 8, GameModeKind.Classic).TileSet);
    }

    [Fact]
    public async Task A_big_coop_table_sends_changes_not_the_whole_grid_and_teammates_hear_at_most_every_second()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic,
            new RoomSettingsDto { Coop = true, CoopDifficulty = "Chill", TestTiles = new string('A', 120), MinWordLength = 2 });
        await using var _r = room;
        for (int i = 1; i <= 10; i++) await room.JoinAsync($"c{i}", $"P{i}", RoomRole.Player, null);
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.StartRoundAsync("c1");
        var r1 = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        var r2 = pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoundStarted).Game!.YourRack!;
        Assert.Single(pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoundStarted).Grids!); // one table, one grid
        time.Advance(TimeSpan.FromSeconds(5));
        pub.Clear();

        await room.ActAsync("c1", "a", (g, p, now) => g.PlaceTile(p, new TileId(r1[0].Id), new Cell(0, 0), now));
        Assert.Single(pub.Of<GridChangedDto>("c1", ClientEvents.GridChanged).Concat<object>(pub.Of<GridPatchedDto>("c1", ClientEvents.GridPatched)));
        Assert.Single(pub.Of<object>("c2", ClientEvents.GridChanged).Concat(pub.Of<object>("c2", ClientEvents.GridPatched)));
        Assert.Single(pub.Of<OwnerGridDto>("room:BCDF:tv", ClientEvents.TvGrid)); // once, not once per player

        // c2 moves next: it hears at once; c1 heard a second ago less than a second ago, so it waits for the tick.
        await room.ActAsync("c2", "b", (g, p, now) => g.PlaceTile(p, new TileId(r2[0].Id), new Cell(1, 0), now));
        Assert.Equal(2, pub.Of<object>("c2", ClientEvents.GridPatched).Count + pub.Of<object>("c2", ClientEvents.GridChanged).Count);
        Assert.Single(pub.Of<object>("c1", ClientEvents.GridPatched).Concat(pub.Of<object>("c1", ClientEvents.GridChanged)));

        time.Advance(RoomSize.BigGroupGridInterval);
        await room.TickAsync();
        var patch = pub.Last<GridPatchedDto>("c1", ClientEvents.GridPatched);
        Assert.Equal([new PlacedTileDto(r2[0].Id, r2[0].Letter, 1, 0)], patch.Tiles); // just the new tile
        Assert.Empty(patch.Removed);
    }

    [Fact]
    public void A_grid_update_carries_only_what_changed()
    {
        var sent = new SentGrid();
        var t = DateTimeOffset.UnixEpoch;
        var grid = new Grid();
        var tiles = Enumerable.Range(1, 4).Select(i => new Tile(new TileId(i), 'A')).ToList();
        for (int i = 0; i < 3; i++) grid.Place(tiles[i], new Cell(i, 0));
        Assert.Equal(ClientEvents.GridChanged, sent.Take(1, grid, t, TimeSpan.Zero)!.Value.Method); // first: whole

        grid.Place(tiles[3], new Cell(3, 0));
        grid.TryRemove(tiles[0].Id, out _);
        var (method, dto) = sent.Take(1, grid, t, TimeSpan.Zero)!.Value;
        var patch = Assert.IsType<GridPatchedDto>(dto);
        Assert.Equal(ClientEvents.GridPatched, method);
        Assert.Equal([4], patch.Tiles.Select(x => x.Id));
        Assert.Equal([1], patch.Removed);
        Assert.Null(sent.Take(1, grid, t, TimeSpan.Zero)); // unchanged
        Assert.Equal(ClientEvents.GridChanged, sent.Take(2, grid, t, TimeSpan.Zero)!.Value.Method); // another grid: whole
    }

    [Fact]
    public void A_big_groups_pool_count_goes_out_once_a_second_but_zero_at_once()
    {
        var soon = TimeSpan.FromMilliseconds(300);
        Assert.True(RoomSize.PoolUpdateDue(false, 40, 39, soon));   // small room: every change
        Assert.False(RoomSize.PoolUpdateDue(true, 40, 39, soon));   // big group: wait
        Assert.True(RoomSize.PoolUpdateDue(true, 40, 39, TimeSpan.FromSeconds(1)));
        Assert.True(RoomSize.PoolUpdateDue(true, 3, 0, soon));      // empty pool: DONE! needs it
        Assert.True(RoomSize.PoolUpdateDue(true, 0, 2, soon));      // tiles back: SWAP needs it
        Assert.False(RoomSize.PoolUpdateDue(true, 5, 5, TimeSpan.FromSeconds(9)));
    }
}

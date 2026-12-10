using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

/// <summary>Regression tests for bugs found in the 2026-12-10 bug pass.</summary>
public class BugPassTests
{
    private const string Group = "room:BCDF";

    [Fact]
    public async Task Coop_refills_tell_everyone_the_new_pool_count()
    {
        // Co-op racks refill from the pool after each placement; no Draw/Swap event carries that, so
        // phones and the TV kept showing the starting pool (and SWAP stayed lit with the pool empty).
        var (room, pub, _) = NewRoom(GameModeKind.Classic,
            new RoomSettingsDto { Coop = true, CoopDifficulty = "Chill", TestTiles = new string('A', 30), MinWordLength = 2 });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(16, snap.Game!.PoolCount);
        pub.Clear();

        var tile = snap.Game.YourRack![0];
        await room.ActAsync("c1", "p1", (g, p, now) => g.PlaceTile(p, new TileId(tile.Id), new Cell(0, 0), now));

        Assert.Equal(15, pub.Last<int>(Group, ClientEvents.PoolChanged));
    }

    [Fact]
    public async Task Draw_and_swap_do_not_also_send_pool_changed()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var tile = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack![0];
        pub.Clear();

        await room.ActAsync("c1", "s1", (g, p, now) => g.Swap(p, new TileId(tile.Id), now));

        Assert.Single(pub.Of<PoolEventDto>(Group, ClientEvents.SwapHappened));
        Assert.Empty(pub.Of<int>(Group, ClientEvents.PoolChanged));
    }

    [Fact]
    public async Task A_vip_who_closes_the_tab_passes_vip_to_someone_connected()
    {
        // VIP was the first human player even while disconnected, so if they closed the tab in the lobby
        // nobody else could ever start a round or change settings.
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.JoinAsync("c3", "Sam", RoomRole.Player, null);

        await room.DisconnectAsync("c1");

        Assert.True(pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot).You.IsVip);
        await room.StartRoundAsync("c2");
        Assert.Equal(RoomPhase.Playing, pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoundStarted).Phase);
    }

    [Fact]
    public async Task Vip_comes_back_to_the_first_player_when_they_reconnect()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        var maya = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.DisconnectAsync("c1");
        await room.JoinAsync("c1b", "Maya", RoomRole.Player, maya.PlayerToken);

        Assert.True(pub.Last<RoomSnapshotDto>("c1b", ClientEvents.RoomSnapshot).You.IsVip);
        Assert.False(pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot).You.IsVip);
    }

    [Fact]
    public async Task Joining_twice_on_one_connection_keeps_one_member()
    {
        // A second JoinRoom on the same connection (no token) used to add a second member, a ghost
        // player that held a seat and could never act.
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        var first = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        var second = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);

        Assert.Equal(first.PlayerId, second.PlayerId);
        Assert.Single(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players);
    }
}

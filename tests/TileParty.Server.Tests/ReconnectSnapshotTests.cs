using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

/// <summary>Mid-round, only whoever reconnects gets a snapshot; the others hear PlayersChanged (decision 74 g).</summary>
public class ReconnectSnapshotTests
{
    private const string Group = "room:BCDF";
    private const string TvGroup = "room:BCDF:tv";

    [Fact]
    public async Task A_mid_round_reconnect_sends_a_snapshot_to_that_phone_only()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        var leo = await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.JoinAsync("c3", "Sam", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        await room.DisconnectAsync("c2");
        pub.Clear();

        await room.JoinAsync("c2b", "Leo", RoomRole.Player, leo.PlayerToken);

        Assert.Single(pub.Of<RoomSnapshotDto>("c2b", ClientEvents.RoomSnapshot));
        Assert.Empty(pub.Of<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot));
        Assert.Empty(pub.Of<RoomSnapshotDto>("c3", ClientEvents.RoomSnapshot));
        Assert.True(pub.Last<List<PlayerDto>>(Group, ClientEvents.PlayersChanged).Single(p => p.Name == "Leo").Connected);
    }

    [Fact]
    public async Task The_vip_dropping_mid_round_still_tells_everyone()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic);
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        pub.Clear();

        await room.DisconnectAsync("c1"); // Leo becomes VIP: he needs to know (he can remove players mid-round)

        Assert.True(pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot).You.IsVip);
    }

    [Fact]
    public async Task A_tv_reconnecting_does_not_leave_a_spectator_behind()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Party, new RoomSettingsDto { TestTiles = new string('A', 60), MinWordLength = 2 });
        await using var _r = room;
        var tv = await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("watch", "Kim", RoomRole.Spectator, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var start = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        int maya = start.You.PlayerId!.Value;
        var rack = start.Game!.YourRack!;

        await room.ActAsync("c1", "a", (g, p, now) => g.PlaceTile(p, new TileId(rack[0].Id), new Cell(0, 0), now));
        // Inside the TV throttle: this one is held back...
        await room.ActAsync("c1", "b", (g, p, now) => g.PlaceTile(p, new TileId(rack[1].Id), new Cell(1, 0), now));
        await room.DisconnectAsync("tv");
        // ...when the TV comes back and its snapshot resets the group's baseline.
        await room.JoinAsync("tv2", "TV", RoomRole.Host, tv.PlayerToken);
        Assert.DoesNotContain(pub.Of<RoomSnapshotDto>("watch", ClientEvents.RoomSnapshot), s => s.Phase == RoomPhase.Playing);

        time.Advance(TimeSpan.FromSeconds(1));
        await room.ActAsync("c1", "c", (g, p, now) => g.PlaceTile(p, new TileId(rack[2].Id), new Cell(2, 0), now));
        Assert.Equal(3, pub.TvGridHeard("watch", TvGroup, maya).Count);
        Assert.Equal(3, pub.TvGridHeard("tv2", TvGroup, maya).Count);
    }
}

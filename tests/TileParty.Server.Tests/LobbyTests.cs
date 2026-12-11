using Microsoft.Extensions.Time.Testing;
using TileParty.Server.Contracts;
using TileParty.Server.Hubs;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class LobbyTests
{
    private static async Task<(Room Room, RecordingPublisher Pub, FakeTimeProvider Time)> ClassicWith(params string[] names)
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic);
        for (int i = 0; i < names.Length; i++) await room.JoinAsync($"c{i + 1}", names[i], RoomRole.Player, null);
        return (room, pub, time);
    }

    [Fact]
    public async Task Vip_changes_settings_and_everyone_sees_them()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo");
        await using var _r = room;
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { HandSize = 15, MinWordLength = 2, DonePenalty = "Strict" });
        var snap = pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot);
        Assert.Equal(15, snap.Settings.HandSize);
        Assert.Equal("Strict", snap.Settings.DonePenalty);
        await room.StartRoundAsync("c1");
        Assert.Equal(15, pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoundStarted).Game!.YourRack!.Count);
    }

    [Fact]
    public async Task Only_the_vip_changes_settings_and_never_mid_round()
    {
        var (room, _, _) = await ClassicWith("Maya", "Leo");
        await using var _r = room;
        await Assert.ThrowsAsync<RoomException>(() => room.UpdateSettingsAsync("c2", new RoomSettingsDto()));
        await room.StartRoundAsync("c1");
        await Assert.ThrowsAsync<RoomException>(() => room.UpdateSettingsAsync("c1", new RoomSettingsDto()));
    }

    [Fact]
    public async Task Adding_and_removing_cpus_in_the_lobby()
    {
        var (room, pub, _) = await ClassicWith("Maya");
        await using var _r = room;
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { CpuOpponents = 3, CpuDifficulty = "Easy" });
        Assert.Equal(3, pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Count(p => p.IsBot));
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { CpuOpponents = 1 });
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Single(snap.Players, p => p.IsBot);
        await Assert.ThrowsAsync<RoomException>(() => room.UpdateSettingsAsync("c1", new RoomSettingsDto { CpuOpponents = 8 }));
    }

    [Fact]
    public async Task Vip_can_kick_a_player_who_gets_told()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo", "Sam");
        await using var _r = room;
        var leo = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Single(p => p.Name == "Leo");
        await Assert.ThrowsAsync<RoomException>(() => room.KickAsync("c3", leo.Id)); // not VIP
        await room.KickAsync("c1", leo.Id);
        Assert.Single(pub.Of<string>("c2", ClientEvents.Kicked));
        Assert.DoesNotContain(pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players, p => p.Name == "Leo");
    }

    [Fact]
    public async Task Kicking_mid_round_returns_their_tiles_and_play_goes_on()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo", "Sam");
        await using var _r = room;
        await room.StartRoundAsync("c1");
        Assert.Equal(144 - 63, pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.PoolCount);
        var sam = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Players.Single(p => p.Name == "Sam");
        await room.KickAsync("c1", sam.Id);
        Assert.Single(pub.Of<string>("c3", ClientEvents.Kicked));
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomPhase.Playing, snap.Phase);
        Assert.Equal(144 - 42, snap.Game!.PoolCount);
        Assert.DoesNotContain(snap.Players, p => p.Name == "Sam");
    }

    [Fact]
    public async Task Kicking_a_cpu_lowers_the_cpu_count()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Classic, new RoomSettingsDto { CpuOpponents = 2 });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        var bot = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.First(p => p.IsBot);
        await room.KickAsync("c1", bot.Id);
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Equal(1, snap.Settings.CpuOpponents);
        Assert.Single(snap.Players, p => p.IsBot);
    }

    [Fact]
    public async Task Duplicate_names_get_a_number()
    {
        var (room, pub, _) = await ClassicWith("Sam", "sam", "Sam");
        await using var _r = room;
        var names = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Players.Select(p => p.Name);
        Assert.Equal(["Sam", "sam 2", "Sam 3"], names);
    }

    [Fact]
    public async Task Vip_passes_to_the_next_player_when_the_vip_leaves()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo");
        await using var _r = room;
        await room.LeaveAsync("c1");
        Assert.True(pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot).You.IsVip);
        await room.JoinAsync("c3", "Sam", RoomRole.Player, null);
        await room.StartRoundAsync("c2");
    }

    [Fact]
    public async Task Late_joiner_waits_for_the_next_round()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo");
        await using var _r = room;
        await room.StartRoundAsync("c1");
        await room.JoinAsync("c3", "Sam", RoomRole.Player, null);
        var snap = pub.Last<RoomSnapshotDto>("c3", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomPhase.Playing, snap.Phase);
        Assert.Null(snap.Game!.YourRack);
        Assert.Equal("Waiting", snap.Players.Single(p => p.Name == "Sam").Status);
    }

    [Fact]
    public async Task Disconnected_players_sit_out_the_next_round()
    {
        var (room, pub, _) = await ClassicWith("Maya", "Leo", "Sam");
        await using var _r = room;
        await room.DisconnectAsync("c3");
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal("Waiting", snap.Players.Single(p => p.Name == "Sam").Status);
        Assert.Equal(144 - 42, snap.Game!.PoolCount);
    }
}

public class RateLimiterTests
{
    [Fact]
    public void Allows_a_burst_of_20_then_refills_at_20_per_second()
    {
        var time = new FakeTimeProvider();
        var limiter = new HubRateLimiter(time);
        for (int i = 0; i < 20; i++) Assert.True(limiter.TryTake("c1"));
        Assert.False(limiter.TryTake("c1"));
        Assert.True(limiter.TryTake("c2")); // per connection
        time.Advance(TimeSpan.FromMilliseconds(100)); // 2 tokens
        Assert.True(limiter.TryTake("c1"));
        Assert.True(limiter.TryTake("c1"));
        Assert.False(limiter.TryTake("c1"));
    }
}

using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

/// <summary>Rooms that nobody is playing in anymore: CPUs stop, and the TV can start over.</summary>
public class EmptyRoomTests
{
    private static RoomSettingsDto TwoCpus => new() { CpuOpponents = 2, CpuDifficulty = "Easy" };

    [Fact]
    public async Task The_round_ends_when_the_last_person_leaves_and_only_cpus_are_left()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Party, TwoCpus);
        await using var _r = room;
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await room.LeaveAsync("c1");

        var results = pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded);
        Assert.Null(results.WinnerPlayerId);
        Assert.Equal(RoomPhase.Ended, pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoomSnapshot).Phase);
    }

    [Fact]
    public async Task The_round_ends_when_the_last_person_stays_away_too_long()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Party, TwoCpus);
        await using var _r = room;
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await room.DisconnectAsync("c1");
        time.Advance(TimeSpan.FromSeconds(30));
        await room.TickAsync();
        Assert.Empty(pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded)); // a reload is fine

        time.Advance(TimeSpan.FromSeconds(31));
        await room.TickAsync();
        Assert.Null(pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).WinnerPlayerId);
    }

    [Theory]
    [InlineData(GameModeKind.Solo)]
    [InlineData(GameModeKind.Solitaire)]
    public async Task A_one_player_game_waits_for_a_player_who_put_their_phone_down(GameModeKind mode)
    {
        var (room, pub, time) = NewRoom(mode);
        await using var _r = room;
        var join = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await room.DisconnectAsync("c1");
        time.Advance(TimeSpan.FromMinutes(5));
        await room.TickAsync();
        await room.JoinAsync("c2", "Maya", RoomRole.Player, join.PlayerToken);

        Assert.Empty(pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded));
        var snap = pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomPhase.Playing, snap.Phase);
        Assert.NotNull(snap.Game!.YourRack);
    }

    [Fact]
    public async Task The_round_goes_on_while_one_person_is_still_playing()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Party, new RoomSettingsDto { CpuOpponents = 1, CpuDifficulty = "Easy" });
        await using var _r = room;
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await room.LeaveAsync("c2");

        Assert.Empty(pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded));
    }

    [Fact]
    public async Task The_tv_can_close_its_room_and_everyone_is_told()
    {
        var time = new Microsoft.Extensions.Time.Testing.FakeTimeProvider(DateTimeOffset.UtcNow);
        var pub = new RecordingPublisher();
        var manager = new RoomManager(pub, time, SharedWordList, Microsoft.Extensions.Options.Options.Create(Options()),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<RoomManager>.Instance);
        var room = manager.Create(GameModeKind.Party, TwoCpus);
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        manager.Track("tv", room.Code);
        manager.Track("c1", room.Code);

        await Assert.ThrowsAsync<RoomException>(() => manager.CloseAsync(room, "c1")); // a phone can't
        Assert.NotNull(manager.Get(room.Code));

        await manager.CloseAsync(room, "tv");
        Assert.Contains(pub.Messages, m => m.Target == $"room:{room.Code}" && m.Method == ClientEvents.RoomClosed);
        Assert.Null(manager.Get(room.Code));
        Assert.Null(manager.ForConnection("c1"));
    }

    [Fact]
    public async Task The_tv_can_end_the_round_with_no_winner_and_no_points()
    {
        var (room, pub, _) = NewRoom(GameModeKind.Party, new RoomSettingsDto());
        await using var _r = room;
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await Assert.ThrowsAsync<RoomException>(() => room.EndRoundAsync("c1")); // phones can't
        await room.EndRoundAsync("tv");

        Assert.Null(pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).WinnerPlayerId);
        var board = pub.Last<RoomSnapshotDto>("tv", ClientEvents.RoomSnapshot).Scoreboard!;
        Assert.All(board.Scores, s => Assert.Equal(0, s.Points));
        await Assert.ThrowsAsync<RoomException>(() => room.EndRoundAsync("tv")); // already over
        await room.StartRoundAsync("c1"); // the VIP starts the next one
    }

    private static (RoomManager, RecordingPublisher, Microsoft.Extensions.Time.Testing.FakeTimeProvider) Manager()
    {
        var time = new Microsoft.Extensions.Time.Testing.FakeTimeProvider(DateTimeOffset.UtcNow);
        var pub = new RecordingPublisher();
        var manager = new RoomManager(pub, time, SharedWordList, Microsoft.Extensions.Options.Options.Create(Options()),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<RoomManager>.Instance);
        return (manager, pub, time);
    }

    [Fact]
    public async Task A_tv_left_on_with_nobody_playing_closes_after_ten_minutes()
    {
        var (manager, pub, time) = Manager();
        var room = manager.Create(GameModeKind.Party, new RoomSettingsDto());
        await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);

        time.Advance(TimeSpan.FromMinutes(20)); // someone playing: stays
        await manager.SweepAsync();
        Assert.NotNull(manager.Get(room.Code));

        await room.LeaveAsync("c1");
        time.Advance(TimeSpan.FromMinutes(9));
        await manager.SweepAsync();
        Assert.NotNull(manager.Get(room.Code));
        time.Advance(TimeSpan.FromMinutes(2));
        await manager.SweepAsync();
        Assert.Null(manager.Get(room.Code));
        Assert.Contains(pub.Messages, m => m.Method == ClientEvents.RoomClosed && ((string)m.Arg!).Contains("Nobody has played"));
    }

    [Fact]
    public async Task A_one_player_game_with_the_phone_locked_still_gets_thirty_minutes()
    {
        var (manager, _, time) = Manager();
        var room = manager.Create(GameModeKind.Solo, new RoomSettingsDto());
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        await room.DisconnectAsync("c1");

        time.Advance(TimeSpan.FromMinutes(20));
        await manager.SweepAsync();
        Assert.NotNull(manager.Get(room.Code));
    }

    [Fact]
    public async Task A_room_nobody_does_anything_in_closes_after_thirty_minutes()
    {
        var (manager, pub, time) = Manager();
        var room = manager.Create(GameModeKind.Classic, new RoomSettingsDto { CpuOpponents = 1 });
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null); // a phone left open on the lobby

        time.Advance(TimeSpan.FromMinutes(20));
        await room.UpdateSettingsAsync("c1", new RoomSettingsDto { CpuOpponents = 2 }); // activity resets the clock
        time.Advance(TimeSpan.FromMinutes(20));
        await manager.SweepAsync();
        Assert.NotNull(manager.Get(room.Code));

        time.Advance(TimeSpan.FromMinutes(11));
        await manager.SweepAsync();
        Assert.Null(manager.Get(room.Code));
        Assert.Contains(pub.Messages, m => m.Method == ClientEvents.RoomClosed);
    }
}

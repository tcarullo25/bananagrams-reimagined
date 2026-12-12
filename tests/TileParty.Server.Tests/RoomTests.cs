using TileParty.Engine;
using TileParty.Server.Contracts;
using TileParty.Server.Rooms;
using static TileParty.Server.Tests.ServerTestKit;

namespace TileParty.Server.Tests;

public class RoomTests
{
    private static Func<Game, PlayerId, DateTimeOffset, ActionResult> Place(int tileId, int x, int y) =>
        (g, p, now) => g.PlaceTile(p, new TileId(tileId), new Cell(x, y), now);

    [Fact]
    public async Task Join_returns_token_and_player_id_and_sends_snapshot()
    {
        var (room, pub, _) = NewRoom();
        var r = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        Assert.Equal(1, r.PlayerId);
        Assert.False(string.IsNullOrEmpty(r.PlayerToken));
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomPhase.Lobby, snap.Phase);
        Assert.True(snap.You.IsVip);
        Assert.Equal("Maya", Assert.Single(snap.Players).Name);
    }

    [Fact]
    public async Task Solo_room_rejects_a_second_player()
    {
        var (room, _, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await Assert.ThrowsAsync<RoomException>(() => room.JoinAsync("c2", "Leo", RoomRole.Player, null));
    }

    [Theory]
    [InlineData("")] [InlineData("   ")] [InlineData("ThisNameIsWayTooLong")]
    public async Task Bad_names_are_rejected(string name)
    {
        var (room, _, _) = NewRoom();
        await Assert.ThrowsAsync<RoomException>(() => room.JoinAsync("c1", name, RoomRole.Player, null));
    }

    [Fact]
    public async Task Only_the_vip_can_start()
    {
        var (room, _, _) = NewRoom(GameModeKind.Classic);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await Assert.ThrowsAsync<RoomException>(() => room.StartRoundAsync("c2"));
        await room.StartRoundAsync("c1");
    }

    [Fact]
    public async Task Classic_needs_two_players()
    {
        var (room, _, _) = NewRoom(GameModeKind.Classic);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await Assert.ThrowsAsync<RoomException>(() => room.StartRoundAsync("c1"));
    }

    [Fact]
    public async Task Start_sends_round_started_with_private_rack()
    {
        var (room, pub, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(RoomPhase.Playing, snap.Phase);
        Assert.Equal(21, snap.Game!.YourRack!.Count);
        Assert.Empty(snap.Game.YourGrid!);
        Assert.Equal(123, snap.Game.PoolCount);
    }

    [Fact]
    public async Task Accepted_action_sends_state_then_ack()
    {
        var (room, pub, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var tile = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack![0];
        pub.Clear();

        await room.ActAsync("c1", "a1", Place(tile.Id, 0, 0));

        var methods = pub.To("c1").Select(m => m.Method).ToList();
        Assert.Equal([ClientEvents.RackChanged, ClientEvents.GridChanged, ClientEvents.ActionAck], methods);
        Assert.Equal(20, pub.Last<IReadOnlyList<TileDto>>("c1", ClientEvents.RackChanged).Count);
        var grid = pub.Last<GridChangedDto>("c1", ClientEvents.GridChanged);
        Assert.Equal(new PlacedTileDto(tile.Id, tile.Letter, 0, 0), Assert.Single(grid.Tiles));
        Assert.Equal("a1", pub.Last<string>("c1", ClientEvents.ActionAck));
    }

    [Fact]
    public async Task Rejected_action_sends_only_the_rejection()
    {
        var (room, pub, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        pub.Clear();
        await room.ActAsync("c1", "a1", Place(99999, 0, 0));
        var rej = Assert.Single(pub.Of<ActionRejectedDto>("c1", ClientEvents.ActionRejected));
        Assert.Equal("TileNotInRack", rej.ReasonCode);
        Assert.Single(pub.To("c1"));
    }

    [Fact]
    public async Task Action_before_the_round_starts_is_rejected()
    {
        var (room, pub, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.ActAsync("c1", "a1", Place(0, 0, 0));
        Assert.Equal("WrongPhase", pub.Last<ActionRejectedDto>("c1", ClientEvents.ActionRejected).ReasonCode);
    }

    [Fact]
    public async Task Full_solo_game_with_test_tiles_ends_with_results()
    {
        var (room, pub, time) = NewRoom(settings: new RoomSettingsDto { TestTiles = "QUIZZED" });
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        Assert.Equal(7, rack.Count);

        var remaining = rack.ToList();
        int x = 0;
        foreach (var ch in "QUIZZED")
        {
            var t = remaining.First(r => r.Letter == ch.ToString());
            remaining.Remove(t);
            await room.ActAsync("c1", $"p{x}", Place(t.Id, x++, 0));
        }
        time.Advance(TimeSpan.FromSeconds(42));
        await room.ActAsync("c1", "done", (g, p, now) => g.Done(p, now));

        var results = pub.Last<RoundResultsDto>("BCDF".Insert(0, "room:"), ClientEvents.RoundEnded);
        Assert.Equal(1, results.WinnerPlayerId);
        Assert.Equal("QUIZZED", Assert.Single(results.WinningWords).Text);
        Assert.Equal(42, results.ElapsedSeconds, precision: 3);
        Assert.Equal(7, results.WinningGrid.Count);
        Assert.Equal("done", pub.Last<string>("c1", ClientEvents.ActionAck));
        Assert.Equal(RoomPhase.Ended, pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot).Phase);
    }

    [Fact]
    public async Task Invalid_solo_done_is_rejected_with_bad_words()
    {
        var (room, pub, _) = NewRoom(settings: new RoomSettingsDto { TestTiles = "QUIZZED" });
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var left = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!.ToList();
        int x = 0;
        foreach (var ch in "DEZZIUQ") // QUIZZED backwards
        {
            var t = left.First(r => r.Letter == ch.ToString());
            left.Remove(t);
            await room.ActAsync("c1", $"p{x}", Place(t.Id, x++, 0));
        }
        await room.ActAsync("c1", "done", (g, p, now) => g.Done(p, now));
        var rej = pub.Last<ActionRejectedDto>("c1", ClientEvents.ActionRejected);
        Assert.Equal("done", rej.ClientActionId);
        Assert.Equal("InvalidGrid", rej.ReasonCode);
        Assert.Equal(["DEZZIUQ"], rej.InvalidWords);
        Assert.True(rej.IsConnected);
    }

    [Fact] // Edge case 12
    public async Task Reconnecting_mid_round_restores_exact_rack_and_grid()
    {
        var (room, pub, _) = NewRoom();
        var join = await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        await room.ActAsync("c1", "a", Place(rack[0].Id, 0, 0));
        await room.ActAsync("c1", "b", Place(rack[1].Id, 3, 2));
        var rackBefore = pub.Last<IReadOnlyList<TileDto>>("c1", ClientEvents.RackChanged);
        var gridBefore = pub.GridHeard("c1");

        await room.DisconnectAsync("c1");
        var again = await room.JoinAsync("c2", "ignored", RoomRole.Player, join.PlayerToken);

        Assert.Equal(join.PlayerId, again.PlayerId);
        var snap = pub.Last<RoomSnapshotDto>("c2", ClientEvents.RoomSnapshot);
        Assert.Equal(rackBefore, snap.Game!.YourRack!);
        Assert.Equal(gridBefore, snap.Game.YourGrid!);
        Assert.Equal(2, gridBefore.Count);
        Assert.Equal("Maya", snap.Players.Single().Name);
    }

    [Fact] // Disconnect grace (§8.4) + edge case 8 at room level
    public async Task Player_disconnected_past_grace_is_removed_and_tiles_return_to_pool()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        var pool = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.PoolCount;
        pub.Clear();

        await room.DisconnectAsync("c2");
        time.Advance(TimeSpan.FromSeconds(59));
        await room.TickAsync();
        var leo = pub.Last<List<PlayerDto>>("room:BCDF", ClientEvents.PlayersChanged).Single(p => p.Name == "Leo");
        Assert.Equal("Active", leo.Status);
        Assert.False(leo.Connected); // mid-round a drop is a PlayersChanged, not a snapshot for everyone
        Assert.DoesNotContain(pub.To("c1"), m => m.Method == ClientEvents.RoomSnapshot);

        time.Advance(TimeSpan.FromSeconds(2));
        await room.TickAsync();
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoomSnapshot);
        Assert.Equal("Removed", snap.Players.Single(p => p.Name == "Leo").Status);
        Assert.Equal(pool + 21, snap.Game!.PoolCount);
    }

    [Fact] // Edge case 13
    public async Task Host_screen_disconnect_does_not_affect_the_game_and_it_can_rejoin()
    {
        var (room, pub, time) = NewRoom(GameModeKind.Classic);
        var host = await room.JoinAsync("tv", "TV", RoomRole.Host, null);
        Assert.Null(host.PlayerId);
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.JoinAsync("c2", "Leo", RoomRole.Player, null);
        await room.StartRoundAsync("c1");

        await room.DisconnectAsync("tv");
        time.Advance(TimeSpan.FromMinutes(2));
        await room.TickAsync();
        Assert.Empty(pub.Of<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded));

        await room.JoinAsync("tv2", "TV", RoomRole.Host, host.PlayerToken);
        var snap = pub.Last<RoomSnapshotDto>("tv2", ClientEvents.RoomSnapshot);
        Assert.Equal(RoomRole.Host, snap.You.Role);
        Assert.Equal(RoomPhase.Playing, snap.Phase);
        Assert.Equal(2, snap.Players.Count);
    }

    [Fact]
    public async Task Leaving_mid_round_in_solo_ends_the_round_without_a_winner()
    {
        var (room, pub, _) = NewRoom();
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        await room.LeaveAsync("c1");
        Assert.Null(pub.Last<RoundResultsDto>("room:BCDF", ClientEvents.RoundEnded).WinnerPlayerId);
    }

    [Fact]
    public async Task Solo_can_play_again_after_a_round_ends()
    {
        var (room, pub, _) = NewRoom(settings: new RoomSettingsDto { TestTiles = "QUIZZED" });
        await room.JoinAsync("c1", "Maya", RoomRole.Player, null);
        await room.StartRoundAsync("c1");
        await Assert.ThrowsAsync<RoomException>(() => room.StartRoundAsync("c1")); // already playing
        var rack = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted).Game!.YourRack!;
        var left = rack.ToList();
        int x = 0;
        foreach (var ch in "QUIZZED") { var t = left.First(r => r.Letter == ch.ToString()); left.Remove(t); await room.ActAsync("c1", "p", Place(t.Id, x++, 0)); }
        await room.ActAsync("c1", "d", (g, p, now) => g.Done(p, now));
        await room.StartRoundAsync("c1");
        var snap = pub.Last<RoomSnapshotDto>("c1", ClientEvents.RoundStarted);
        Assert.Equal(2, snap.Game!.Round);
        Assert.Null(snap.Results);
    }
}

public class RoomSettingsTests
{
    [Fact]
    public void Test_tiles_are_refused_unless_enabled() =>
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { TestTiles = "QUIZZED" },
            ServerTestKit.Options(allowTestTiles: false), 1, GameModeKind.Solo));

    [Fact]
    public void Solo_hand_below_11_is_refused() =>
        Assert.Throws<RoomException>(() => RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 9 },
            ServerTestKit.Options(), 1, GameModeKind.Solo));

    [Fact]
    public void Settings_map_to_engine_settings()
    {
        var s = RoomRules.BuildEngineSettings(new RoomSettingsDto { HandSize = 25, TileSet = "Double", DonePenalty = "Strict" },
            ServerTestKit.Options(), 1, GameModeKind.Solo);
        Assert.Equal(25, s.StartingHandSize);
        Assert.Equal(288, s.TileSet.Total);
        Assert.Equal(DonePenaltyKind.Strict, s.DonePenalty);
    }
}

public class RoomCodeAndManagerTests
{
    [Fact]
    public void Codes_are_four_consonants_and_case_insensitive()
    {
        var rng = new Random(1);
        for (int i = 0; i < 200; i++)
        {
            var code = RoomCodes.Generate(rng);
            Assert.Equal(4, code.Length);
            Assert.All(code, c => Assert.Contains(c, RoomCodes.Alphabet));
            Assert.DoesNotContain(code, c => "AEIOUY".Contains(c));
        }
        Assert.Equal("BCDF", RoomCodes.Normalize(" bcdf "));
        Assert.Null(RoomCodes.Normalize("ABCD"));
        Assert.Null(RoomCodes.Normalize("BCD"));
    }

    [Fact]
    public async Task Manager_creates_finds_and_sweeps_rooms()
    {
        var time = new Microsoft.Extensions.Time.Testing.FakeTimeProvider(DateTimeOffset.UnixEpoch);
        var mgr = ServerTestKit.NewManager(time);
        var empty = mgr.Create(GameModeKind.Solo, new RoomSettingsDto());
        var busy = mgr.Create(GameModeKind.Solo, new RoomSettingsDto());
        await busy.JoinAsync("c1", "Maya", RoomRole.Player, null);
        Assert.Same(empty, mgr.Get(empty.Code.ToLowerInvariant()));

        time.Advance(TimeSpan.FromMinutes(20));
        await busy.JoinAsync("c1", "Maya", RoomRole.Player, null); // someone's doing something
        time.Advance(TimeSpan.FromMinutes(11));
        await mgr.SweepAsync();
        Assert.Null(mgr.Get(empty.Code));       // empty for 30+ min
        Assert.NotNull(mgr.Get(busy.Code));      // still connected and in use

        for (int i = 0; i < 10; i++)              // in use all along, but 4 h is the cap
        {
            time.Advance(TimeSpan.FromMinutes(25));
            if (mgr.Get(busy.Code) is null) break;
            await busy.JoinAsync("c1", "Maya", RoomRole.Player, null);
            await mgr.SweepAsync();
        }
        Assert.Null(mgr.Get(busy.Code));         // 4 h cap
    }

    [Fact]
    public void Manager_rejects_bad_settings_before_creating_a_room()
    {
        var mgr = ServerTestKit.NewManager(new Microsoft.Extensions.Time.Testing.FakeTimeProvider());
        Assert.Throws<RoomException>(() => mgr.Create(GameModeKind.Solo, new RoomSettingsDto { HandSize = 99 }));
        Assert.Equal(0, mgr.Count);
    }
}

public class NameFilterTests
{
    [Fact]
    public async Task Blocklisted_names_are_rejected()
    {
        var dir = Directory.CreateTempSubdirectory();
        File.WriteAllLines(Path.Combine(dir.FullName, "enable1.txt"), ["CAT", "DOG"]);
        File.WriteAllLines(Path.Combine(dir.FullName, "blocklist.txt"), ["badword"]);
        var words = ServerTestKit.Words(dir.FullName);
        Assert.True(words.IsOffensiveName("x BadWord x"));
        Assert.True(words.IsOffensiveName("b-a-d-w-o-r-d"));
        Assert.False(words.IsOffensiveName("Maya"));
        Assert.False(words.FamilyFiltered.Contains("BADWORD"));

        var room = new Room("BCDF", GameModeKind.Solo, new RoomSettingsDto(), new RecordingPublisher(),
            TimeProvider.System, words, ServerTestKit.Options(), () => 1);
        await Assert.ThrowsAsync<RoomException>(() => room.JoinAsync("c1", "BadWord99", RoomRole.Player, null));
    }
}

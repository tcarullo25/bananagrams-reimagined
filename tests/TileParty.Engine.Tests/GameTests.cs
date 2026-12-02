using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class GameStartTests
{
    [Fact]
    public void Start_deals_hands_and_leaves_rest_in_pool()
    {
        var g = NewGame(players: 3);
        Assert.All(g.State.Players, p => Assert.Equal(21, p.Rack.Count));
        Assert.Equal(144 - 63, g.State.Pool.Count);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
    }

    [Fact]
    public void Five_players_get_15_tiles_and_custom_hand_size_is_respected()
    {
        Assert.All(NewGame(players: 5).State.Players, p => Assert.Equal(15, p.Rack.Count));
        Assert.All(NewGame(players: 2, new GameSettings { StartingHandSize = 9 }).State.Players, p => Assert.Equal(9, p.Rack.Count));
    }

    [Fact]
    public void Every_tile_is_accounted_for()
    {
        var g = NewGame(players: 4);
        int total = g.State.Pool.Count + g.State.Players.Sum(p => p.Rack.Count) + g.State.Grids.Values.Sum(gr => gr.Count);
        Assert.Equal(144, total);
    }
}

public class TileMovementTests
{
    [Fact]
    public void Place_moves_tile_from_rack_to_grid()
    {
        var g = NewGame();
        SetRack(g, P(1), "AT");
        var a = Player(g, P(1)).Rack.Tiles[0];
        Assert.True(g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0).IsSuccess);
        Assert.Equal(1, Player(g, P(1)).Rack.Count);
        Assert.True(GridOf(g, P(1)).Contains(a.Id));
        Assert.Equal(RejectReason.TileNotInRack, g.PlaceTile(P(1), a.Id, new Cell(1, 0), T0).Reason);
    }

    [Fact]
    public void Cannot_place_another_players_tile()
    {
        var g = NewGame();
        var theirs = Player(g, P(2)).Rack.Tiles[0];
        Assert.Equal(RejectReason.TileNotInRack, g.PlaceTile(P(1), theirs.Id, new Cell(0, 0), T0).Reason);
    }

    [Fact]
    public void Place_on_occupied_cell_keeps_tile_in_rack()
    {
        var g = NewGame();
        SetRack(g, P(1), "AT");
        var tiles = Player(g, P(1)).Rack.Tiles.ToList();
        g.PlaceTile(P(1), tiles[0].Id, new Cell(0, 0), T0);
        Assert.Equal(RejectReason.CellOccupied, g.PlaceTile(P(1), tiles[1].Id, new Cell(0, 0), T0).Reason);
        Assert.True(Player(g, P(1)).Rack.Contains(tiles[1].Id));
    }

    [Fact]
    public void Return_moves_tile_back_to_rack()
    {
        var g = NewGame();
        SetRack(g, P(1), "A");
        var a = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0);
        Assert.True(g.ReturnTile(P(1), a.Id, T0).IsSuccess);
        Assert.True(Player(g, P(1)).Rack.Contains(a.Id));
        Assert.True(GridOf(g, P(1)).IsEmpty);
        Assert.Equal(RejectReason.TileNotOnGrid, g.ReturnTile(P(1), a.Id, T0).Reason);
    }

    [Fact]
    public void MoveTiles_drags_a_word_and_can_include_rack_tiles()
    {
        var g = NewGame();
        SetRack(g, P(1), "CATS");
        PlaceWord(g, P(1), "CAT", 0, 0);
        var grid = GridOf(g, P(1));
        var ids = Enumerable.Range(0, 3).Select(x => { grid.TryGetTile(new Cell(x, 0), out var t); return t.Id; }).ToList();
        var s = Player(g, P(1)).Rack.Tiles.Single();
        var r = g.MoveTiles(P(1), [(ids[0], new Cell(0, 5)), (ids[1], new Cell(1, 5)), (ids[2], new Cell(2, 5)), (s.Id, new Cell(3, 5))], T0);
        Assert.True(r.IsSuccess);
        Assert.True(Player(g, P(1)).Rack.IsEmpty);
        Assert.Equal("CATS", Assert.Single(GridValidator.Validate(grid, Words).Words).Text);
    }

    [Fact] // Edge case 14
    public void Placement_overflowing_the_bounding_box_is_rejected()
    {
        var g = NewGame();
        SetRack(g, P(1), "AT");
        var t = Player(g, P(1)).Rack.Tiles.ToList();
        g.PlaceTile(P(1), t[0].Id, new Cell(0, 0), T0);
        Assert.Equal(RejectReason.GridTooLarge, g.PlaceTile(P(1), t[1].Id, new Cell(40, 0), T0).Reason);
        Assert.True(Player(g, P(1)).Rack.Contains(t[1].Id));
    }

    [Fact]
    public void Unknown_player_is_rejected() =>
        Assert.Equal(RejectReason.UnknownPlayer, NewGame().Draw(P(99), T0).Reason);
}

public class DrawTests
{
    [Fact]
    public void Draw_with_tiles_on_rack_is_rejected() =>
        Assert.Equal(RejectReason.RackNotEmpty, NewGame().Draw(P(1), T0).Reason);

    [Fact]
    public void Draw_with_invalid_grid_is_rejected_with_bad_words_and_no_penalty()
    {
        var g = NewGame();
        SetRack(g, P(1), "TAC");
        PlaceWord(g, P(1), "TAC", 0, 0);
        int pool = g.State.Pool.Count;
        var r = g.Draw(P(1), T0);
        Assert.Equal(RejectReason.InvalidGrid, r.Reason);
        Assert.Equal(["TAC"], r.Validation!.InvalidWordTexts);
        Assert.Equal(pool, g.State.Pool.Count);
        Assert.Null(Player(g, P(1)).FrozenUntil);
    }

    [Fact]
    public void Valid_draw_gives_every_participant_one_tile()
    {
        var g = NewGame(players: 3);
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        int pool = g.State.Pool.Count;
        var r = g.Draw(P(1), T0.AddSeconds(30));
        Assert.True(r.IsSuccess);
        Assert.Equal(pool - 3, g.State.Pool.Count);
        Assert.Equal(1, Player(g, P(1)).Rack.Count);
        Assert.Equal(22, Player(g, P(2)).Rack.Count);
        var e = Assert.Single(g.DrainEvents().OfType<DrawHappened>());
        Assert.Equal(P(1), e.By);
        Assert.Equal(pool - 3, e.PoolCount);
    }

    [Fact] // Edge case 1
    public void Two_simultaneous_draws_the_second_is_re_evaluated_against_new_state()
    {
        var g = NewGame();
        SetRack(g, P(1), "CAT");
        SetRack(g, P(2), "DOG");
        PlaceWord(g, P(1), "CAT", 0, 0);
        PlaceWord(g, P(2), "DOG", 0, 0);
        Assert.True(g.Draw(P(1), T0).IsSuccess);
        Assert.Equal(RejectReason.RackNotEmpty, g.Draw(P(2), T0).Reason); // P2 just received a tile
    }

    [Fact] // Edge case 2
    public void Draw_with_pool_smaller_than_participants_is_rejected_and_done_becomes_available()
    {
        var g = NewGame(players: 3);
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        SetPoolSize(g, 2);
        Assert.Equal(RejectReason.PoolTooSmall, g.Draw(P(1), T0).Reason);
        Assert.True(g.CanDone(P(1), T0).IsSuccess);
    }

    [Fact] // Edge case 8
    public void Player_leaving_returns_tiles_and_changes_participant_count_for_draw()
    {
        var g = NewGame(players: 3);
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        SetRack(g, P(3), "DOG");
        PlaceWord(g, P(3), "DO", 0, 0);         // P3 has D,O on grid and G on rack
        SetPoolSize(g, 0);
        Assert.Equal(RejectReason.PoolTooSmall, g.Draw(P(1), T0).Reason);

        Assert.True(g.RemovePlayer(P(3), T0).IsSuccess);
        Assert.Equal(3, g.State.Pool.Count);    // D, O, G back in the pool
        Assert.True(GridOf(g, P(3)).IsEmpty);
        Assert.Equal(2, g.Mode.ParticipantCount(g.State));
        Assert.True(g.Draw(P(1), T0).IsSuccess); // 3 ≥ 2 participants
        Assert.Equal(0, Player(g, P(3)).Rack.Count);
    }
}

public class SwapTests
{
    [Fact]
    public void Swap_returns_one_tile_and_gives_three()
    {
        var g = NewGame();
        var tile = Player(g, P(1)).Rack.Tiles[0];
        int pool = g.State.Pool.Count;
        var r = g.Swap(P(1), tile.Id, T0);
        Assert.True(r.IsSuccess);
        Assert.Equal(3, r.TilesReceived.Count);
        Assert.Equal(23, Player(g, P(1)).Rack.Count);
        Assert.Equal(pool - 2, g.State.Pool.Count);
        Assert.True(g.State.Pool.Contains(tile.Id));
        Assert.DoesNotContain(tile.Id, r.TilesReceived.Select(t => t.Id));
        Assert.Single(g.DrainEvents().OfType<SwapHappened>());
    }

    [Fact]
    public void Swap_can_use_a_grid_tile()
    {
        var g = NewGame();
        SetRack(g, P(1), "Q");
        var q = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), q.Id, new Cell(0, 0), T0);
        Assert.True(g.Swap(P(1), q.Id, T0).IsSuccess);
        Assert.True(GridOf(g, P(1)).IsEmpty);
        Assert.Equal(3, Player(g, P(1)).Rack.Count);
    }

    [Fact] // Edge case 3
    public void Swap_with_fewer_than_three_in_pool_is_rejected()
    {
        var g = NewGame();
        SetPoolSize(g, 2);
        var tile = Player(g, P(1)).Rack.Tiles[0];
        Assert.Equal(RejectReason.PoolTooSmall, g.Swap(P(1), tile.Id, T0).Reason);
        Assert.True(Player(g, P(1)).Rack.Contains(tile.Id));
    }

    [Fact]
    public void Swap_of_a_tile_you_do_not_hold_is_rejected()
    {
        var g = NewGame();
        var theirs = Player(g, P(2)).Rack.Tiles[0];
        Assert.Equal(RejectReason.TileNotInRack, g.Swap(P(1), theirs.Id, T0).Reason);
    }
}

public class DoneTests
{
    private static Game EndgameWith(string p1Letters, int players = 2, GameSettings? settings = null)
    {
        var g = NewGame(players, settings);
        SetRack(g, P(1), p1Letters);
        SetPoolSize(g, players - 1);
        return g;
    }

    [Fact]
    public void Done_while_pool_can_still_cover_a_draw_is_rejected()
    {
        var g = NewGame();
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.Equal(RejectReason.DoneNotAvailable, g.Done(P(1), T0).Reason);
    }

    [Fact]
    public void Done_with_tiles_on_rack_is_rejected()
    {
        var g = EndgameWith("CATS");
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.Equal(RejectReason.RackNotEmpty, g.Done(P(1), T0).Reason);
    }

    [Fact]
    public void Valid_done_wins_the_round()
    {
        var g = EndgameWith("CATS");
        PlaceWord(g, P(1), "CATS", 0, 0);
        var r = g.Done(P(1), T0.AddMinutes(3));
        Assert.True(r.IsSuccess);
        Assert.Equal(DonePenaltyApplied.None, r.Penalty);
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Equal(new OwnerId(1), g.Results!.Winner);
        Assert.Equal(P(1), g.Results.WinningPlayer);
        Assert.Equal(TimeSpan.FromMinutes(3), g.Results.Elapsed);
        Assert.Single(g.DrainEvents().OfType<RoundEnded>());
    }

    [Fact] // Edge case 4 + Party penalty
    public void Invalid_done_with_disconnected_grid_freezes_player_until_timer_and_grid_change()
    {
        var g = EndgameWith("CATDOG");
        PlaceWord(g, P(1), "CAT", 0, 0);
        PlaceWord(g, P(1), "DOG", 5, 0);
        var r = g.Done(P(1), T0);
        Assert.True(r.IsSuccess);                         // accepted, not rolled back
        Assert.Equal(DonePenaltyApplied.Frozen, r.Penalty);
        Assert.False(r.Validation!.IsConnected);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
        Assert.Single(g.DrainEvents().OfType<PlayerFrozen>());

        // Frozen for 15 s: every action is blocked.
        var grid = GridOf(g, P(1));
        grid.TryGetTile(new Cell(5, 0), out var d);
        Assert.Equal(RejectReason.Frozen, g.MoveTile(P(1), d.Id, new Cell(0, 1), T0.AddSeconds(14)).Reason);
        Assert.Equal(RejectReason.Frozen, g.Done(P(1), T0.AddSeconds(14)).Reason);

        // After the freeze, Done stays blocked until the grid changes.
        Assert.Equal(RejectReason.GridUnchanged, g.Done(P(1), T0.AddSeconds(15)).Reason);

        // Any grid change lifts the block (whether the new grid is valid is judged on the next Done).
        Assert.True(g.MoveTile(P(1), d.Id, new Cell(5, 1), T0.AddSeconds(16)).IsSuccess);
        Assert.NotEqual(RejectReason.GridUnchanged, g.CanDone(P(1), T0.AddSeconds(16)).Reason);
    }

    [Fact]
    public void Tick_clears_expired_freeze_and_emits_event()
    {
        var g = EndgameWith("TAC");
        PlaceWord(g, P(1), "TAC", 0, 0);
        g.Done(P(1), T0);
        g.DrainEvents();
        g.Tick(T0.AddSeconds(10));
        Assert.NotNull(Player(g, P(1)).FrozenUntil);
        g.Tick(T0.AddSeconds(15));
        Assert.Null(Player(g, P(1)).FrozenUntil);
        Assert.Single(g.DrainEvents().OfType<PlayerUnfrozen>());
    }

    [Fact]
    public void Strict_invalid_done_eliminates_player_and_returns_tiles()
    {
        var g = EndgameWith("TAC", players: 3, new GameSettings { DonePenalty = DonePenaltyKind.Strict });
        PlaceWord(g, P(1), "TAC", 0, 0);
        int pool = g.State.Pool.Count;
        var r = g.Done(P(1), T0);
        Assert.Equal(DonePenaltyApplied.Eliminated, r.Penalty);
        Assert.Equal(PlayerStatus.Eliminated, Player(g, P(1)).Status);
        Assert.Equal(pool + 3, g.State.Pool.Count);
        Assert.True(GridOf(g, P(1)).IsEmpty);
        Assert.Equal(GamePhase.Playing, g.State.Phase);
        Assert.Equal(2, g.Mode.ParticipantCount(g.State));
        Assert.Equal(RejectReason.NotActive, g.PlaceTile(P(1), new TileId(0), new Cell(0, 0), T0).Reason);
    }

    [Fact]
    public void Round_ends_without_winner_when_no_active_players_remain()
    {
        var g = EndgameWith("TAC", players: 1, new GameSettings { DonePenalty = DonePenaltyKind.Strict });
        SetPoolSize(g, 0);
        PlaceWord(g, P(1), "TAC", 0, 0);
        g.Done(P(1), T0);
        Assert.Equal(GamePhase.Ended, g.State.Phase);
        Assert.Null(g.Results!.Winner);
    }

    [Fact]
    public void Actions_after_the_round_ends_are_rejected()
    {
        var g = EndgameWith("AT");
        PlaceWord(g, P(1), "AT", 0, 0);
        g.Done(P(1), T0);
        Assert.Equal(RejectReason.WrongPhase, g.Draw(P(2), T0).Reason);
        Assert.Equal(RejectReason.WrongPhase, g.RemovePlayer(P(2), T0).Reason);
    }
}

public class ResultsTests
{
    [Fact]
    public void Results_report_tiles_remaining_longest_word_and_fastest_draw()
    {
        var g = NewGame();
        SetRack(g, P(1), "CAT");
        PlaceWord(g, P(1), "CAT", 0, 0);
        Assert.True(g.Draw(P(1), T0.AddSeconds(40)).IsSuccess);   // 40 s after Go

        SetRack(g, P(2), "QUIZZED");
        PlaceWord(g, P(2), "QUIZZED", 0, 0);
        Assert.True(g.Draw(P(2), T0.AddSeconds(55)).IsSuccess);   // 15 s after previous draw

        SetRack(g, P(1), "S");
        PlaceWord(g, P(1), "S", 3, 0);                            // CATS
        SetRack(g, P(2), "AT");
        SetPoolSize(g, 1);
        Assert.True(g.Done(P(1), T0.AddSeconds(90)).IsSuccess);

        var res = g.Results!;
        Assert.Equal(new OwnerId(1), res.Winner);
        Assert.Equal(["CATS"], res.WinningWords.Select(w => w.Text));
        Assert.Equal(0, res.TilesRemaining[P(1)]);
        Assert.Equal(2, res.TilesRemaining[P(2)]);
        Assert.Equal(new LongestWord(new OwnerId(2), "QUIZZED"), res.LongestWord);
        Assert.Equal(new FastestDraw(P(2), TimeSpan.FromSeconds(15)), res.FastestDraw);
    }
}

public class SharedGridTests
{
    [Fact] // Edge case 9 (engine half; full Teams mode is M4)
    public void Two_teammates_targeting_the_same_cell_the_second_gets_cell_occupied()
    {
        var g = NewGame(mode: new SharedGridMode());
        SetRack(g, P(1), "A");
        SetRack(g, P(2), "T");
        var a = Player(g, P(1)).Rack.Tiles[0];
        var t = Player(g, P(2)).Rack.Tiles[0];
        Assert.True(g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0).IsSuccess);
        Assert.Equal(RejectReason.CellOccupied, g.PlaceTile(P(2), t.Id, new Cell(0, 0), T0).Reason);
        Assert.True(Player(g, P(2)).Rack.Contains(t.Id));
    }

    [Fact] // Edge case 10 (engine half)
    public void Returning_a_teammates_tile_puts_it_on_the_returners_rack()
    {
        var g = NewGame(mode: new SharedGridMode());
        SetRack(g, P(1), "A");
        SetRack(g, P(2), "T");
        var a = Player(g, P(1)).Rack.Tiles[0];
        g.PlaceTile(P(1), a.Id, new Cell(0, 0), T0);
        Assert.True(g.ReturnTile(P(2), a.Id, T0).IsSuccess);
        Assert.True(Player(g, P(2)).Rack.Contains(a.Id));
        Assert.False(Player(g, P(1)).Rack.Contains(a.Id));
    }

    [Fact]
    public void Leaving_a_shared_grid_keeps_the_grid_for_remaining_teammates()
    {
        var g = NewGame(mode: new SharedGridMode());
        SetRack(g, P(1), "AT");
        PlaceWord(g, P(1), "AT", 0, 0);
        g.RemovePlayer(P(1), T0);
        Assert.Equal(2, GridOf(g, P(2)).Count);
    }
}

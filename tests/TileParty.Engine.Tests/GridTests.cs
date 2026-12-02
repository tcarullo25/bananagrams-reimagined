using TileParty.Engine;

namespace TileParty.Engine.Tests;

public class GridTests
{
    private static Tile T(int id, char c = 'A') => new(new TileId(id), c);

    [Fact]
    public void Place_puts_tile_and_bumps_version()
    {
        var g = new Grid();
        Assert.Equal(RejectReason.None, g.Place(T(1), new Cell(0, 0)));
        Assert.Equal(1, g.Version);
        Assert.True(g.TryGetCell(new TileId(1), out var c));
        Assert.Equal(new Cell(0, 0), c);
    }

    [Fact]
    public void Place_on_occupied_cell_is_rejected()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        Assert.Equal(RejectReason.CellOccupied, g.Place(T(2), new Cell(0, 0)));
        Assert.Equal(1, g.Version);
    }

    [Fact]
    public void Move_relocates_tile()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        Assert.Equal(RejectReason.None, g.Move(new TileId(1), new Cell(3, 4)));
        Assert.False(g.IsOccupied(new Cell(0, 0)));
        Assert.True(g.IsOccupied(new Cell(3, 4)));
    }

    [Fact]
    public void Move_to_occupied_or_missing_tile_is_rejected()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        g.Place(T(2), new Cell(1, 0));
        Assert.Equal(RejectReason.CellOccupied, g.Move(new TileId(1), new Cell(1, 0)));
        Assert.Equal(RejectReason.TileNotOnGrid, g.Move(new TileId(9), new Cell(5, 5)));
    }

    [Fact]
    public void Remove_takes_tile_off()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        Assert.True(g.TryRemove(new TileId(1), out _));
        Assert.True(g.IsEmpty);
        Assert.False(g.TryRemove(new TileId(1), out _));
    }

    [Fact]
    public void Bounding_box_of_40_is_allowed_but_41_is_rejected()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(-20, 0));
        Assert.Equal(RejectReason.None, g.Place(T(2), new Cell(19, 0)));   // width 40
        Assert.Equal(RejectReason.GridTooLarge, g.Place(T(3), new Cell(20, 0))); // width 41
        Assert.Equal(RejectReason.GridTooLarge, g.Place(T(3), new Cell(0, 40)));  // height 41
    }

    [Fact]
    public void Move_that_overflows_bounds_is_rejected_but_moving_an_edge_tile_is_measured_without_its_old_cell()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        g.Place(T(2), new Cell(20, 0));
        g.Place(T(3), new Cell(39, 0));
        Assert.Equal(RejectReason.GridTooLarge, g.Move(new TileId(2), new Cell(40, 0))); // span 0..40
        Assert.Equal(RejectReason.None, g.Move(new TileId(1), new Cell(40, 0)));         // span 20..40
    }

    [Fact]
    public void PlaceMany_can_swap_two_tiles_atomically()
    {
        var g = new Grid();
        g.Place(T(1, 'A'), new Cell(0, 0));
        g.Place(T(2, 'B'), new Cell(1, 0));
        var r = g.PlaceMany([(new TileId(1), new Cell(1, 0)), (new TileId(2), new Cell(0, 0))], new Dictionary<TileId, Tile>());
        Assert.Equal(RejectReason.None, r);
        g.TryGetTile(new Cell(0, 0), out var t);
        Assert.Equal('B', t.Letter);
    }

    [Fact]
    public void PlaceMany_rejects_collision_and_changes_nothing()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        g.Place(T(2), new Cell(5, 5));
        int v = g.Version;
        var r = g.PlaceMany([(new TileId(1), new Cell(2, 0)), (new TileId(3), new Cell(5, 5))],
            new Dictionary<TileId, Tile> { [new TileId(3)] = T(3) });
        Assert.Equal(RejectReason.CellOccupied, r);
        Assert.Equal(v, g.Version);
        Assert.True(g.IsOccupied(new Cell(0, 0)));
        Assert.False(g.Contains(new TileId(3)));
    }

    [Fact]
    public void PlaceMany_rejects_duplicate_ids_and_empty_moves()
    {
        var g = new Grid();
        g.Place(T(1), new Cell(0, 0));
        Assert.Equal(RejectReason.DuplicateTile,
            g.PlaceMany([(new TileId(1), new Cell(1, 0)), (new TileId(1), new Cell(2, 0))], new Dictionary<TileId, Tile>()));
        Assert.Equal(RejectReason.EmptyMove, g.PlaceMany([], new Dictionary<TileId, Tile>()));
    }
}

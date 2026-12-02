using TileParty.Engine;

namespace TileParty.Engine.Tests;

public class TileSetTests
{
    [Fact]
    public void Standard_set_has_144_tiles_with_design_distribution()
    {
        var set = TileSetDefinition.Standard;
        Assert.Equal(144, set.Total);
        Assert.Equal(13, set.Counts['A']);
        Assert.Equal(18, set.Counts['E']);
        Assert.Equal(2, set.Counts['Z']);
        Assert.Equal(26, set.Counts.Count);
    }

    [Fact]
    public void Double_set_has_288_tiles() => Assert.Equal(288, TileSetDefinition.Double.Total);

    [Fact]
    public void CreateTiles_gives_unique_ids_and_matching_letter_counts()
    {
        var tiles = TileSetDefinition.Standard.CreateTiles();
        Assert.Equal(144, tiles.Select(t => t.Id).Distinct().Count());
        Assert.Equal(12, tiles.Count(t => t.Letter == 'I'));
    }

    [Fact]
    public void Custom_set_rejects_non_letters() =>
        Assert.Throws<ArgumentException>(() => new TileSetDefinition("bad", new Dictionary<char, int> { ['1'] = 2 }));
}

public class SeededRandomTests
{
    [Fact]
    public void Same_seed_gives_same_sequence()
    {
        var a = new SeededRandom(7);
        var b = new SeededRandom(7);
        for (int i = 0; i < 100; i++) Assert.Equal(a.Next(1000), b.Next(1000));
    }

    [Fact]
    public void Different_seeds_diverge()
    {
        var a = new SeededRandom(1);
        var b = new SeededRandom(2);
        Assert.NotEqual(Enumerable.Range(0, 10).Select(_ => a.Next(1000)), Enumerable.Range(0, 10).Select(_ => b.Next(1000)));
    }

    [Fact]
    public void Next_stays_in_range_and_hits_every_value()
    {
        var rng = new SeededRandom(3);
        var seen = new HashSet<int>();
        for (int i = 0; i < 1000; i++)
        {
            int v = rng.Next(5);
            Assert.InRange(v, 0, 4);
            seen.Add(v);
        }
        Assert.Equal(5, seen.Count);
    }
}

public class TileBagTests
{
    private static TileBag NewBag(ulong seed = 1) => new(TileSetDefinition.Standard.CreateTiles(), new SeededRandom(seed));

    [Fact]
    public void Draw_removes_tiles()
    {
        var bag = NewBag();
        var drawn = bag.Draw(21)!;
        Assert.Equal(21, drawn.Count);
        Assert.Equal(123, bag.Count);
        Assert.All(drawn, t => Assert.False(bag.Contains(t.Id)));
    }

    [Fact]
    public void Draw_more_than_available_returns_null_and_changes_nothing()
    {
        var bag = NewBag();
        bag.Draw(140);
        Assert.Null(bag.Draw(5));
        Assert.Equal(4, bag.Count);
    }

    [Fact]
    public void Return_puts_tile_back()
    {
        var bag = NewBag();
        var t = bag.Draw(1)![0];
        bag.Return(t);
        Assert.Equal(144, bag.Count);
        Assert.True(bag.Contains(t.Id));
    }

    [Fact]
    public void Same_seed_draws_same_tiles()
    {
        Assert.Equal(NewBag(9).Draw(30)!.Select(t => t.Id), NewBag(9).Draw(30)!.Select(t => t.Id));
        Assert.NotEqual(NewBag(9).Draw(30)!.Select(t => t.Id), NewBag(10).Draw(30)!.Select(t => t.Id));
    }
}

public class RackTests
{
    [Fact]
    public void Add_and_remove_by_id()
    {
        var rack = new Rack();
        rack.Add(new Tile(new TileId(1), 'A'));
        rack.Add(new Tile(new TileId(2), 'B'));
        Assert.True(rack.TryRemove(new TileId(1), out var t));
        Assert.Equal('A', t.Letter);
        Assert.False(rack.TryRemove(new TileId(1), out _));
        Assert.Equal(1, rack.Count);
    }

    [Fact]
    public void RemoveAll_empties_rack()
    {
        var rack = new Rack();
        rack.AddRange([new Tile(new TileId(1), 'A'), new Tile(new TileId(2), 'B')]);
        Assert.Equal(2, rack.RemoveAll().Count);
        Assert.True(rack.IsEmpty);
    }
}

using TileParty.Engine;

namespace TileParty.Engine.Tests;

internal static class TestKit
{
    public static readonly IWordList Words = WordList.FromWords(
    [
        "AT", "TA", "TO", "DO", "GO", "NO", "ON", "OX", "AX", "EX", "XI", "QI", "IT", "TI", "OD",
        "ACT", "CAT", "CATS", "DOG", "DOGS", "QAT", "ONE", "TEN", "NET", "TEA", "EAT", "ATE", "AXE",
        "COT", "TOE", "QUIZZED",
    ]);

    public static readonly DateTimeOffset T0 = new(2026, 1, 1, 12, 0, 0, TimeSpan.Zero);

    public static PlayerId P(int i) => new(i);

    public static Game NewGame(int players = 2, GameSettings? settings = null, ulong seed = 42, IGameMode? mode = null) =>
        Game.Start(mode ?? new ClassicMode(), Enumerable.Range(1, players).Select(P).ToList(),
            settings ?? new GameSettings(), Words, seed, T0);

    /// <summary>Puts the player's rack back in the pool and gives them exactly these letters.</summary>
    public static void SetRack(Game g, PlayerId p, string letters)
    {
        var player = g.State.FindPlayer(p)!;
        foreach (var t in player.Rack.RemoveAll()) g.State.Pool.Return(t);
        foreach (var ch in letters)
            player.Rack.Add(g.State.Pool.TakeLetter(ch) ?? throw new InvalidOperationException($"No {ch} left in pool"));
    }

    /// <summary>Discards pool tiles until it holds exactly <paramref name="n"/>.</summary>
    public static void SetPoolSize(Game g, int n) => g.State.Pool.Draw(g.State.Pool.Count - n);

    /// <summary>Places a word from the player's rack, skipping cells that already hold the right letter.</summary>
    public static void PlaceWord(Game g, PlayerId p, string word, int x, int y, WordDirection dir = WordDirection.Across)
    {
        var player = g.State.FindPlayer(p)!;
        var grid = g.State.GridOf(player);
        for (int i = 0; i < word.Length; i++)
        {
            var cell = dir == WordDirection.Across ? new Cell(x + i, y) : new Cell(x, y + i);
            if (grid.TryGetTile(cell, out var existing) && existing.Letter == word[i]) continue;
            var tile = player.Rack.Tiles.First(t => t.Letter == word[i]);
            var r = g.PlaceTile(p, tile.Id, cell, T0);
            if (!r.IsSuccess) throw new InvalidOperationException($"Place {word[i]} at {cell} failed: {r.Reason}");
        }
    }

    public static PlayerState Player(Game g, PlayerId p) => g.State.FindPlayer(p)!;
    public static Grid GridOf(Game g, PlayerId p) => g.State.GridOf(Player(g, p));

    /// <summary>A standalone grid built from text rows; '.' is empty. Top-left is (0,0).</summary>
    public static Grid GridFrom(params string[] rows)
    {
        var grid = new Grid();
        int id = 0;
        for (int y = 0; y < rows.Length; y++)
            for (int x = 0; x < rows[y].Length; x++)
                if (rows[y][x] != '.')
                    grid.Place(new Tile(new TileId(id++), rows[y][x]), new Cell(x, y));
        return grid;
    }
}

/// <summary>Minimal shared-grid mode: every player builds on owner 0 (stand-in for Teams until M4).</summary>
internal sealed class SharedGridMode : ClassicMode
{
    public override OwnerId OwnerFor(PlayerId player) => new(0);
}

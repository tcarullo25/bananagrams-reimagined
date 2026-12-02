namespace TileParty.Engine;

public readonly record struct GridBounds(int MinX, int MinY, int MaxX, int MaxY)
{
    public int Width => MaxX - MinX + 1;
    public int Height => MaxY - MinY + 1;

    public static GridBounds? Of(IEnumerable<Cell> cells)
    {
        bool any = false;
        int minX = 0, minY = 0, maxX = 0, maxY = 0;
        foreach (var c in cells)
        {
            if (!any) { minX = maxX = c.X; minY = maxY = c.Y; any = true; continue; }
            if (c.X < minX) minX = c.X;
            if (c.X > maxX) maxX = c.X;
            if (c.Y < minY) minY = c.Y;
            if (c.Y > maxY) maxY = c.Y;
        }
        return any ? new GridBounds(minX, minY, maxX, maxY) : null;
    }
}

/// <summary>Placed tiles of one owner. Every successful mutation bumps <see cref="Version"/>.</summary>
public sealed class Grid
{
    /// <summary>The bounding box may not exceed MaxSpan × MaxSpan.</summary>
    public const int MaxSpan = 40;

    private readonly Dictionary<Cell, Tile> _cells = new();
    private readonly Dictionary<TileId, Cell> _positions = new();

    public int Version { get; private set; }
    public int Count => _cells.Count;
    public bool IsEmpty => _cells.Count == 0;
    public IReadOnlyDictionary<Cell, Tile> Cells => _cells;
    public GridBounds? Bounds => GridBounds.Of(_cells.Keys);

    public bool TryGetTile(Cell cell, out Tile tile) => _cells.TryGetValue(cell, out tile);
    public bool TryGetCell(TileId id, out Cell cell) => _positions.TryGetValue(id, out cell);
    public bool Contains(TileId id) => _positions.ContainsKey(id);
    public bool IsOccupied(Cell cell) => _cells.ContainsKey(cell);

    public RejectReason Place(Tile tile, Cell cell)
    {
        if (_positions.ContainsKey(tile.Id)) return RejectReason.DuplicateTile;
        if (_cells.ContainsKey(cell)) return RejectReason.CellOccupied;
        if (!FitsWith(_cells.Keys.Append(cell))) return RejectReason.GridTooLarge;
        _cells[cell] = tile;
        _positions[tile.Id] = cell;
        Version++;
        return RejectReason.None;
    }

    public RejectReason Move(TileId id, Cell to)
    {
        if (!_positions.TryGetValue(id, out var from)) return RejectReason.TileNotOnGrid;
        if (from == to) return RejectReason.None;
        if (_cells.ContainsKey(to)) return RejectReason.CellOccupied;
        if (!FitsWith(_cells.Keys.Where(c => c != from).Append(to))) return RejectReason.GridTooLarge;
        var tile = _cells[from];
        _cells.Remove(from);
        _cells[to] = tile;
        _positions[id] = to;
        Version++;
        return RejectReason.None;
    }

    public bool TryRemove(TileId id, out Tile tile)
    {
        if (!_positions.TryGetValue(id, out var cell)) { tile = default; return false; }
        tile = _cells[cell];
        _cells.Remove(cell);
        _positions.Remove(id);
        Version++;
        return true;
    }

    /// <summary>
    /// Atomically places a set of tiles at target cells. Tiles in <paramref name="moves"/> that are
    /// already on this grid are moved; the rest must be supplied in <paramref name="incoming"/>.
    /// Either every move applies or none does.
    /// </summary>
    public RejectReason PlaceMany(IReadOnlyList<(TileId Id, Cell To)> moves, IReadOnlyDictionary<TileId, Tile> incoming)
    {
        if (moves.Count == 0) return RejectReason.EmptyMove;
        var ids = new HashSet<TileId>();
        var targets = new HashSet<Cell>();
        foreach (var (id, to) in moves)
        {
            if (!ids.Add(id)) return RejectReason.DuplicateTile;
            if (!targets.Add(to)) return RejectReason.CellOccupied;
            if (!_positions.ContainsKey(id) && !incoming.ContainsKey(id)) return RejectReason.TileNotInRack;
        }
        var movingFrom = new HashSet<Cell>(ids.Where(_positions.ContainsKey).Select(id => _positions[id]));
        foreach (var to in targets)
            if (_cells.ContainsKey(to) && !movingFrom.Contains(to)) return RejectReason.CellOccupied;
        if (!FitsWith(_cells.Keys.Where(c => !movingFrom.Contains(c)).Concat(targets))) return RejectReason.GridTooLarge;

        var tiles = moves.Select(m => _positions.TryGetValue(m.Id, out var c) ? _cells[c] : incoming[m.Id]).ToList();
        foreach (var from in movingFrom) _cells.Remove(from);
        for (int i = 0; i < moves.Count; i++)
        {
            _cells[moves[i].To] = tiles[i];
            _positions[moves[i].Id] = moves[i].To;
        }
        Version++;
        return RejectReason.None;
    }

    public IReadOnlyList<Tile> RemoveAll()
    {
        var all = _cells.Values.ToList();
        if (all.Count > 0) Version++;
        _cells.Clear();
        _positions.Clear();
        return all;
    }

    private static bool FitsWith(IEnumerable<Cell> cells)
    {
        var b = GridBounds.Of(cells);
        return b is null || (b.Value.Width <= MaxSpan && b.Value.Height <= MaxSpan);
    }
}

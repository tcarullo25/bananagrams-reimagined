namespace TileParty.Engine;

/// <summary>Unique id of a physical tile for the lifetime of a game.</summary>
public readonly record struct TileId(int Value)
{
    public override string ToString() => $"T{Value}";
}

public readonly record struct Tile(TileId Id, char Letter)
{
    public override string ToString() => $"{Letter}#{Id.Value}";
}

/// <summary>A grid coordinate. X grows to the right, Y grows downward. (0, 0) is the center.</summary>
public readonly record struct Cell(int X, int Y)
{
    public Cell Left => new(X - 1, Y);
    public Cell Right => new(X + 1, Y);
    public Cell Up => new(X, Y - 1);
    public Cell Down => new(X, Y + 1);
    public override string ToString() => $"({X},{Y})";
}

public readonly record struct PlayerId(int Value)
{
    public override string ToString() => $"P{Value}";
}

/// <summary>Owner of a grid: a player in Classic/Solo, a team in Teams, the group in Co-op.</summary>
public readonly record struct OwnerId(int Value)
{
    public override string ToString() => $"O{Value}";
}

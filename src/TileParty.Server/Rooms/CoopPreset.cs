namespace TileParty.Server.Rooms;

/// <summary>
/// Co-op difficulty presets (DESIGN.md §4.5): pool size by player count, timer, family filter.
/// Normal matches the design's default of 40 + 10 × players and 5:00. Pools never exceed the 144 set.
/// </summary>
public sealed record CoopPreset(string Name, int BaseTiles, int TilesPerPlayer, int Minutes, bool FamilyFilter)
{
    public static readonly CoopPreset Chill = new("Chill", 30, 8, 7, true);
    public static readonly CoopPreset Normal = new("Normal", 40, 10, 5, true);
    public static readonly CoopPreset Spicy = new("Spicy", 50, 12, 4, false);

    public int Tiles(int players) => BaseTiles + TilesPerPlayer * players;

    public static CoopPreset For(string? name) => name?.ToLowerInvariant() switch
    {
        "chill" => Chill,
        "spicy" => Spicy,
        _ => Normal,
    };
}

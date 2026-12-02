namespace TileParty.Server.Rooms;

/// <summary>4 consonants (DESIGN.md §7.4), so codes never spell words.</summary>
public static class RoomCodes
{
    public const string Alphabet = "BCDFGHJKLMNPQRSTVWXZ";
    public const int Length = 4;

    public static string Generate(Random rng) =>
        new(Enumerable.Range(0, Length).Select(_ => Alphabet[rng.Next(Alphabet.Length)]).ToArray());

    public static string? Normalize(string? code)
    {
        if (code is null) return null;
        var c = code.Trim().ToUpperInvariant();
        return c.Length == Length && c.All(Alphabet.Contains) ? c : null;
    }
}

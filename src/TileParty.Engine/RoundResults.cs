namespace TileParty.Engine;

public sealed record LongestWord(OwnerId Owner, string Word);
public sealed record FastestDraw(PlayerId Player, TimeSpan Duration);

public sealed record RoundResults(
    OwnerId? Winner,
    PlayerId? WinningPlayer,
    IReadOnlyList<GridWord> WinningWords,
    IReadOnlyDictionary<PlayerId, int> TilesRemaining,
    LongestWord? LongestWord,
    FastestDraw? FastestDraw,
    TimeSpan Elapsed,
    CoopOutcome? Coop = null,
    /// <summary>Theme Race: the distinct theme words on each grid (A→Z). Null without a theme.</summary>
    IReadOnlyDictionary<OwnerId, IReadOnlyList<string>>? ThemeWords = null)
{
    internal static RoundResults Build(GameState s, OwnerId? winner, PlayerId? winningPlayer, DateTimeOffset now)
    {
        var winningWords = winner is { } w ? GridValidator.ExtractWords(s.Grids[w].Cells) : [];

        // Longest dictionary word on any grid. Ties go to the alphabetically first word, then lowest owner id.
        LongestWord? longest = s.Grids
            .SelectMany(g => GridValidator.ExtractWords(g.Value.Cells)
                .Where(word => s.Words.Contains(word.Text))
                .Select(word => new LongestWord(g.Key, word.Text)))
            .OrderByDescending(l => l.Word.Length).ThenBy(l => l.Word, StringComparer.Ordinal).ThenBy(l => l.Owner.Value)
            .FirstOrDefault();

        // Fastest Draw: shortest gap between a Draw and the previous Draw (or the start of the round).
        FastestDraw? fastest = s.Draws
            .OrderBy(d => d.SincePrevious).ThenBy(d => d.At)
            .Select(d => new FastestDraw(d.By, d.SincePrevious))
            .FirstOrDefault();

        return new RoundResults(
            winner, winningPlayer, winningWords,
            s.Players.ToDictionary(p => p.Id, p => p.Rack.Count),
            longest, fastest, now - s.StartedAt, s.CoopOutcome,
            s.Settings.Theme is { } rule ? s.Grids.ToDictionary(g => g.Key, g => rule.Theme.WordsOn(g.Value.Cells)) : null);
    }
}

namespace TileParty.Engine;

/// <summary>
/// Solitaire: Classic rules with one player. Empty your rack to Draw one tile; when the pool is empty,
/// a valid Done finishes. Swap is 1-for-3 as in Classic. An invalid Done is rejected with the bad words
/// (no freeze: there's nobody to race) but counts against the score, as does every Swap.
/// The mode instance keeps the counts for <see cref="SolitaireScore"/>; it is made per round.
/// </summary>
public sealed class SolitaireMode : ClassicMode
{
    public override string Name => "Solitaire";

    public int Swaps { get; private set; }
    public int BadDones { get; private set; }

    public override ActionResult ApplySwap(GameState state, PlayerState player, TileId tile, DateTimeOffset now)
    {
        var r = base.ApplySwap(state, player, tile, now);
        if (r.IsSuccess) Swaps++;
        return r;
    }

    public override ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now)
    {
        var check = CanDone(state, player);
        if (!check.IsSuccess) return check;
        var grid = state.GridOf(player);
        var validation = GridValidator.Validate(grid, state.Words);
        if (!validation.IsValid)
        {
            // Pressing DONE again on the same grid is blocked (GridUnchanged), so one mistake costs once.
            BadDones++;
            player.InvalidDoneGridVersion = grid.Version;
            return ActionResult.Reject(RejectReason.InvalidGrid, validation);
        }
        Game.EndRound(state, player.Owner, player.Id, now);
        return ActionResult.Ok with { Validation = validation };
    }
}

/// <summary>
/// The Solitaire score: one number that ranks the leaderboard.
/// <code>
/// score = speed × wordMultiplier − 100 × swaps − 50 × badDones      (never below 0)
/// speed          = 3000 × 6 min ÷ (time + 6 min)        3 min → 2000, 6 → 1500, 12 → 1000, 24 → 600
/// wordMultiplier = 1 + 0.25 × (average word length − 3)  avg 3 → ×1.00, 4 → ×1.25, 5 → ×1.50
/// </code>
/// Speed is the base; the average length of the words on the finished grid (crossings counted in both
/// directions) multiplies it, so a grid of long words is worth more at any pace; swaps and rejected DONEs
/// cost flat points. The multiplier never drops below ×1 (2-letter words can't occur: Solitaire's
/// shortest word is 3).
/// </summary>
public sealed record SolitaireScore(
    int Total, int Speed, double AverageWordLength, double WordMultiplier, int WordBonus, int SwapPenalty, int BadDonePenalty)
{
    public const int SpeedMax = 3000, SwapCost = 100, BadDoneCost = 50;
    public const double MultiplierPerLetter = 0.25, BaselineWordLength = 3;
    public static readonly TimeSpan SpeedHalfLife = TimeSpan.FromMinutes(6);

    public static SolitaireScore Compute(TimeSpan elapsed, IReadOnlyCollection<string> words, int swaps, int badDones)
    {
        double t = Math.Max(0, elapsed.TotalSeconds), h = SpeedHalfLife.TotalSeconds;
        int speed = (int)Math.Round(SpeedMax * h / (t + h));
        double avg = words.Count == 0 ? BaselineWordLength : Math.Round(words.Average(w => w.Length), 2);
        double mult = Math.Round(1 + MultiplierPerLetter * Math.Max(0, avg - BaselineWordLength), 3);
        int bonus = (int)Math.Round(speed * (mult - 1));
        int swapPen = swaps * SwapCost, donePen = badDones * BadDoneCost;
        return new SolitaireScore(Math.Max(0, speed + bonus - swapPen - donePen), speed, avg, mult, bonus, swapPen, donePen);
    }
}

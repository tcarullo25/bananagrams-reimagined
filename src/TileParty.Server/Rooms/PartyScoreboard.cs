using TileParty.Engine;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>
/// Party points across rounds (DESIGN.md §3.6): winner +3; +1 for each other player still in the
/// round with 5 or fewer tiles left. The first to <c>PointsToWin</c> wins the match, and the next
/// round starts a new one.
/// </summary>
public sealed class PartyScoreboard
{
    public const int WinPoints = 3, ClosePoints = 1, CloseTiles = 5;

    private readonly Dictionary<PlayerId, int> _scores = new();
    private readonly Dictionary<PlayerId, int> _lastPoints = new();
    private PlayerId? _matchWinner;

    /// <summary>Call at the start of each round: if the last round won the match, this one starts a new match.</summary>
    public void StartRound()
    {
        if (_matchWinner is null) return;
        _scores.Clear();
        _lastPoints.Clear();
        _matchWinner = null;
    }

    /// <param name="teams">Teams: the whole winning team gets 3; a team "close to finishing" has ≤ 5 tiles left between them.</param>
    public void ScoreRound(GameState state, RoundResults r, bool teams, int pointsToWin)
    {
        _lastPoints.Clear();
        foreach (var p in state.Players)
        {
            bool won = r.Winner is { } w && p.Owner == w && (teams || p.Id == r.WinningPlayer);
            int left = teams ? state.Players.Where(x => x.Owner == p.Owner).Sum(x => x.Rack.Count) : p.Rack.Count;
            int pts = won ? WinPoints : p.IsActive && left <= CloseTiles ? ClosePoints : 0;
            _lastPoints[p.Id] = pts;
            _scores[p.Id] = _scores.GetValueOrDefault(p.Id) + pts;
        }
        var leader = _scores.OrderByDescending(kv => kv.Value).ThenByDescending(kv => _lastPoints.GetValueOrDefault(kv.Key)).FirstOrDefault();
        if (leader.Value >= pointsToWin) _matchWinner = leader.Key;
    }

    /// <summary>Everyone who has points or is playing now, highest first.</summary>
    public ScoreboardDto ToDto(RoomMembers members, int pointsToWin)
    {
        var scores = members.All.Where(m => m.PlayerId is { } id && (_scores.ContainsKey(id) || m.IsPlayer))
            .Select(m => new ScoreDto(m.PlayerId!.Value.Value, m.Name, _scores.GetValueOrDefault(m.PlayerId!.Value), _lastPoints.GetValueOrDefault(m.PlayerId!.Value)))
            .OrderByDescending(s => s.Points).ThenBy(s => s.Name, StringComparer.Ordinal).ToList();
        return new ScoreboardDto(scores, pointsToWin, _matchWinner?.Value, _matchWinner is { } w ? members.NameOf(w) : null);
    }
}

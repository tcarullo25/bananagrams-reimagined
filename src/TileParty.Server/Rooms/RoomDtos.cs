using TileParty.Engine;
using TileParty.Server.Contracts;

namespace TileParty.Server.Rooms;

/// <summary>Maps engine state to the wire DTOs in <see cref="Contracts"/>. Pure functions.</summary>
public static class RoomDtos
{
    public static IReadOnlyList<TileDto> Rack(PlayerState p) =>
        p.Rack.Tiles.Select(t => new TileDto(t.Id.Value, t.Letter.ToString())).ToList();

    /// <summary>Placed tiles in reading order (top to bottom, left to right).</summary>
    public static IReadOnlyList<PlacedTileDto> Grid(Grid g) =>
        g.Cells.OrderBy(c => c.Key.Y).ThenBy(c => c.Key.X)
            .Select(c => new PlacedTileDto(c.Value.Id.Value, c.Value.Letter.ToString(), c.Key.X, c.Key.Y)).ToList();

    public static OwnerGridDto OwnerGrid(PlayerId player, Grid g) => new(player.Value, g.Version, Grid(g));

    /// <summary>Every grid, keyed by player: what the TV and spectators see.</summary>
    public static List<OwnerGridDto> AllGrids(GameState state) =>
        GridHolders(state).Select(p => OwnerGrid(p.Id, state.GridOf(p))).ToList();

    /// <summary>One player per grid (the first of each team or Co-op table): whose id a shared grid goes out under.</summary>
    public static IEnumerable<PlayerState> GridHolders(GameState state) => state.Players.DistinctBy(p => p.Owner);

    /// <summary>The live player list: everyone seated, with their status in the current round if any.</summary>
    public static List<PlayerDto> Players(RoomMembers members, GameState? state) =>
        members.Players.Where(m => m.PlayerId is not null).Select(m =>
        {
            var p = state?.FindPlayer(m.PlayerId!.Value);
            return new PlayerDto(m.PlayerId!.Value.Value, m.Name, m == members.Vip, m.IsBot, m.IsBot || m.IsConnected,
                p?.Status.ToString() ?? "Waiting", p?.Rack.Count ?? 0, p is null ? 0 : state!.GridOf(p).Count,
                p?.FrozenUntil, m.Team,
                p is not null && state!.Settings.Theme is { } rule ? rule.CountOn(state.GridOf(p).Cells) : null);
        }).ToList();

    /// <summary>One member's view of the round in progress: their own rack and grid only (§8.6).</summary>
    public static GameDto Game(GameState state, int round, PlayerId? playerId)
    {
        var player = playerId is { } pid ? state.FindPlayer(pid) : null;
        var grid = player is null ? null : state.GridOf(player);
        return new GameDto(round, state.StartedAt, state.Pool.Count,
            player is null ? null : Rack(player),
            grid is null ? null : Grid(grid),
            grid?.Version ?? 0,
            player?.FrozenUntil,
            state.Settings.TimeLimit is { } limit ? state.StartedAt + limit : null,
            state.Settings.Theme is { } rule ? RoundTheme(rule) : null);
    }

    public static RoundThemeDto RoundTheme(ThemeRule rule) =>
        new(rule.Theme.Id, rule.Theme.Name, rule.Theme.Blurb, rule.WordsNeeded, rule.Gate.ToString(), rule.Theme.Words);

    /// <summary>For the theme picker: the theme and a few example words.</summary>
    public static ThemeSummaryDto ThemeSummary(Theme theme, IReadOnlyList<string> examples) =>
        new(theme.Id, theme.Name, theme.Blurb, theme.Count, examples);

    /// <summary>Theme Race results: each player's grid's theme words, most first.</summary>
    private static List<ThemeWordsDto>? ThemeWords(RoundResults r, GameState state, RoomMembers members) =>
        r.ThemeWords is not { } byOwner ? null : state.Players
            .Select(p => new ThemeWordsDto(p.Id.Value, members.NameOf(p.Id), byOwner.TryGetValue(p.Owner, out var w) ? w : []))
            .OrderByDescending(t => t.Words.Count).ThenBy(t => t.PlayerId).ToList();

    /// <param name="teams">Teams are on: the winner is named by team.</param>
    /// <param name="coop">Co-op: everyone wins together.</param>
    public static RoundResultsDto Results(RoundResults r, GameState state, int round, RoomMembers members, bool teams, bool coop)
    {
        var winnerGrid = r.Winner is { } w && state.Grids.TryGetValue(w, out var g) ? Grid(g) : [];
        var longestPlayer = r.LongestWord is { } lw ? state.Players.FirstOrDefault(p => p.Owner == lw.Owner) : null;
        string? winnerName = r.WinningPlayer is { } wp
            ? coop ? "Everyone" : teams && r.Winner is { } wt ? members.TeamLabel(wt.Value) : members.NameOf(wp)
            : null;
        return new RoundResultsDto(
            round,
            r.WinningPlayer?.Value,
            winnerName,
            winnerGrid,
            r.WinningWords.Select(x => new WordDto(x.Text, x.Direction.ToString(), x.Cells.Select(c => new CellDto(c.X, c.Y)).ToList())).ToList(),
            r.TilesRemaining.Select(kv => new TilesRemainingDto(kv.Key.Value, members.NameOf(kv.Key), kv.Value)).ToList(),
            r.LongestWord is { } l ? new LongestWordDto(l.Word, longestPlayer?.Id.Value, longestPlayer is null ? null : members.NameOf(longestPlayer.Id)) : null,
            r.FastestDraw is { } f ? new FastestDrawDto(f.Player.Value, members.NameOf(f.Player), f.Duration.TotalSeconds) : null,
            r.Elapsed.TotalSeconds,
            teams && r.Winner is { } team ? team.Value : null,
            r.Coop is { } c ? new CoopResultDto(c.TilesTotal, c.TilesScored, c.Completed, c.TimeLeft.TotalSeconds, c.Stars) : null,
            ThemeWords: ThemeWords(r, state, members));
    }
}

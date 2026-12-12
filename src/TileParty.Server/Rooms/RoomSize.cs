using TileParty.Engine;

namespace TileParty.Server.Rooms;

/// <summary>
/// How a room's size shapes its tiles and its traffic. Up to <see cref="SmallRoom"/> players use one
/// 144-tile set (so at most 2 Qs); a big group gets one more set per 8 players, a pool that lasts about
/// <see cref="BigGroupDraws"/> DRAWs by default, and slower live updates so a 30-player party stays within
/// the free hosting allowance. Pure; mirrored in client/src/lib/roomSize.ts.
/// </summary>
public static class RoomSize
{
    public const int SmallRoom = 8;
    public const int MaxPlayers = 30;
    public const int TilesPerSet = 144;
    /// <summary>A big group's default pool: enough for this many DRAWs.</summary>
    public const int BigGroupDraws = 7;

    /// <summary>Live tile counts (PlayersChanged / PlayerCounts) reach a big group's phones at most this often.</summary>
    public static readonly TimeSpan BigGroupPlayersInterval = TimeSpan.FromSeconds(5);
    /// <summary>The TV hears a big group's tile counts this often (its top-8 panels follow them).</summary>
    public static readonly TimeSpan BigGroupTvPlayersInterval = TimeSpan.FromSeconds(2);
    /// <summary>A big group's shared grid (Teams, Co-op) reaches teammates at most this often (the mover hears at once).</summary>
    public static readonly TimeSpan BigGroupGridInterval = TimeSpan.FromSeconds(1);
    /// <summary>The TV gets each player's grid at most this often in a big group (100 ms otherwise).</summary>
    public static readonly TimeSpan BigGroupTvInterval = TimeSpan.FromSeconds(1);

    public static bool IsBigGroup(int players) => players > SmallRoom;

    /// <summary>A pool count that changed with no Draw or Swap (Co-op refills): a big group hears it at most once a
    /// second, except reaching or leaving 0, which DONE! and SWAP depend on.</summary>
    public static bool PoolUpdateDue(bool bigGroup, int sent, int pool, TimeSpan sinceLast) =>
        pool != sent && (!bigGroup || pool == 0 || sent == 0 || sinceLast >= BigGroupGridInterval);

    public static int TileSets(int players) => Math.Max(1, (players + SmallRoom - 1) / SmallRoom);

    /// <summary>The most tiles a game may use: one standard set per 8 players.</summary>
    public static int MaxTiles(int players) => TilesPerSet * TileSets(players);

    /// <summary>The biggest starting hand that still deals everyone from <see cref="MaxTiles"/>.</summary>
    public static int MaxHand(int players) => Math.Min(GameSettings.MaxHandSize, MaxTiles(players) / Math.Max(1, players));

    /// <summary>The pool when the VIP hasn't picked one: every tile left (small rooms), or about 7 DRAWs (big groups).</summary>
    public static int DefaultPool(int players, int hand)
    {
        int left = Math.Max(0, MaxTiles(players) - hand * players);
        return IsBigGroup(players) ? Math.Min(left, players * BigGroupDraws) : left;
    }

    public static TimeSpan TvInterval(int players) => IsBigGroup(players) ? BigGroupTvInterval : TvGridThrottle.Interval;
}

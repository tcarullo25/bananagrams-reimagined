namespace TileParty.Server;

public sealed class TilePartyOptions
{
    /// <summary>Allows RoomSettingsDto.TestTiles. Only for automated tests; never enable in production.</summary>
    public bool AllowTestTiles { get; set; }
    public TimeSpan TickInterval { get; set; } = TimeSpan.FromMilliseconds(250);
    public TimeSpan ReconnectGrace { get; set; } = TimeSpan.FromSeconds(60);
    public TimeSpan EmptyRoomLifetime { get; set; } = TimeSpan.FromMinutes(30);
    /// <summary>
    /// A room only a TV or spectators are connected to closes after this. Cloud Run bills while any socket is
    /// open, so a TV left on overnight would otherwise keep the server up (and billed) for the 4-hour limit.
    /// </summary>
    public TimeSpan WatchersOnlyLifetime { get; set; } = TimeSpan.FromMinutes(10);
    /// <summary>A room nobody has done anything in for this long closes, even with screens still connected.</summary>
    public TimeSpan IdleRoomLifetime { get; set; } = TimeSpan.FromMinutes(30);
    public TimeSpan MaxRoomLifetime { get; set; } = TimeSpan.FromHours(4);
    /// <summary>Scales CPU thinking/placing pauses. 1 = normal, 0 = instant (tests).</summary>
    public double BotSpeedMultiplier { get; set; } = 1.0;
    /// <summary>Where Solitaire scores are saved (JSON, relative to the content root). Empty = memory only.</summary>
    public string? LeaderboardPath { get; set; }
}

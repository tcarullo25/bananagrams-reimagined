namespace TileParty.Server;

public sealed class TilePartyOptions
{
    /// <summary>Allows RoomSettingsDto.TestTiles. Only for automated tests; never enable in production.</summary>
    public bool AllowTestTiles { get; set; }
    public TimeSpan TickInterval { get; set; } = TimeSpan.FromMilliseconds(250);
    public TimeSpan ReconnectGrace { get; set; } = TimeSpan.FromSeconds(60);
    public TimeSpan EmptyRoomLifetime { get; set; } = TimeSpan.FromMinutes(30);
    public TimeSpan MaxRoomLifetime { get; set; } = TimeSpan.FromHours(4);
    /// <summary>Scales CPU thinking/placing pauses. 1 = normal, 0 = instant (tests).</summary>
    public double BotSpeedMultiplier { get; set; } = 1.0;
    /// <summary>Where Solitaire scores are saved (JSON, relative to the content root). Empty = memory only.</summary>
    public string? LeaderboardPath { get; set; }
}

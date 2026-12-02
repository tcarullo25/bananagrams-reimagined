namespace TileParty.Server;

public sealed class TilePartyOptions
{
    /// <summary>Allows RoomSettingsDto.TestTiles. Only for automated tests; never enable in production.</summary>
    public bool AllowTestTiles { get; set; }
    public TimeSpan TickInterval { get; set; } = TimeSpan.FromMilliseconds(250);
    public TimeSpan ReconnectGrace { get; set; } = TimeSpan.FromSeconds(60);
    public TimeSpan EmptyRoomLifetime { get; set; } = TimeSpan.FromMinutes(30);
    public TimeSpan MaxRoomLifetime { get; set; } = TimeSpan.FromHours(4);
}

namespace TileParty.Server.Contracts;

// Mirrored by hand in client/src/lib/contracts.ts. Keep both in sync.
// JSON is camelCase; enums are serialized as strings.

public enum GameModeKind { Solo, Classic }
public enum RoomRole { Player, Host, Spectator }
public enum RoomPhase { Lobby, Playing, Ended }

public sealed record RoomSettingsDto
{
    /// <summary>Null = by player count (Solo: 21).</summary>
    public int? HandSize { get; init; }
    public string TileSet { get; init; } = "Standard";              // Standard | Double
    /// <summary>Tiles left in the pool after dealing (0 up to what's left of the 144). Null = the standard set.</summary>
    public int? PoolSize { get; init; }
    public string DonePenalty { get; init; } = "PartyFreeze";       // PartyFreeze | Strict
    public int FreezeSeconds { get; init; } = 15;
    public bool FamilyFilter { get; init; }
    /// <summary>Shortest allowed word: 2 or 3. Defaults to 3 (2-letter words felt cheap in playtesting).</summary>
    public int MinWordLength { get; init; } = 3;
    /// <summary>Classic only: computer opponents added to the room (0–3).</summary>
    public int CpuOpponents { get; init; }
    public string CpuDifficulty { get; init; } = "Medium";         // Easy | Medium | Hard
    /// <summary>Testing only (TileParty:AllowTestTiles): the exact tiles in the set, e.g. "QUIZZED".</summary>
    public string? TestTiles { get; init; }
}

public sealed record CreateRoomResult(string Code);
public sealed record JoinRoomResult(string PlayerToken, int? PlayerId);

public sealed record TileDto(int Id, string Letter);
public sealed record PlacedTileDto(int Id, string Letter, int X, int Y);
public sealed record CellDto(int X, int Y);
public sealed record TileMoveDto(int TileId, int X, int Y);

public sealed record PlayerDto(int Id, string Name, bool IsVip, bool IsBot, bool Connected, string Status, int RackCount, int GridCount);
public sealed record YouDto(int? PlayerId, RoomRole Role, bool IsVip);

public sealed record GameDto(
    int Round,
    DateTimeOffset StartedAtUtc,
    int PoolCount,
    IReadOnlyList<TileDto>? YourRack,
    IReadOnlyList<PlacedTileDto>? YourGrid,
    int YourGridVersion,
    DateTimeOffset? FrozenUntilUtc);

public sealed record WordDto(string Text, string Direction, IReadOnlyList<CellDto> Cells);
public sealed record TilesRemainingDto(int PlayerId, string Name, int Tiles);
public sealed record LongestWordDto(string Word, int? PlayerId, string? Name);
public sealed record FastestDrawDto(int PlayerId, string Name, double Seconds);

public sealed record RoundResultsDto(
    int Round,
    int? WinnerPlayerId,
    string? WinnerName,
    IReadOnlyList<PlacedTileDto> WinningGrid,
    IReadOnlyList<WordDto> WinningWords,
    IReadOnlyList<TilesRemainingDto> TilesRemaining,
    LongestWordDto? LongestWord,
    FastestDrawDto? FastestDraw,
    double ElapsedSeconds);

public sealed record RoomSnapshotDto(
    string Code,
    GameModeKind Mode,
    RoomPhase Phase,
    RoomSettingsDto Settings,
    YouDto You,
    IReadOnlyList<PlayerDto> Players,
    GameDto? Game,
    RoundResultsDto? Results,
    DateTimeOffset ServerNowUtc);

public sealed record GridChangedDto(int OwnerId, int Version, IReadOnlyList<PlacedTileDto> Tiles);
public sealed record ActionRejectedDto(string ClientActionId, string ReasonCode, IReadOnlyList<string> InvalidWords, bool? IsConnected);
public sealed record PoolEventDto(int ByPlayerId, int PoolCount);
public sealed record PlayerFrozenDto(int PlayerId, DateTimeOffset UntilUtc, IReadOnlyList<string> InvalidWords);

/// <summary>Server → client method names.</summary>
public static class ClientEvents
{
    public const string RoomSnapshot = nameof(RoomSnapshot);
    public const string RoundStarted = nameof(RoundStarted);
    public const string RackChanged = nameof(RackChanged);
    public const string GridChanged = nameof(GridChanged);
    public const string ActionAck = nameof(ActionAck);
    public const string ActionRejected = nameof(ActionRejected);
    public const string DrawHappened = nameof(DrawHappened);
    public const string SwapHappened = nameof(SwapHappened);
    public const string PlayerFrozen = nameof(PlayerFrozen);
    public const string PlayerUnfrozen = nameof(PlayerUnfrozen);
    public const string RoundEnded = nameof(RoundEnded);
    public const string PlayersChanged = nameof(PlayersChanged);
    public const string Kicked = nameof(Kicked);
}

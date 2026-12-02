namespace TileParty.Engine;

/// <summary>
/// Mode-specific rules. Tile movement (place / move / return) is shared and lives in <see cref="Game"/>;
/// modes decide ownership, participants, and the Draw / Swap / Done rules.
/// Each Apply method re-checks its Can method, so callers may call Apply directly.
/// </summary>
public interface IGameMode
{
    string Name { get; }

    /// <summary>Which grid each player builds on.</summary>
    OwnerId OwnerFor(PlayerId player);

    /// <summary>Participants counted for "pool ≥ participants" checks.</summary>
    int ParticipantCount(GameState state);

    ActionResult CanDraw(GameState state, PlayerState player);
    ActionResult ApplyDraw(GameState state, PlayerState player, DateTimeOffset now);

    ActionResult CanSwap(GameState state, PlayerState player, TileId tile);
    ActionResult ApplySwap(GameState state, PlayerState player, TileId tile, DateTimeOffset now);

    ActionResult CanDone(GameState state, PlayerState player);
    ActionResult ApplyDone(GameState state, PlayerState player, DateTimeOffset now);

    void Tick(GameState state, DateTimeOffset now);

    /// <summary>After a player puts rack tiles onto the grid (Co-op refills their rack here).</summary>
    void AfterPlace(GameState state, PlayerState player);
}

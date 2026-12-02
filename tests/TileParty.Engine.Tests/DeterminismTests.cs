using TileParty.Engine;
using static TileParty.Engine.Tests.TestKit;

namespace TileParty.Engine.Tests;

public class DeterminismTests
{
    /// <summary>
    /// Plays a scripted but busy game: the "script" is driven by a second seeded RNG that picks
    /// actions (place, move, return, swap, draw, done) from whatever is legal-looking right now.
    /// </summary>
    private static string Play(ulong gameSeed, ulong scriptSeed, int steps = 400)
    {
        var g = Game.Start(new ClassicMode(), [P(1), P(2), P(3)], new GameSettings(), Words, gameSeed, T0);
        var script = new SeededRandom(scriptSeed);
        var now = T0;
        for (int i = 0; i < steps && g.State.Phase == GamePhase.Playing; i++)
        {
            now = now.AddMilliseconds(250 + script.Next(2000));
            g.Tick(now);
            var player = g.State.Players[script.Next(3)];
            var grid = g.State.GridOf(player);
            var cell = new Cell(script.Next(9) - 4, script.Next(9) - 4);
            switch (script.Next(6))
            {
                case 0 or 1 when player.Rack.Count > 0:
                    g.PlaceTile(player.Id, player.Rack.Tiles[script.Next(player.Rack.Count)].Id, cell, now);
                    break;
                case 2 when grid.Count > 0:
                    g.MoveTile(player.Id, grid.Cells.Values.ElementAt(script.Next(grid.Count)).Id, cell, now);
                    break;
                case 3 when grid.Count > 0:
                    g.ReturnTile(player.Id, grid.Cells.Values.ElementAt(script.Next(grid.Count)).Id, now);
                    break;
                case 4 when player.Rack.Count > 0:
                    g.Swap(player.Id, player.Rack.Tiles[script.Next(player.Rack.Count)].Id, now);
                    break;
                default:
                    g.Draw(player.Id, now);
                    g.Done(player.Id, now);
                    break;
            }
        }
        return g.State.Fingerprint();
    }

    [Fact] // Edge case 15
    public void Same_seed_and_command_sequence_replay_identically()
    {
        Assert.Equal(Play(123, 456), Play(123, 456));
    }

    [Fact]
    public void Different_game_seed_gives_different_state()
    {
        Assert.NotEqual(Play(123, 456), Play(124, 456));
    }

    [Fact]
    public void Tiles_are_conserved_through_a_long_random_game()
    {
        var fp = Play(7, 8, steps: 1000);
        var ids = fp.Split('\n')
            .SelectMany(line => line.StartsWith("pool=") ? line[5..].Split(',', StringSplitOptions.RemoveEmptyEntries)
                : line.Contains(" rack=") ? line[(line.IndexOf(" rack=") + 6)..].Split(',', StringSplitOptions.RemoveEmptyEntries)
                : line.StartsWith('O') ? line.Split(' ').Skip(2).Select(c => c[(c.IndexOf('=') + 1)..]).Where(s => s.Length > 0)
                : [])
            .Select(int.Parse).ToList();
        Assert.Equal(144, ids.Count);
        Assert.Equal(144, ids.Distinct().Count());
    }
}

using System.Text.Json.Serialization;
using System.Threading.Channels;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using TileParty.Server.Contracts;

namespace TileParty.Server.Tests;

public sealed class TestServerFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder.UseSetting("TileParty:AllowTestTiles", "true");
}

/// <summary>End-to-end over real SignalR (in-memory test server).</summary>
public class HubIntegrationTests(TestServerFactory factory) : IClassFixture<TestServerFactory>
{
    private HubConnection Connect() =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(factory.Server.BaseAddress, "hub"), o => o.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler())
            .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
            .Build();

    private static ChannelReader<T> Listen<T>(HubConnection conn, string method)
    {
        var ch = Channel.CreateUnbounded<T>();
        conn.On<T>(method, x => ch.Writer.TryWrite(x));
        return ch.Reader;
    }

    private static async Task<T> Next<T>(ChannelReader<T> reader) =>
        await reader.ReadAsync().AsTask().WaitAsync(TimeSpan.FromSeconds(10));

    [Fact]
    public async Task Health_endpoint_responds()
    {
        var res = await factory.CreateClient().GetStringAsync("/healthz");
        Assert.Equal("ok", res);
    }

    [Fact]
    public async Task Leaderboard_endpoint_responds()
    {
        var res = await factory.CreateClient().GetStringAsync("/api/leaderboard?period=all");
        Assert.Contains("\"period\":\"all\"", res);
    }

    [Fact]
    public async Task A_full_solo_game_over_signalr()
    {
        await using var conn = Connect();
        var started = Listen<RoomSnapshotDto>(conn, ClientEvents.RoundStarted);
        var acks = Listen<string>(conn, ClientEvents.ActionAck);
        var rejections = Listen<ActionRejectedDto>(conn, ClientEvents.ActionRejected);
        var ended = Listen<RoundResultsDto>(conn, ClientEvents.RoundEnded);
        await conn.StartAsync();

        var created = await conn.InvokeAsync<CreateRoomResult>("CreateRoom", GameModeKind.Solo, new RoomSettingsDto { TestTiles = "QUIZZED" });
        var joined = await conn.InvokeAsync<JoinRoomResult>("JoinRoom", created.Code.ToLowerInvariant(), "Maya", RoomRole.Player, null);
        Assert.Equal(1, joined.PlayerId);
        await conn.InvokeAsync("StartRound");

        var rack = (await Next(started)).Game!.YourRack!.ToList();
        await conn.InvokeAsync("Done", "early");
        Assert.Equal("RackNotEmpty", (await Next(rejections)).ReasonCode);

        int x = 0;
        foreach (var ch in "QUIZZED")
        {
            var t = rack.First(r => r.Letter == ch.ToString());
            rack.Remove(t);
            var id = $"place-{x}";
            await conn.InvokeAsync("PlaceTile", id, t.Id, x++, 0);
            Assert.Equal(id, await Next(acks));
        }
        await conn.InvokeAsync("Done", "done");
        var results = await Next(ended);
        Assert.Equal("Maya", results.WinnerName);
        Assert.Equal(["QUIZZED"], results.WinningWords.Select(w => w.Text));
    }

    [Fact]
    public async Task Hub_errors_reach_the_client_as_messages()
    {
        await using var conn = Connect();
        await conn.StartAsync();
        var ex = await Assert.ThrowsAsync<HubException>(() => conn.InvokeAsync<JoinRoomResult>("JoinRoom", "ZZZZ", "Maya", RoomRole.Player, null));
        Assert.Contains("No room with that code", ex.Message);
        ex = await Assert.ThrowsAsync<HubException>(() => conn.InvokeAsync<CreateRoomResult>("CreateRoom", GameModeKind.Solo,
            new RoomSettingsDto { CpuOpponents = 2 }));
        Assert.Contains("CPU opponents need a Classic room", ex.Message);
    }
}

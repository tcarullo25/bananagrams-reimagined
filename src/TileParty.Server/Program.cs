using System.Text.Json.Serialization;
using TileParty.Server;
using TileParty.Server.Dictionary;
using TileParty.Server.Hubs;
using TileParty.Server.Rooms;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<TilePartyOptions>(builder.Configuration.GetSection("TileParty"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<WordListProvider>();
builder.Services.AddSingleton<IRoomPublisher, SignalRRoomPublisher>();
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton<TileParty.Server.Hubs.HubRateLimiter>();
builder.Services.AddHostedService<RoomSweeper>();
builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

var app = builder.Build();

// Load the dictionary at startup, not on the first request.
app.Services.GetRequiredService<WordListProvider>();

// The built React client (client/ → wwwroot/) is served from here in production.
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapHub<GameHub>("/hub");
app.MapGet("/healthz", () => Results.Text("ok"));
app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;

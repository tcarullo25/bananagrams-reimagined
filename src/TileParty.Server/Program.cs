using System.Text.Json.Serialization;
using Microsoft.AspNetCore.ResponseCompression;
using TileParty.Server;
using TileParty.Server.Dictionary;
using TileParty.Server.Hubs;
using TileParty.Server.Leaderboard;
using TileParty.Server.Rooms;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<TilePartyOptions>(builder.Configuration.GetSection("TileParty"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<WordListProvider>();
builder.Services.AddSingleton<IRoomPublisher, SignalRRoomPublisher>();
builder.Services.AddSingleton(LeaderboardStore.FromOptions);
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton<HubRateLimiter>();
builder.Services.AddHostedService<RoomSweeper>();
builder.Services.AddResponseCompression(o =>
{
    o.EnableForHttps = true;
    // .NET serves .js as text/javascript: without it here the 490 KB app bundle went out uncompressed (~150 KB gzipped).
    o.MimeTypes = ["text/plain", "text/html", "text/javascript", "application/javascript", "application/json", "text/css",
        "image/svg+xml", "application/manifest+json"];
});
// The default (fastest) level left the bundle at ~195 KB with Brotli; optimal is ~150 KB, still quick for these sizes.
builder.Services.Configure<BrotliCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Optimal);
builder.Services.Configure<GzipCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Optimal);
builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

var app = builder.Build();

// Load the dictionary at startup, not on the first request.
app.Services.GetRequiredService<WordListProvider>();

app.UseResponseCompression();

// The built React client (client/ → wwwroot/) is served from here in production.
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    // Vite names built files by content hash (assets/index-CJBEyyaE.js), so a phone can keep them; index.html is
    // left to revalidate, so a deploy still reaches everyone.
    OnPrepareResponse = ctx =>
    {
        if (ctx.Context.Request.Path.StartsWithSegments("/assets"))
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    },
});
app.MapHub<GameHub>("/hub");
app.MapGet("/healthz", () => Results.Text("ok"));

// The full word list for Assist (live underlines on phones). ~1.7 MB, ~0.5 MB gzipped, cached a day.
string? wordsText = null;
app.MapGet("/api/words", (WordListProvider words, HttpContext http) =>
{
    wordsText ??= string.Join('\n', words.Standard.AllWords.Order(StringComparer.Ordinal));
    http.Response.Headers.CacheControl = "public, max-age=86400";
    return Results.Text(wordsText, "text/plain");
});
// Theme Race: the themes to pick from (the full word lists arrive with each round).
app.MapGet("/api/themes", (WordListProvider words) =>
    Results.Json(words.Themes.All.Select(t => RoomDtos.ThemeSummary(t, words.Themes.ExamplesFor(t)))));
// Solitaire high scores: ?period=week (default) or all.
app.MapGet("/api/leaderboard", (LeaderboardStore board, string? period) =>
    Results.Json(board.Top(period ?? "week")));
app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;

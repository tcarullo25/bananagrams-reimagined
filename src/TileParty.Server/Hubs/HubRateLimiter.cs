using System.Collections.Concurrent;

namespace TileParty.Server.Hubs;

/// <summary>Token bucket per connection: 20 game actions per second, bursts of 20 (DESIGN.md §11).</summary>
public sealed class HubRateLimiter(TimeProvider time)
{
    public const double PerSecond = 20, Burst = 20;

    private sealed class Bucket(double tokens, long stamp)
    {
        public double Tokens = tokens;
        public long Stamp = stamp;
    }

    private readonly ConcurrentDictionary<string, Bucket> _buckets = new();

    public bool TryTake(string connectionId)
    {
        long now = time.GetTimestamp();
        var b = _buckets.GetOrAdd(connectionId, _ => new Bucket(Burst, now));
        lock (b)
        {
            double elapsed = time.GetElapsedTime(b.Stamp, now).TotalSeconds;
            b.Tokens = Math.Min(Burst, b.Tokens + elapsed * PerSecond);
            b.Stamp = now;
            if (b.Tokens < 1) return false;
            b.Tokens -= 1;
            return true;
        }
    }

    public void Forget(string connectionId) => _buckets.TryRemove(connectionId, out _);
}

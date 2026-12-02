using TileParty.Engine;

namespace TileParty.Engine.Tests;

public class ScaledTileSetTests
{
    [Theory]
    [InlineData(20)] [InlineData(60)] [InlineData(72)] [InlineData(100)] [InlineData(200)] [InlineData(301)]
    public void Scaled_set_has_exactly_the_requested_total(int total) =>
        Assert.Equal(total, TileSetDefinition.Standard.Scaled(total).Total);

    [Fact]
    public void Smaller_sets_never_have_more_of_a_letter_than_the_standard_set()
    {
        for (int total = 1; total <= 144; total++)
        {
            var set = TileSetDefinition.Standard.Scaled(total);
            Assert.All(set.Counts, kv => Assert.True(kv.Value <= TileSetDefinition.Standard.Counts[kv.Key], $"{total}: {kv.Key}"));
        }
        Assert.Equal(2, TileSetDefinition.Standard.Counts['Q']);
    }

    [Fact]
    public void Scaling_to_the_same_size_is_the_standard_set() =>
        Assert.Same(TileSetDefinition.Standard, TileSetDefinition.Standard.Scaled(144));

    [Fact]
    public void Letter_mix_is_preserved()
    {
        var half = TileSetDefinition.Standard.Scaled(72);
        Assert.Equal(9, half.Counts['E']);            // 18 / 2
        Assert.InRange(half.Counts['A'], 6, 7);       // 13 / 2
        var vowels = "AEIOU".Sum(c => half.Counts[c]);
        Assert.InRange(vowels / 72.0, 0.38, 0.45);     // standard is 60/144 ≈ 0.42
    }

    [Fact]
    public void Sets_of_52_or_more_keep_every_letter()
    {
        Assert.All(TileSetDefinition.Standard.Scaled(52).Counts.Values, c => Assert.True(c >= 1));
        Assert.All(TileSetDefinition.Standard.Scaled(60).Counts.Values, c => Assert.True(c >= 1));
    }
}

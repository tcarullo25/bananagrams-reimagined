using TileParty.Engine;

namespace TileParty.Engine.Tests;

public class RealDictionaryTests
{
    private static readonly Lazy<WordList> Enable = new(() =>
        WordList.FromWords(File.ReadLines(Path.Combine(AppContext.BaseDirectory, "data", "enable1.txt"))));

    [Fact]
    public void Enable_list_loads_with_expected_size() => Assert.InRange(Enable.Value.Count, 172_000, 173_000);

    [Theory]
    [InlineData("QAT", true)] [InlineData("QUIZZED", true)] [InlineData("CAT", true)]
    // ENABLE predates QI and ZA. See CLAUDE.md, open decision on a modern two-letter supplement.
    [InlineData("QI", false)] [InlineData("ZA", false)]
    [InlineData("ZOOT", false)] [InlineData("TAC", false)]
    public void Spot_checks(string word, bool expected) => Assert.Equal(expected, Enable.Value.Contains(word));
}

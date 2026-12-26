using Api.Services;

using Shouldly;

namespace UnitTests.Services;

public sealed class TagNamesTests
{
    [Theory]
    [Trait("Spec", "TAG-1")]
    [InlineData("Backend", "Backend")]
    [InlineData("  Back   end\t", "Back end")]
    [InlineData("Back \nend", "Back end")]
    public void Clean_TrimsAndMakesEachRunOfWhitespaceOneSpace(string name, string expected)
    {
        var (clean, error) = TagNames.Clean(name);

        error.ShouldBeNull();
        clean.ShouldBe(expected);
    }

    [Theory]
    [Trait("Spec", "TAG-1")]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \t ")]
    [InlineData("Back\u0007end")]
    public void Clean_RefusesANameThatIsBlankOrHasAControlCharacter(string? name)
    {
        TagNames.Clean(name).Error.ShouldNotBeNull();
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    public void Clean_TakesFortyCharactersAndRefusesFortyOne()
    {
        TagNames.Clean(new string('a', 40)).Error.ShouldBeNull();
        TagNames.Clean(new string('a', 41)).Error.ShouldNotBeNull();

        // Counted once cleaned, so padding around forty characters is no reason to refuse.
        TagNames.Clean($"  {new string('a', 40)}  ").Error.ShouldBeNull();
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    public void Normalize_FoldsCaseBeyondAscii()
    {
        TagNames.Normalize("équipe").ShouldBe(TagNames.Normalize("Équipe"));
        TagNames.Normalize("Backend").ShouldBe(TagNames.Normalize("BACKEND"));
        TagNames.Normalize("Backend").ShouldNotBe(TagNames.Normalize("Back end"));
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    [Trait("Spec", "TAG-2")]
    public void CleanAll_CountsOneTagGivenTwiceOnce_KeepingTheFirstSpelling()
    {
        var (names, error) = TagNames.CleanAll(["Backend", "backend ", "Équipe", "ÉQUIPE"]);

        error.ShouldBeNull();
        names.ShouldBe(["Backend", "Équipe"]);
    }

    [Fact]
    [Trait("Spec", "TAG-2")]
    public void CleanAll_TakesTwentyTagsAndRefusesTwentyOne()
    {
        var twenty = Enumerable.Range(1, 20).Select(i => $"Tag {i}").ToList();

        TagNames.CleanAll(twenty).Error.ShouldBeNull();
        TagNames.CleanAll([.. twenty, "tag 1"]).Error.ShouldBeNull();
        TagNames.CleanAll([.. twenty, "Tag 21"]).Error.ShouldNotBeNull();
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    public void CleanAll_RefusesTheWholeListForOneBadName()
    {
        var (names, error) = TagNames.CleanAll(["Backend", " "]);

        error.ShouldNotBeNull();
        names.ShouldBeEmpty();
    }
}

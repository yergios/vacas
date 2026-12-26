using Api.Dtos;
using Api.Services;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

using Shouldly;

using UnitTests.TestSupport;

namespace UnitTests.Services;

/// <summary>Tags on a profile: made by the first profile saved with a name, shared by
/// every later spelling of it, and gone with their last carrier (docs/decisions/0050).
/// </summary>
public sealed class PersonTagsTests : SqliteTestBase
{
    private readonly PersonService sut;
    private readonly RecordingAuditLog audit = new();

    public PersonTagsTests()
    {
        sut = new PersonService(
            Db,
            new RecordingTeamRegionService(),
            new RegionLabels(NullLogger<RegionLabels>.Instance),
            audit,
            TestAbsenceService.Create(Db),
            NullLogger<PersonService>.Instance);
    }

    private Task<PersonDto> Create(string username, params string[] tags) =>
        sut.CreateAsync(new CreatePersonRequest(username, null, null, username, null, tags), username);

    private Task<PersonDto> SetTags(PersonDto person, params string[] tags) =>
        sut.UpdateAsync(person.Id, new UpdatePersonRequest(person.DisplayName, person.HomeCity, tags), person.Username);

    private List<string> TagNamesStored() =>
        [.. Db.Tags.AsNoTracking().OrderBy(t => t.Id).Select(t => t.Name)];

    [Fact]
    [Trait("Spec", "TAG-3")]
    [Trait("Spec", "TAG-6")]
    public async Task CreateAsync_MakesATagForANewName_AndTheListNamesIt()
    {
        var person = await Create("alice", "Backend", "Ops");

        var all = await sut.GetAllAsync();

        all.Tags.Select(t => t.Name).ShouldBe(["Backend", "Ops"]);
        all.People.Single().TagIds.ShouldBe([.. all.Tags.Select(t => t.Id).Order()]);
        person.TagIds.ShouldBe(all.People.Single().TagIds);
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    [Trait("Spec", "TAG-3")]
    public async Task CreateAsync_NamingATagInAnotherCase_CarriesTheSameTag()
    {
        var alice = await Create("alice", "Équipe");
        var bob = await Create("bob", " ÉQUIPE ");

        TagNamesStored().ShouldBe(["Équipe"]);
        bob.TagIds.ShouldBe(alice.TagIds);
    }

    [Fact]
    [Trait("Spec", "TAG-4")]
    public async Task UpdateAsync_WithoutTags_LeavesThemAsTheyAre()
    {
        var person = await Create("alice", "Backend");

        var updated = await sut.UpdateAsync(person.Id, new UpdatePersonRequest("Renamed", null), "alice");

        updated.TagIds.ShouldBe(person.TagIds);
        TagNamesStored().ShouldBe(["Backend"]);
    }

    [Fact]
    [Trait("Spec", "TAG-3")]
    [Trait("Spec", "TAG-4")]
    public async Task UpdateAsync_WithNoTags_RemovesThem_AndATagNobodyCarriesIsGone()
    {
        var person = await Create("alice", "Backend", "Ops");

        var updated = await SetTags(person);

        updated.TagIds.ShouldBeEmpty();
        TagNamesStored().ShouldBeEmpty();
    }

    [Fact]
    [Trait("Spec", "TAG-3")]
    public async Task UpdateAsync_DroppingATagOthersCarry_KeepsTheTag()
    {
        var alice = await Create("alice", "Backend", "Ops");
        await Create("bob", "Backend");

        await SetTags(alice, "Ops");

        TagNamesStored().ShouldBe(["Backend", "Ops"]);
        Db.PersonTags.Count().ShouldBe(2);
    }

    [Fact]
    [Trait("Spec", "TAG-3")]
    public async Task DeleteAsync_OfTheLastCarrier_DeletesTheTag()
    {
        var alice = await Create("alice", "Backend", "Ops");
        await Create("bob", "Backend");

        await sut.DeleteAsync(alice.Id);

        TagNamesStored().ShouldBe(["Backend"]);
    }

    [Theory]
    [Trait("Spec", "TAG-1")]
    [InlineData(" ")]
    [InlineData("0123456789012345678901234567890123456789x")]
    public async Task CreateAsync_WithAnInvalidName_SavesNothing(string name)
    {
        await Should.ThrowAsync<InvalidInputException>(() => Create("alice", "Backend", name));

        Db.People.Count().ShouldBe(0);
        TagNamesStored().ShouldBeEmpty();
    }

    [Fact]
    [Trait("Spec", "TAG-2")]
    public async Task UpdateAsync_WithMoreThanTwentyTags_ChangesNothing()
    {
        var person = await Create("alice", "Backend");

        await Should.ThrowAsync<InvalidInputException>(
            () => SetTags(person, [.. Enumerable.Range(1, 21).Select(i => $"Tag {i}")]));

        TagNamesStored().ShouldBe(["Backend"]);
    }

    [Fact]
    [Trait("Spec", "AUD-1")]
    public async Task TheAuditEntries_NameTheTags_AndAnUpdateListsOnlyAChange()
    {
        var person = await Create("alice", "Ops", "Backend");
        audit.Entries.Single().Details.ShouldBe("alice; tags Backend, Ops");

        await SetTags(person, "ops", "BACKEND");
        audit.Entries.Count.ShouldBe(1);

        await SetTags(person, "Backend", "Frontend");
        audit.Entries[1].Details.ShouldBe("tags Backend, Ops → Backend, Frontend");

        await SetTags(person);
        audit.Entries[2].Details.ShouldBe("tags Backend, Frontend → none");
    }

    [Fact]
    [Trait("Spec", "PPL-7")]
    public async Task GetPageAsync_FiltersByATag_AndAnUnknownIdMatchesNobody()
    {
        await Create("alice", "Backend");
        await Create("bob", "Ops");
        await Create("carol", "Backend", "Ops");
        var backend = Db.Tags.Single(t => t.Name == "Backend").Id;

        var page = await sut.GetPageAsync(1, 25, null, null, backend, PersonSortColumn.Name, false, null);

        page.People.Select(p => p.Username).ShouldBe(["alice", "carol"]);
        page.Total.ShouldBe(2);
        page.Tags.Select(t => t.Name).ShouldBe(["Backend", "Ops"]);

        var none = await sut.GetPageAsync(1, 25, null, null, 999, PersonSortColumn.Name, false, null);
        none.People.ShouldBeEmpty();
    }
}

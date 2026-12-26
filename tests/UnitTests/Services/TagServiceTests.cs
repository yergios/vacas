using Api.Data.Models;
using Api.Services;

using Microsoft.EntityFrameworkCore;

using Shouldly;

using UnitTests.TestSupport;

namespace UnitTests.Services;

public sealed class TagServiceTests : SqliteTestBase
{
    private readonly TagService sut;
    private readonly RecordingAuditLog audit = new();

    public TagServiceTests()
    {
        sut = new TagService(Db, audit);
    }

    private int AddTag(string name, params string[] carriers)
    {
        var tag = new Tag { Name = name, NormalizedName = TagNames.Normalize(name) };
        foreach (var username in carriers)
        {
            var person = Db.People.SingleOrDefault(p => p.Username == username)
                ?? Db.People.Add(new Person { Username = username, DisplayName = username, CreatedBy = "admin" }).Entity;
            person.Tags.Add(tag);
        }

        Db.Tags.Add(tag);
        Db.SaveChanges();
        return tag.Id;
    }

    [Fact]
    [Trait("Spec", "TAG-5")]
    [Trait("Spec", "AUD-1")]
    public async Task RenameAsync_KeepsTheIdAndWhoCarriesIt_AndIsRecorded()
    {
        var id = AddTag("Bakend", "alice", "bob");

        var renamed = await sut.RenameAsync(id, "  Backend ");

        renamed.Id.ShouldBe(id);
        renamed.Name.ShouldBe("Backend");
        var stored = Db.Tags.AsNoTracking().Single();
        (stored.Name, stored.NormalizedName).ShouldBe(("Backend", "BACKEND"));
        Db.PersonTags.Count(pt => pt.TagId == id).ShouldBe(2);
        audit.Entries.Single().ShouldBe(new RecordingAuditLog.Entry(
            AuditActions.TagRenamed, "Backend", "Bakend → Backend; carried by 2 person(s)"));
    }

    [Fact]
    [Trait("Spec", "TAG-5")]
    public async Task RenameAsync_ToItsOwnNameInAnotherCase_IsARename()
    {
        var id = AddTag("backend", "alice");

        (await sut.RenameAsync(id, "Backend")).Name.ShouldBe("Backend");
    }

    [Fact]
    [Trait("Spec", "TAG-5")]
    public async Task RenameAsync_ToTheNameOfAnotherTag_IsAConflict_AndChangesNothing()
    {
        AddTag("Backend", "alice");
        var ops = AddTag("Ops", "bob");

        await Should.ThrowAsync<ConflictException>(() => sut.RenameAsync(ops, "BACKEND"));

        Db.Tags.AsNoTracking().OrderBy(t => t.Id).Select(t => t.Name).ToList().ShouldBe(["Backend", "Ops"]);
        audit.Entries.ShouldBeEmpty();
    }

    [Fact]
    [Trait("Spec", "TAG-5")]
    public async Task RenameAsync_OfAnUnknownTag_IsNotFound()
    {
        await Should.ThrowAsync<NotFoundException>(() => sut.RenameAsync(999, "Backend"));
    }

    [Theory]
    [Trait("Spec", "TAG-1")]
    [Trait("Spec", "TAG-5")]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("0123456789012345678901234567890123456789x")]
    public async Task RenameAsync_ToAnInvalidName_IsInvalid(string? name)
    {
        var id = AddTag("Backend", "alice");

        await Should.ThrowAsync<InvalidInputException>(() => sut.RenameAsync(id, name));
    }
}

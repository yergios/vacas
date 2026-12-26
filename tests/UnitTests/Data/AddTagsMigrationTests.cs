using Api.Data;
using Api.Data.Models;

using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

using Shouldly;

namespace UnitTests.Data;

/// <summary>The migration that adds tags (docs/decisions/0050), run against a database as
/// the migration before it left one: a person with every column filled in. It only adds
/// tables, so what it must show is that the person is kept whole and the new tables hold
/// the rules the service relies on.</summary>
public sealed class AddTagsMigrationTests : IDisposable
{
    private const string PreviousMigration = "20261215133006_ConvertTimeBasedOtherToPartOfDay";

    private readonly SqliteConnection connection = new("DataSource=:memory:");
    private readonly AppDbContext db;

    public AddTagsMigrationTests()
    {
        connection.Open();
        db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
    }

    public void Dispose()
    {
        db.Dispose();
        connection.Dispose();
    }

    private void MigrateFromThePreviousOne()
    {
        var migrator = db.GetService<IMigrator>();
        migrator.Migrate(PreviousMigration);

        db.Database.ExecuteSqlRaw("""
            INSERT INTO People (Id, Username, FirstName, LastName, DisplayName, HomeCity,
                                CreatedAt, CreatedBy, UpdatedAt, UpdatedBy)
            VALUES (1, 'jdoe', 'Jane', 'Doe', 'Jane D.', 'ES-MD',
                    '2026-04-20 08:15:00', 'admin', '2026-04-21 12:00:00', 'jdoe');
            """);

        migrator.Migrate();
    }

    [Fact]
    [Trait("Spec", "TAG-3")]
    public void Up_KeepsEveryValueOfAPersonAndGivesThemNoTags()
    {
        MigrateFromThePreviousOne();

        var person = db.People.AsNoTracking().Include(p => p.Tags).Single();
        person.Username.ShouldBe("jdoe");
        person.FirstName.ShouldBe("Jane");
        person.LastName.ShouldBe("Doe");
        person.DisplayName.ShouldBe("Jane D.");
        person.HomeCity.ShouldBe("ES-MD");
        person.CreatedAt.ShouldBe(new DateTime(2026, 4, 20, 8, 15, 0, DateTimeKind.Unspecified));
        person.CreatedBy.ShouldBe("admin");
        person.UpdatedAt.ShouldBe(new DateTime(2026, 4, 21, 12, 0, 0, DateTimeKind.Unspecified));
        person.UpdatedBy.ShouldBe("jdoe");
        person.Tags.ShouldBeEmpty();
        db.Tags.Count().ShouldBe(0);
    }

    [Fact]
    [Trait("Spec", "TAG-1")]
    public void Up_RefusesTwoTagsWithOneNormalizedName()
    {
        MigrateFromThePreviousOne();

        db.Tags.Add(new Tag { Name = "Backend", NormalizedName = "BACKEND" });
        db.SaveChanges();
        db.Tags.Add(new Tag { Name = "backend", NormalizedName = "BACKEND" });

        Should.Throw<DbUpdateException>(() => db.SaveChanges());
    }

    // The pairs go with the person, as absences do: deleting a person is the app's
    // erasure (docs/data-protection.md), and the tags they carried are part of them.
    [Fact]
    [Trait("Spec", "TAG-3")]
    public void Up_DeletesAPersonsPairsWithThem()
    {
        MigrateFromThePreviousOne();

        db.Database.ExecuteSqlRaw("""
            INSERT INTO Tags (Id, Name, NormalizedName) VALUES (1, 'Backend', 'BACKEND');
            INSERT INTO PersonTags (PersonId, TagId) VALUES (1, 1);
            DELETE FROM People WHERE Id = 1;
            """);

        db.PersonTags.Count().ShouldBe(0);
    }
}

using Api.Data;
using Api.Data.Models;

using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

using Shouldly;

namespace UnitTests.Data;

/// <summary>The migration that retypes an Other with a time as a PartOfDay
/// (docs/decisions/0033), run against a database as the migration before it left one: a row
/// of every type and shape that existed then, the converted one with every column filled
/// in.</summary>
public sealed class ConvertTimeBasedOtherToPartOfDayMigrationTests : IDisposable
{
    private const string PreviousMigration = "20261122233253_RemoveAbsenceApprovals";

    private readonly SqliteConnection connection = new("DataSource=:memory:");
    private readonly AppDbContext db;

    public ConvertTimeBasedOtherToPartOfDayMigrationTests()
    {
        connection.Open();
        db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
    }

    public void Dispose()
    {
        db.Dispose();
        connection.Dispose();
    }

    private IMigrator MigratedToThePreviousOne()
    {
        var migrator = db.GetService<IMigrator>();
        migrator.Migrate(PreviousMigration);

        // Type as it was stored: 0 Vacation, 1 Other, 2 Appointment.
        db.Database.ExecuteSqlRaw("""
            INSERT INTO People (Id, Username, DisplayName) VALUES (1, 'jdoe', 'Jane Doe');
            INSERT INTO Absences (Id, PersonId, StartDate, EndDate, Type, CreatedBy)
            VALUES (1, 1, '2026-03-02', '2026-03-06', 0, 'jdoe'),
                   (2, 1, '2026-04-06', '2026-04-07', 1, 'jdoe');
            INSERT INTO Absences (Id, PersonId, StartDate, EndDate, Type, Note, StartTime, EndTime,
                                  CreatedAt, CreatedBy, UpdatedAt, UpdatedBy)
            VALUES (3, 1, '2026-05-04', '2026-05-04', 1, 'Errand', '14:00:00', '15:30:00',
                    '2026-04-20 08:15:00', 'jdoe', '2026-04-21 12:00:00', 'jdoe'),
                   (4, 1, '2026-06-01', '2026-06-01', 2, NULL, '09:00:00', '10:00:00',
                    '2026-05-20 08:15:00', 'jdoe', NULL, NULL);
            """);

        return migrator;
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Up_RetypesOnlyAnOtherWithATime()
    {
        MigratedToThePreviousOne().Migrate();

        db.Absences.AsNoTracking().OrderBy(a => a.Id).Select(a => a.Type).ToList()
            .ShouldBe([AbsenceType.Vacation, AbsenceType.Other, AbsenceType.PartOfDay, AbsenceType.PartOfDay]);
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Up_KeepsEveryOtherValueOfTheConvertedAbsence()
    {
        MigratedToThePreviousOne().Migrate();

        var converted = db.Absences.AsNoTracking().Single(a => a.Id == 3);
        converted.PersonId.ShouldBe(1);
        converted.StartDate.ShouldBe(new DateOnly(2026, 5, 4));
        converted.EndDate.ShouldBe(new DateOnly(2026, 5, 4));
        converted.Note.ShouldBe("Errand");
        converted.StartTime.ShouldBe(new TimeOnly(14, 0));
        converted.EndTime.ShouldBe(new TimeOnly(15, 30));
        converted.CreatedAt.ShouldBe(new DateTime(2026, 4, 20, 8, 15, 0, DateTimeKind.Unspecified));
        converted.CreatedBy.ShouldBe("jdoe");
        converted.UpdatedAt.ShouldBe(new DateTime(2026, 4, 21, 12, 0, 0, DateTimeKind.Unspecified));
        converted.UpdatedBy.ShouldBe("jdoe");
    }

    // The conversion is not an action anyone took, so it leaves the audit log as it was.
    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Up_WritesNoAuditEntry()
    {
        MigratedToThePreviousOne().Migrate();

        db.AuditEntries.Count().ShouldBe(0);
    }
}

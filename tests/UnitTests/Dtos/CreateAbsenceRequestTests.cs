using System.ComponentModel.DataAnnotations;
using System.Globalization;

using Api.Data.Models;
using Api.Dtos;

using Shouldly;

namespace UnitTests.Dtos;

public sealed class CreateAbsenceRequestTests
{
    private static List<ValidationResult> Validate(CreateAbsenceRequest request)
    {
        var errors = new List<ValidationResult>();
        Validator.TryValidateObject(request, new ValidationContext(request), errors, validateAllProperties: true);
        return errors;
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_WellFormedPartOfDay_HasNoErrors()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 20), AbsenceType.PartOfDay, null,
            new TimeOnly(9, 0), new TimeOnly(10, 0));

        Validate(request).ShouldBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_VacationWithStartTimeSet_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 24), AbsenceType.Vacation, null,
            new TimeOnly(9, 0), null);

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_PartOfDayMissingStartTime_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 20), AbsenceType.PartOfDay, null,
            null, new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_PartOfDayEndTimeNotAfterStartTime_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 20), AbsenceType.PartOfDay, null,
            new TimeOnly(10, 0), new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_PartOfDaySpanningMoreThanOneDay_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 21), AbsenceType.PartOfDay, null,
            new TimeOnly(9, 0), new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_WholeDayOther_HasNoErrors()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 24), AbsenceType.Other, null);

        Validate(request).ShouldBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_OtherWithBothTimes_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 20), AbsenceType.Other, null,
            new TimeOnly(9, 0), new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_OtherWithOnlyStartTimeSupplied_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 20), AbsenceType.Other, null,
            new TimeOnly(9, 0), null);

        Validate(request).ShouldNotBeEmpty();
    }

    [Fact]
    [Trait("Spec", "ABS-2")]
    public void Validate_OtherWithTimesSpanningMoreThanOneDay_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 21), AbsenceType.Other, null,
            new TimeOnly(9, 0), new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    // 2026-08-22 and 2026-08-23 are a Saturday and a Sunday.
    [Theory]
    [Trait("Spec", "ABS-13")]
    [InlineData("2026-08-22", "2026-08-24", "StartDate")]
    [InlineData("2026-08-20", "2026-08-23", "EndDate")]
    public void Validate_WholeDayStartingOrEndingOnAWeekend_NamesThatDate(string start, string end, string field)
    {
        var request = new CreateAbsenceRequest(
            DateOnly.Parse(start, CultureInfo.InvariantCulture), DateOnly.Parse(end, CultureInfo.InvariantCulture),
            AbsenceType.Vacation, null);

        Validate(request).ShouldContain(e => e.MemberNames.Contains(field));
    }

    [Fact]
    [Trait("Spec", "ABS-13")]
    public void Validate_PartOfDayOnASunday_HasAnError()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 23), new DateOnly(2026, 8, 23), AbsenceType.PartOfDay, null,
            new TimeOnly(9, 0), new TimeOnly(10, 0));

        Validate(request).ShouldNotBeEmpty();
    }

    // A week's leave is one absence: its weekend is inside it, unpainted (UI-2).
    [Fact]
    [Trait("Spec", "ABS-13")]
    public void Validate_VacationSpanningAWeekend_HasNoErrors()
    {
        var request = new CreateAbsenceRequest(
            new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 25), AbsenceType.Vacation, null);

        Validate(request).ShouldBeEmpty();
    }
}

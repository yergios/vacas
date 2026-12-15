using Api.Data.Models;

using Shouldly;

namespace UnitTests.Data;

public sealed class AbsenceTypeTests
{
    // A type is visible to the whole team, so one naming a health reason would publish
    // health data (docs/decisions/0007). Adding a type is meant to fail here and be decided.
    [Fact]
    [Trait("Spec", "ABS-1")]
    public void AbsenceType_IsExactlyVacationPartOfDayAndOther()
    {
        Enum.GetNames<AbsenceType>().ShouldBe(["Vacation", "Other", "PartOfDay"], ignoreOrder: true);
    }

    // The column stores the integer, and PartOfDay is Appointment renamed in place
    // (docs/decisions/0033): reordering the members would retype every stored row.
    [Fact]
    [Trait("Spec", "ABS-1")]
    public void AbsenceType_KeepsTheIntegersItIsStoredAs()
    {
        ((int)AbsenceType.Vacation).ShouldBe(0);
        ((int)AbsenceType.Other).ShouldBe(1);
        ((int)AbsenceType.PartOfDay).ShouldBe(2);
    }
}

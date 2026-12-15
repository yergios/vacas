using System.ComponentModel.DataAnnotations;

using Api.Data.Models;

namespace Api.Dtos;

public sealed record CreateAbsenceRequest(
    [Required] DateOnly StartDate,
    [Required] DateOnly EndDate,
    [Required] AbsenceType Type,
    [MaxLength(500)] string? Note,
    // Not [Required] here since they're legitimately null for a whole-day absence.
    // Whether they're required or forbidden depends on Type, so that's enforced in
    // Validate() below instead.
    TimeOnly? StartTime = null,
    TimeOnly? EndTime = null
) : IValidatableObject
{
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (EndDate < StartDate)
            yield return new ValidationResult(
                "EndDate cannot be before StartDate.",
                [nameof(EndDate)]);

        // PartOfDay is the one time-based type; Vacation and Other are whole days only, so
        // part of a day is recorded one way (docs/decisions/0033).
        if (Type == AbsenceType.PartOfDay)
        {
            if (StartDate != EndDate)
                yield return new ValidationResult(
                    "A time-based absence is a single day: StartDate and EndDate must match.",
                    [nameof(EndDate)]);

            if (StartTime is null || EndTime is null)
                yield return new ValidationResult(
                    "StartTime and EndTime are required for a time-based absence.",
                    [nameof(StartTime), nameof(EndTime)]);
            else if (EndTime <= StartTime)
                yield return new ValidationResult(
                    "EndTime must be after StartTime.",
                    [nameof(EndTime)]);
        }
        else if (StartTime is not null || EndTime is not null)
        {
            yield return new ValidationResult(
                "StartTime and EndTime only apply to a PartOfDay absence.",
                [nameof(StartTime), nameof(EndTime)]);
        }
    }
}

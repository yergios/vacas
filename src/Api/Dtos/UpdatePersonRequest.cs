using System.ComponentModel.DataAnnotations;

namespace Api.Dtos;

/// <summary><paramref name="Tags"/> by name, checked by TagNames (TAG-1, TAG-2) rather than
/// by attributes, since a name's rules need cleaning before they can be judged. Null leaves
/// the tags as they are, so a tab still open on a build from before tags cannot wipe them
/// by saving; an empty list removes them all (TAG-4).</summary>
public sealed record UpdatePersonRequest(
    [MaxLength(100)] string? DisplayName,
    [RegularExpression(ValidationPatterns.RegionCode)] string? HomeCity, // Format according to ISO 3166-2, e.g. "ES-MD"
    IReadOnlyList<string>? Tags = null
);

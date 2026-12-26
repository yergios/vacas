namespace Api.Dtos;

/// <summary>The team, display names for every region it occupies plus the countries
/// those regions sit in, and every tag, by name. The labels and the tags travel with the
/// people rather than with /api/config because both sets follow who is on the team: config
/// is cached until a redeploy, so a label put there would go stale the moment somebody
/// moved.</summary>
public sealed record PeopleResponse(
    IReadOnlyList<PersonDto> People,
    IReadOnlyDictionary<string, string> RegionLabels,
    IReadOnlyList<TagDto> Tags);

/// <summary><paramref name="Total"/> is the whole team, not this page, so the admin page
/// can show a page count without fetching everyone just to learn its size - same shape as
/// AuditEntriesResponse. <paramref name="Tags"/> is every tag, as on PeopleResponse, so the
/// page can name its people's tags and offer them as a filter without a second read.
/// </summary>
public sealed record PeoplePageResponse(IReadOnlyList<PersonDto> People, int Total, IReadOnlyList<TagDto> Tags);

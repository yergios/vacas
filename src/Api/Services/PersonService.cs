using System.ComponentModel.DataAnnotations;
using System.Data;

using Api.Data;
using Api.Data.Models;
using Api.Dtos;
using Api.Interfaces;

using Microsoft.EntityFrameworkCore;

namespace Api.Services;

public sealed class PersonService(
    AppDbContext db,
    ITeamRegionService teamRegions,
    RegionLabels regionLabels,
    IAuditLog audit,
    IAbsenceService absenceService,
    ILogger<PersonService> logger) : IPersonService
{
    // What a person was, for a log entry that still reads sensibly once they are gone.
    // Their tags are named as their region is (AUD-1).
    private static string Describe(Person person)
    {
        var description = person.HomeCity is null ? person.Username : $"{person.Username}, {person.HomeCity}";
        return person.Tags.Count == 0 ? description : $"{description}; tags {TagList(person.Tags)}";
    }

    private static string TagList(IEnumerable<Tag> tags)
    {
        var names = tags.Select(t => t.Name).Order(StringComparer.InvariantCultureIgnoreCase).ToList();
        return names.Count == 0 ? "none" : string.Join(", ", names);
    }

    private static IReadOnlyList<int> TagIdsOf(Person person) => [.. person.Tags.Select(t => t.Id).Order()];

    /// <summary>The names a request gave, cleaned, or a 400 saying what is wrong with them.
    /// </summary>
    private static IReadOnlyList<string> CleanTags(IReadOnlyList<string> names)
    {
        var (clean, error) = TagNames.CleanAll(names);
        return error is null ? clean : throw new InvalidInputException(error);
    }

    // The tags for these clean names: the existing one for a name equal to its own
    // (TAG-1), and a new one, added to the context, for any other. Run inside the write
    // transaction, so two saves naming one new tag at once cannot both make it.
    private async Task<List<Tag>> ResolveTagsAsync(IReadOnlyList<string> names, CancellationToken ct)
    {
        if (names.Count == 0) return [];

        var normalized = names.Select(TagNames.Normalize).ToList();
        var existing = await db.Tags.Where(t => normalized.Contains(t.NormalizedName)).ToListAsync(ct);
        var byNormalized = existing.ToDictionary(t => t.NormalizedName, StringComparer.Ordinal);

        var resolved = new List<Tag>(names.Count);
        foreach (var name in names)
        {
            var key = TagNames.Normalize(name);
            if (!byNormalized.TryGetValue(key, out var tag))
            {
                tag = new Tag { Name = name, NormalizedName = key };
                db.Tags.Add(tag);
                byNormalized[key] = tag;
            }

            resolved.Add(tag);
        }

        return resolved;
    }

    // Tags follow the people who carry them (TAG-3): one nobody carries any more is gone.
    // Every such tag rather than only the ones this change touched, so a tag left behind
    // by anything else is swept by the next save. Not audited, like region pruning (AUD-5).
    private async Task PruneUncarriedTagsAsync(CancellationToken ct)
    {
        var pruned = await db.Tags
            .Where(t => !db.PersonTags.Any(pt => pt.TagId == t.Id))
            .ExecuteDeleteAsync(ct);

        if (pruned > 0)
            logger.LogInformation("Removed {Count} tag(s): no one carries them any more.", pruned);
    }

    // Each person's tag ids, ascending, for the people asked about or for everyone.
    private async Task<Dictionary<int, IReadOnlyList<int>>> TagIdsByPersonAsync(
        IReadOnlyCollection<int>? personIds, CancellationToken ct)
    {
        var pairs = personIds is null
            ? db.PersonTags
            : db.PersonTags.Where(pt => personIds.Contains(pt.PersonId));

        var rows = await pairs.AsNoTracking().ToListAsync(ct);
        return rows
            .GroupBy(pt => pt.PersonId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<int>)[.. g.Select(pt => pt.TagId).Order()]);
    }

    private async Task<IReadOnlyList<TagDto>> AllTagsAsync(CancellationToken ct)
    {
        var tags = await db.Tags.AsNoTracking().ToListAsync(ct);
        return [.. tags
            .OrderBy(t => t.Name, StringComparer.InvariantCultureIgnoreCase)
            .ThenBy(t => t.Id)
            .Select(TagDto.FromEntity)];
    }

    private static IReadOnlyList<PersonDto> ToDtos(
        IEnumerable<Person> people, Dictionary<int, IReadOnlyList<int>> tagIds) =>
        [.. people.Select(p => PersonDto.FromEntity(p, tagIds.GetValueOrDefault(p.Id, [])))];

    public async Task<PersonDto> ToDtoAsync(Person person, CancellationToken ct = default)
    {
        var tagIds = await TagIdsByPersonAsync([person.Id], ct);
        return PersonDto.FromEntity(person, tagIds.GetValueOrDefault(person.Id, []));
    }

    public async Task<PersonDto> CreateAsync(
        CreatePersonRequest request, string actorUsername, CancellationToken ct = default)
    {
        if (await db.People.AnyAsync(p => p.Username == request.Username, ct))
            throw new ConflictException("A person already exists for this account.");

        var tagNames = CleanTags(request.Tags ?? []);

        var person = new Person
        {
            Username = request.Username,
            FirstName = request.FirstName,
            LastName = request.LastName,
            DisplayName = request.DisplayName,
            HomeCity = request.HomeCity,
            CreatedAt = DateTime.UtcNow,
            CreatedBy = actorUsername,
        };

        // Serializable: SQLite takes the write lock the instant this transaction opens, so
        // the tags resolved here are still the tags when the person is written with them.
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            foreach (var tag in await ResolveTagsAsync(tagNames, ct))
                person.Tags.Add(tag);

            db.People.Add(person);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        await audit.RecordAsync(AuditActions.PersonCreated, person.DisplayName, Describe(person), ct);

        // Somewhere new to the team brings its holidays in with it.
        await teamRegions.EnsureSyncedAsync(person.HomeCity, ct);

        return PersonDto.FromEntity(person, TagIdsOf(person));
    }

    public async Task<PeopleResponse> GetAllAsync(CancellationToken ct = default)
    {
        var people = await db.People.OrderBy(p => p.DisplayName ?? p.Username).ToListAsync(ct);

        // Countries as well as regions, so the region filter can group "CH-ZH" and "CH-BE"
        // under Switzerland and offer the country itself as "everyone in it".
        var labels = new Dictionary<string, string>(StringComparer.Ordinal);

        foreach (var region in await teamRegions.InUseAsync(ct))
        {
            labels[region] = regionLabels.For(region);

            var country = RegionCode.CountryOf(region);
            labels[country] = regionLabels.For(country);
        }

        var tagIds = await TagIdsByPersonAsync(null, ct);
        return new(ToDtos(people, tagIds), labels, await AllTagsAsync(ct));
    }

    public async Task<PeoplePageResponse> GetPageAsync(
        int page,
        int pageSize,
        string? search,
        IReadOnlyList<string>? regions,
        int? tag,
        string sortBy,
        bool descending,
        int? statsYear,
        CancellationToken ct = default)
    {
        var query = db.People.AsQueryable();

        // An id no tag has matches nobody, as a region nobody is in does (PPL-7).
        if (tag is not null)
            query = query.Where(p => db.PersonTags.Any(pt => pt.PersonId == p.Id && pt.TagId == tag));

        // DisplayName ?? Username, matching how names are displayed and sorted everywhere
        // else: DisplayName can legitimately be null, and LIKE against NULL matches
        // nothing, which would make such a person unfindable by search.
        if (!string.IsNullOrWhiteSpace(search))
            query = query.Where(p =>
                EF.Functions.Like(p.DisplayName ?? p.Username, SqlLikePattern.Contains(search), SqlLikePattern.EscapeChar));

        if (regions is { Count: > 0 })
        {
            // Same "a country also matches its own subdivisions" rule as the home page's
            // region filter (HomeView.vue's matchesRegionFilter) - inlined rather than
            // RegionCode.BelongsTo() so EF can translate it into SQL, same as
            // TeamRegionService.PruneIfUnusedAsync does for the same reason. CA1310 assumes
            // this StartsWith runs under the current culture; it is translated to SQL instead.
#pragma warning disable CA1310
            query = query.Where(p =>
                p.HomeCity != null
                && regions.Any(r => p.HomeCity == r || p.HomeCity.StartsWith(r + RegionCode.Separator)));
#pragma warning restore CA1310
        }

        if (PersonSortColumn.StatsColumns.Contains(sortBy))
            return await GetStatsSortedPageAsync(query, page, pageSize, sortBy, descending, statsYear, ct);

        // Id is the final tiebreaker on every branch, not just Username's (which needs
        // none - it's unique): DisplayName carries no such constraint, so two people can
        // share one, and an ambiguous sort would repeat or skip rows between pages, same
        // reasoning as AuditLog.ReadAsync's own sort switch.
        query = (sortBy, descending) switch
        {
            (PersonSortColumn.Username, false) => query.OrderBy(p => p.Username),
            (PersonSortColumn.Username, true) => query.OrderByDescending(p => p.Username),
            (PersonSortColumn.HomeCity, false) => query.OrderBy(p => p.HomeCity)
                .ThenBy(p => p.DisplayName ?? p.Username)
                .ThenBy(p => p.Id),
            (PersonSortColumn.HomeCity, true) => query.OrderByDescending(p => p.HomeCity)
                .ThenBy(p => p.DisplayName ?? p.Username)
                .ThenByDescending(p => p.Id),
            (_, false) => query.OrderBy(p => p.DisplayName ?? p.Username).ThenBy(p => p.Id),
            (_, true) => query.OrderByDescending(p => p.DisplayName ?? p.Username).ThenByDescending(p => p.Id),
        };

        var total = await query.CountAsync(ct);
        var people = await query.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);

        return await PageResponseAsync(people, total, ct);
    }

    // Vacation/other totals aren't database columns - they're a per-year, day-by-day
    // computation over each person's absences (see AbsenceService.GetAllStatsAsync) - so
    // sorting by one means pulling the filtered set into memory to join against it, rather
    // than an ORDER BY the database can do on its own. Same cost the admin reports view
    // already pays every time it loads a year of stats; this only pays it when someone
    // actually asks to sort by one of these columns.
    private async Task<PeoplePageResponse> GetStatsSortedPageAsync(
        IQueryable<Person> query,
        int page,
        int pageSize,
        string sortBy,
        bool descending,
        int? statsYear,
        CancellationToken ct)
    {
        var people = await query.ToListAsync(ct);
        var statsByPersonId = (await absenceService.GetAllStatsAsync(statsYear ?? DateTime.UtcNow.Year, ct))
            .Stats.ToDictionary(s => s.PersonId);

        int StatFor(Person person)
        {
            if (!statsByPersonId.TryGetValue(person.Id, out var stats)) return 0;
            return sortBy switch
            {
                PersonSortColumn.Vacation => stats.VacationDays,
                _ => stats.OtherDays,
            };
        }

        var ordered = descending
            ? people.OrderByDescending(StatFor)
                .ThenBy(p => p.DisplayName ?? p.Username)
                .ThenByDescending(p => p.Id)
            : people.OrderBy(StatFor).ThenBy(p => p.DisplayName ?? p.Username).ThenBy(p => p.Id);

        var pageOfPeople = ordered.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return await PageResponseAsync(pageOfPeople, people.Count, ct);
    }

    private async Task<PeoplePageResponse> PageResponseAsync(List<Person> page, int total, CancellationToken ct)
    {
        var tagIds = await TagIdsByPersonAsync([.. page.Select(p => p.Id)], ct);
        return new(ToDtos(page, tagIds), total, await AllTagsAsync(ct));
    }

    public async Task DeleteAsync(int personId, CancellationToken ct = default)
    {
        var person = await db.People.Include(p => p.Tags).SingleOrDefaultAsync(p => p.Id == personId, ct)
            ?? throw new NotFoundException($"Person {personId} not found.");

        var vacated = person.HomeCity;

        // Counted before the cascade takes them, since the whole point of the entry is
        // that there is nothing left to count afterwards.
        var absences = await db.Absences.CountAsync(a => a.PersonId == personId, ct);

        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            db.People.Remove(person);
            await db.SaveChangesAsync(ct);
            await PruneUncarriedTagsAsync(ct);
            await transaction.CommitAsync(ct);
        }

        await audit.RecordAsync(
            AuditActions.PersonDeleted,
            person.DisplayName,
            $"{Describe(person)}; {absences} absence(s) deleted with them",
            ct);

        // After the delete, so "is anyone still there" is answered by the database rather
        // than by counting this person out by hand.
        await teamRegions.PruneIfUnusedAsync(vacated, ct);
    }

    public async Task<PersonDto> UpdateAsync(
        int personId,
        UpdatePersonRequest request,
        string actorUsername,
        CancellationToken ct = default)
    {
        var person = await db.People.Include(p => p.Tags).SingleOrDefaultAsync(p => p.Id == personId, ct)
            ?? throw new NotFoundException($"Person {personId} not found.");

        var tagNames = request.Tags is null ? null : CleanTags(request.Tags);
        var vacated = person.HomeCity;

        // Captured before the assignments below overwrite them. Nothing is logged when
        // nothing moved, so a no-op save doesn't pad the log.
        var changes = new List<string>();
        if (person.DisplayName != request.DisplayName)
            changes.Add($"name {person.DisplayName} → {request.DisplayName}");
        if (!string.Equals(person.HomeCity, request.HomeCity, StringComparison.Ordinal))
            changes.Add($"region {person.HomeCity ?? "none"} → {request.HomeCity ?? "none"}");

        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            if (tagNames is not null)
            {
                var tags = await ResolveTagsAsync(tagNames, ct);
                var before = TagList(person.Tags);
                var after = TagList(tags);
                if (before != after)
                    changes.Add($"tags {before} → {after}");

                person.Tags.Clear();
                foreach (var tag in tags)
                    person.Tags.Add(tag);
            }

            person.DisplayName = request.DisplayName;
            person.HomeCity = request.HomeCity;
            person.UpdatedAt = DateTime.UtcNow;
            person.UpdatedBy = actorUsername;
            await db.SaveChangesAsync(ct);
            await PruneUncarriedTagsAsync(ct);
            await transaction.CommitAsync(ct);
        }

        if (changes.Count > 0)
            await audit.RecordAsync(
                AuditActions.PersonUpdated, person.DisplayName, string.Join("; ", changes), ct);

        // Moving is both halves at once: the new region may be new to the team, and the
        // old one may have just lost its last occupant.
        if (!string.Equals(vacated, person.HomeCity, StringComparison.Ordinal))
        {
            await teamRegions.EnsureSyncedAsync(person.HomeCity, ct);
            await teamRegions.PruneIfUnusedAsync(vacated, ct);
        }

        return PersonDto.FromEntity(person, TagIdsOf(person));
    }

    // Column headers, normalized to letters and digits only and upper-cased, so
    // "Home City", "home_city" and "homeCity" all land on the same column.
    private const string UsernameColumn = "USERNAME";
    private const string FirstNameColumn = "FIRSTNAME";
    private const string LastNameColumn = "LASTNAME";
    private const string DisplayNameColumn = "DISPLAYNAME";
    private const string HomeCityColumn = "HOMECITY";
    private const string TagsColumn = "TAGS";

    // A cell's tags: names separated by ';', since ',' already separates the cells. An
    // empty part, as "a;;b" or a trailing ';' leaves, is no tag rather than a bad one.
    private const char TagSeparator = ';';

    private static string NormalizeColumn(string header) =>
        new string([.. header.Where(char.IsLetterOrDigit)]).ToUpperInvariant();

    public async Task<ImportPeopleResponse> ImportAsync(
        string csv, string actorUsername, CancellationToken ct = default)
    {
        var rows = Csv.Parse(csv);
        if (rows.Count == 0)
            throw new InvalidInputException("The file is empty.");

        var columns = rows[0]
            .Select((header, index) => (Name: NormalizeColumn(header), Index: index))
            .Where(c => c.Name.Length > 0)
            .GroupBy(c => c.Name)
            .ToDictionary(g => g.Key, g => g.First().Index, StringComparer.Ordinal);

        if (!columns.ContainsKey(UsernameColumn))
            throw new InvalidInputException(
                $"The first line must be a header row including a 'username' column. Found: {string.Join(", ", rows[0])}");

        // Everything is decided in memory against these, then written once at the end.
        var takenUsernames = (await db.People.Select(p => p.Username).ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var created = new List<string>();
        var newPeople = new List<(Person Person, IReadOnlyList<string> Tags)>();
        var skipped = new List<ImportPersonIssue>();
        var failed = new List<ImportPersonIssue>();
        // Deduplicated up front: an import of fifty people from three offices should cost
        // three syncs, not fifty.
        var arrivedIn = new HashSet<string>(StringComparer.Ordinal);

        for (var i = 1; i < rows.Count; i++)
        {
            var row = rows[i];
            var line = i + 1; // 1-based, header included, so it matches the file
            var username = Field(row, columns, UsernameColumn);

            if (username.Length == 0)
            {
                failed.Add(new ImportPersonIssue(line, "", "No username."));
                continue;
            }

            if (!takenUsernames.Add(username))
            {
                skipped.Add(new ImportPersonIssue(
                    line, username, "Already imported, or already exists in the app."));
                continue;
            }

            var firstName = Field(row, columns, FirstNameColumn);
            var lastName = Field(row, columns, LastNameColumn);
            var displayName = Field(row, columns, DisplayNameColumn);
            if (displayName.Length == 0)
                displayName = string.Join(" ", new[] { firstName, lastName }.Where(n => n.Length > 0));
            if (displayName.Length == 0)
                displayName = username;

            var (tags, tagError) = TagNames.CleanAll(
                Field(row, columns, TagsColumn).Split(TagSeparator, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries));
            if (tagError is not null)
            {
                failed.Add(new ImportPersonIssue(line, username, tagError));
                continue;
            }

            // Blank optional columns become null: an empty string would fail the region
            // code pattern, where absent is perfectly valid.
            var request = new CreatePersonRequest(
                username,
                NullIfEmpty(firstName),
                NullIfEmpty(lastName),
                displayName,
                NullIfEmpty(Field(row, columns, HomeCityColumn)),
                tags);

            // The same annotations the API validates a single POST against, so an import
            // can't sneak in anything the endpoint would have rejected.
            var errors = new List<ValidationResult>();
            if (!Validator.TryValidateObject(request, new ValidationContext(request), errors, validateAllProperties: true))
            {
                failed.Add(new ImportPersonIssue(line, username,
                    string.Join(" ", errors.Select(e => e.ErrorMessage))));
                continue;
            }

            newPeople.Add((new Person
            {
                Username = request.Username,
                FirstName = request.FirstName,
                LastName = request.LastName,
                DisplayName = request.DisplayName,
                HomeCity = request.HomeCity,
                CreatedAt = DateTime.UtcNow,
                CreatedBy = actorUsername,
            }, tags));

            created.Add(username);

            if (request.HomeCity is not null)
                arrivedIn.Add(request.HomeCity);
        }

        // Every row's tags resolved at once, so a new tag that several rows name, in any
        // spelling, is made once (TAG-1, TAG-3).
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var allNames = TagNames.Distinct(newPeople.SelectMany(p => p.Tags));
            var byNormalized = (await ResolveTagsAsync(allNames, ct))
                .ToDictionary(t => t.NormalizedName, StringComparer.Ordinal);

            foreach (var (person, tags) in newPeople)
            {
                foreach (var name in tags)
                    person.Tags.Add(byNormalized[TagNames.Normalize(name)]);
                db.People.Add(person);
            }

            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        // One entry for the file rather than one per row: the individual people are on the
        // people list, and what an import is worth knowing about later is that it happened,
        // by whom, and how much of it landed.
        await audit.RecordAsync(
            AuditActions.PeopleImported,
            $"{created.Count} person(s) imported",
            $"{created.Count} created, {skipped.Count} skipped, {failed.Count} failed",
            ct);

        foreach (var region in arrivedIn)
            await teamRegions.EnsureSyncedAsync(region, ct);

        return new ImportPeopleResponse(created, skipped, failed);
    }

    private static string Field(string[] row, Dictionary<string, int> columns, string column) =>
        columns.TryGetValue(column, out var index) && index < row.Length
            ? row[index].Trim()
            : "";

    private static string? NullIfEmpty(string value) => value.Length == 0 ? null : value;
}

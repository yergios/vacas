using System.Data;

using Api.Data;
using Api.Data.Models;
using Api.Dtos;
using Api.Interfaces;

using Microsoft.EntityFrameworkCore;

namespace Api.Services;

/// <summary>What is done to a tag itself rather than to a profile. There is no create or
/// delete here: tags follow the people who carry them (TAG-3), which PersonService keeps.
/// </summary>
public sealed class TagService(AppDbContext db, IAuditLog audit) : ITagService
{
    public async Task<TagDto> RenameAsync(int tagId, string? name, CancellationToken ct = default)
    {
        var (clean, error) = TagNames.Clean(name);
        if (error is not null)
            throw new InvalidInputException(error);

        var normalized = TagNames.Normalize(clean);
        string previous;
        int carriers;

        // Serializable, as PersonService's saves are: SQLite takes the write lock as this
        // opens, so no profile can make a tag of the new name between the check and the
        // rename.
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var tag = await db.Tags.FindAsync([tagId], ct)
                ?? throw new NotFoundException($"Tag {tagId} not found.");

            if (await db.Tags.AnyAsync(t => t.NormalizedName == normalized && t.Id != tagId, ct))
                throw new ConflictException($"A tag named \"{clean}\" already exists.");

            previous = tag.Name;
            carriers = await db.PersonTags.CountAsync(pt => pt.TagId == tagId, ct);

            // A rename to the same name in another case is a rename too: the name as
            // shown is what it is for.
            tag.Name = clean;
            tag.NormalizedName = normalized;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        if (previous != clean)
            await audit.RecordAsync(
                AuditActions.TagRenamed, clean, $"{previous} → {clean}; carried by {carriers} person(s)", ct);

        return new TagDto(tagId, clean);
    }
}

using Api.Dtos;

namespace Api.Interfaces;

public interface ITagService
{
    /// <summary>Renames a tag by TagNames' rules, keeping its id and who carries it
    /// (TAG-5). A name another tag has is a conflict; tags are not merged.</summary>
    Task<TagDto> RenameAsync(int tagId, string? name, CancellationToken ct = default);
}

using Api.Data.Models;

namespace Api.Dtos;

public sealed record TagDto(int Id, string Name)
{
    public static TagDto FromEntity(Tag tag) => new(tag.Id, tag.Name);
}

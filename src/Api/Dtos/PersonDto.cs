using Api.Data.Models;

namespace Api.Dtos;

/// <summary><paramref name="TagIds"/> ascending, naming entries of the tags list that
/// comes with the people, so a tag's name travels once rather than once per carrier.
/// </summary>
public sealed record PersonDto(
    int Id,
    string Username,
    string? DisplayName,
    string? HomeCity,
    IReadOnlyList<int> TagIds)
{
    public static PersonDto FromEntity(Person person, IReadOnlyList<int> tagIds) => new(
        person.Id,
        person.Username,
        person.DisplayName,
        person.HomeCity,
        tagIds);
}

namespace Api.Data.Models;

/// <summary>A name people carry, any number of them each. A tag exists only while somebody
/// carries it: it is made by the first profile saved with its name and deleted with its
/// last carrier (TAG-3, docs/decisions/0050).</summary>
public sealed class Tag
{
    public int Id { get; set; }

    // As first saved, which is how it is shown.
    public required string Name { get; set; }

    // TagNames.Normalize of Name, unique. A column of its own because SQLite's NOCASE
    // folds ASCII only, so "équipe" and "Équipe" would otherwise be two tags.
    public required string NormalizedName { get; set; }
}

/// <summary>A person carrying a tag. An entity of its own rather than EF's implicit join,
/// so the people list can read every pair in one flat query.</summary>
public sealed class PersonTag
{
    public int PersonId { get; set; }
    public int TagId { get; set; }
}

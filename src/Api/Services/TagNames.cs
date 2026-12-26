using System.Text;

namespace Api.Services;

/// <summary>The rules for a tag's name and for a profile's list of them (TAG-1, TAG-2), in
/// one place for the endpoints and the import alike.</summary>
public static class TagNames
{
    public const int MaxLength = 40;
    public const int MaxPerPerson = 20;

    /// <summary>The form two names are compared in: invariant upper case, the form ASP.NET
    /// Identity's normalized names use, so the result does not depend on the server's
    /// culture.</summary>
    public static string Normalize(string cleanName) => cleanName.ToUpperInvariant();

    /// <summary>The name trimmed and its runs of whitespace made one space, or the reason
    /// it cannot be a tag's.</summary>
    public static (string Name, string? Error) Clean(string? name)
    {
        var builder = new StringBuilder(name?.Length ?? 0);
        var pendingSpace = false;
        foreach (var character in name ?? "")
        {
            if (char.IsWhiteSpace(character))
            {
                pendingSpace = builder.Length > 0;
                continue;
            }

            if (pendingSpace) builder.Append(' ');
            pendingSpace = false;
            builder.Append(character);
        }

        var clean = builder.ToString();
        if (clean.Length == 0)
            return (clean, "A tag needs a name.");
        if (clean.Length > MaxLength)
            return (clean, $"The tag \"{clean[..MaxLength]}...\" is longer than {MaxLength} characters.");
        if (clean.Any(char.IsControl))
            return (clean, $"The tag \"{clean}\" has a character that cannot be shown.");
        return (clean, null);
    }

    /// <summary>Clean names, each tag once, the first spelling kept: what an import's rows
    /// name between them, which no one profile's limit applies to.</summary>
    public static IReadOnlyList<string> Distinct(IEnumerable<string> cleanNames)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        return [.. cleanNames.Where(name => seen.Add(Normalize(name)))];
    }

    /// <summary>A profile's tags, each cleaned, the same tag given twice counted once (the
    /// first spelling kept), or the first reason the list cannot be saved.</summary>
    public static (IReadOnlyList<string> Names, string? Error) CleanAll(IEnumerable<string?> names)
    {
        var clean = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var name in names)
        {
            var (cleaned, error) = Clean(name);
            if (error is not null) return ([], error);
            if (seen.Add(Normalize(cleaned))) clean.Add(cleaned);
        }

        if (clean.Count > MaxPerPerson)
            return ([], $"A profile carries at most {MaxPerPerson} tags.");
        return (clean, null);
    }
}

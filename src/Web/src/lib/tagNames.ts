// A tag's rules as the API applies them (Api/Services/TagNames.cs, TAG-1 and TAG-2), so the
// profile form can refuse a name in the field, saying why, rather than after a save. The
// API checks again: this only spares the round trip.

export const TAG_MAX_LENGTH = 40;
export const TAGS_PER_PERSON = 20;

/** Trimmed, each run of whitespace one space. */
export function cleanTagName(text: string): string {
  return text.trim().replace(/\s+/gu, " ");
}

/** The form two names are compared in. toUpperCase is locale-independent, as the API's
 * ToUpperInvariant is, so both fold "équipe" and "Équipe" alike. */
export function normalizeTagName(cleanName: string): string {
  return cleanName.toUpperCase();
}

/** Why a cleaned name cannot be a tag's, or null when it can. An empty one is no name
 * rather than a bad one: the field only adds what was typed. */
export function tagNameRefusal(cleanName: string): string | null {
  if (cleanName.length > TAG_MAX_LENGTH) return `A tag is at most ${TAG_MAX_LENGTH} characters.`;
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
  if (/[\u0000-\u001f\u007f-\u009f]/u.test(cleanName))
    return "A tag cannot hold a control character.";
  return null;
}

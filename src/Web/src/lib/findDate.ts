import { normalizeForSearch } from "@/lib/fuzzy";

/**
 * What the calendar's Find date field reads (docs/decisions/0042): a day, a month or a year,
 * always year first, a month by its name in the browser's language, or today's word.
 *
 * Year first and nothing else: `12/12/2026` means different days in different browsers, so a
 * text in another order is refused rather than guessed. Every date here is a "yyyy-MM-dd"
 * string, as lib/dates.ts writes them.
 */

/** What a text asks for, and its first day: a day itself, a month's 1st, a year's 1 January. */
export interface FoundDate {
  kind: "day" | "month" | "year";
  first: string;
}

/** Why a text is refused. */
export type DateRefusal = "not-a-date" | "no-such-day" | "year-out-of-range";

export type DateRead = FoundDate | { kind: "refused"; reason: DateRefusal };

/** The years the API reads (RequestYear): a find outside them would load a period it
 * refuses. */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2999;

/** What the field says of a refusal, after its arrow. */
export const REFUSAL_TEXT: Record<DateRefusal, string> = {
  "not-a-date": "not a date",
  "no-such-day": "no such day",
  "year-out-of-range": `${MIN_YEAR} to ${MAX_YEAR}`,
};

// The year four digits, the month and the day one or two, each separator "/" or "-".
const NUMERIC = /^(\d{4})(?:[/-](\d{1,2})(?:[/-](\d{1,2}))?)?$/;
// A month's name after a year, or before one, with where each is in the match. The name is
// anything, since some languages' have more than one word ("tháng 3"), and is then looked up.
const NAME_WITH_YEAR = [
  { pattern: /^(\d{4})\s+(.+)$/, year: 1, name: 2 },
  { pattern: /^(.+?)\s+(\d{4})$/, year: 2, name: 1 },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** Compared as the search compares names, and a short month's trailing period ignored, as
 * some languages write one ("sept."). */
function nameKey(name: string): string {
  return normalizeForSearch(name.trim()).replace(/\.$/, "");
}

// Per language, since a keystroke reads the text again and an Intl format is costly to make.
const monthsByLanguage = new Map<string, Map<string, number>>();

/** Each month's long and short names in `language`, as the grid's labels format them, to
 * its number from 1. */
function monthNames(language: string): Map<string, number> {
  let names = monthsByLanguage.get(language);
  if (names) return names;
  names = new Map();
  for (const width of ["long", "short"] as const) {
    const format = new Intl.DateTimeFormat(language, { month: width });
    for (let month = 0; month < 12; month++) {
      const key = nameKey(format.format(new Date(2000, month, 1)));
      if (!names.has(key)) names.set(key, month + 1);
    }
  }
  monthsByLanguage.set(language, names);
  return names;
}

/** Today's word in `language`, as a relative date says it ("today"). */
export function todayWord(language: string): string {
  return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(0, "day");
}

function lastDayOf(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** A year, a month of it or a day of that, each from 1, checked in that order. */
function dateOf(year: number, month?: number, day?: number): DateRead {
  if (year < MIN_YEAR || year > MAX_YEAR) return { kind: "refused", reason: "year-out-of-range" };
  if (month === undefined) return { kind: "year", first: `${year}-01-01` };
  if (month < 1 || month > 12) return { kind: "refused", reason: "not-a-date" };
  if (day === undefined) return { kind: "month", first: `${year}-${pad(month)}-01` };
  if (day < 1 || day > lastDayOf(year, month)) return { kind: "refused", reason: "no-such-day" };
  return { kind: "day", first: `${year}-${pad(month)}-${pad(day)}` };
}

/**
 * What `text` asks for, read in the browser's `language`, or why it is refused; null for a
 * text with nothing in it. A month without a year is the one in `yearInView`, and today's
 * word is `today`. Surrounding white space and case are ignored.
 */
export function readDate(
  text: string,
  language: string,
  yearInView: number,
  today: string,
): DateRead | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const numeric = NUMERIC.exec(trimmed);
  if (numeric) {
    const [, year, month, day] = numeric;
    return dateOf(
      Number(year),
      month === undefined ? undefined : Number(month),
      day === undefined ? undefined : Number(day),
    );
  }

  if (nameKey(trimmed) === nameKey(todayWord(language))) return { kind: "day", first: today };

  const months = monthNames(language);
  const alone = months.get(nameKey(trimmed));
  if (alone !== undefined) return dateOf(yearInView, alone);
  for (const { pattern, year, name } of NAME_WITH_YEAR) {
    const match = pattern.exec(trimmed);
    if (!match) continue;
    const month = months.get(nameKey(match[name]!));
    if (month !== undefined) return dateOf(Number(match[year]), month);
  }
  return { kind: "refused", reason: "not-a-date" };
}

/** What was found, as `language` writes it: "15 March 2027", "March 2027" or "2027". */
export function describeDate(found: FoundDate, language: string): string {
  const [year, month, day] = found.first.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  const options: Intl.DateTimeFormatOptions =
    found.kind === "day"
      ? { day: "numeric", month: "long", year: "numeric" }
      : found.kind === "month"
        ? { month: "long", year: "numeric" }
        : { year: "numeric" };
  return new Intl.DateTimeFormat(language, options).format(date);
}

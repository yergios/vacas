import { MONTHS, MONTHS_SHORT, formatMonthYear } from "@/lib/dates";

/**
 * What the calendar's Find date field reads (docs/decisions/0042, docs/decisions/0044): a
 * day, a month or a year, always year first, or a month by its English name.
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

/** The API's RequestYear bounds, kept so that the app has one range of years throughout. */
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
// A month's name after a year, or before one, with where each is in the match.
const NAME_WITH_YEAR = [
  { pattern: /^(\d{4})\s+(\S+)$/, year: 1, name: 2 },
  { pattern: /^(\S+)\s+(\d{4})$/, year: 2, name: 1 },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** A name as it is compared: its case, and a short name's trailing period ("Mar."), ignored. */
function nameKey(name: string): string {
  return name.toLowerCase().replace(/\.$/, "");
}

// Each month's name, long and three-letter short, to its number from 1. "Sept" too, the short
// name British English writes, which is no less September for its fourth letter.
const MONTH_NUMBERS = new Map<string, number>([
  ...MONTHS.map((name, month) => [nameKey(name), month + 1] as const),
  ...MONTHS_SHORT.map((name, month) => [nameKey(name), month + 1] as const),
  ["sept", 9],
]);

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
 * What `text` asks for, or why it is refused; null for a text with nothing in it. A month
 * without a year is the one in `yearInView`. Surrounding white space and case are ignored.
 */
export function readDate(text: string, yearInView: number): DateRead | null {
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

  const alone = MONTH_NUMBERS.get(nameKey(trimmed));
  if (alone !== undefined) return dateOf(yearInView, alone);
  for (const { pattern, year, name } of NAME_WITH_YEAR) {
    const match = pattern.exec(trimmed);
    if (!match) continue;
    const month = MONTH_NUMBERS.get(nameKey(match[name]!));
    if (month !== undefined) return dateOf(Number(match[year]), month);
  }
  return { kind: "refused", reason: "not-a-date" };
}

/** What was found, in the app's English: "15 March 2027", "March 2027" or "2027". */
export function describeDate(found: FoundDate): string {
  const [year, month, day] = found.first.split("-").map(Number);
  if (found.kind === "year") return String(year);
  const monthYear = formatMonthYear(year!, month! - 1);
  return found.kind === "day" ? `${day} ${monthYear}` : monthYear;
}

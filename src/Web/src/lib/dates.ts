// Plain functions, not a composable: nothing here is reactive, so wrapping them in a
// factory would only add a closure allocation per component for no benefit.

/** Parses a "yyyy-MM-dd" string as a date in the browser's local timezone. */
export function parse(isoDate: string): Date {
  const parts = isoDate.split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

/** Formats a date as "yyyy-MM-dd" in the browser's local timezone. */
export function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function today(): string {
  return toIso(new Date());
}

/** Native <input type="time"> gives back "HH:mm" once a user has touched it (or "HH:mm:ss"
 * if left at its seeded value), but the API's TimeOnly JSON round-trip is "HH:mm:ss". */
export function toApiTime(hhmm: string): string {
  return hhmm.length === 5 ? `${hhmm}:00` : hhmm;
}

/** The reverse of toApiTime: the API's "HH:mm:ss" trimmed to "HH:mm" for display, or "" for
 * a whole-day absence's null start/end time. */
export function toDisplayTime(time: string | null | undefined): string {
  return time?.slice(0, 5) ?? "";
}

/** A time-based absence's "HH:mm–HH:mm", from the API's "HH:mm:ss" pair. */
export function formatTimeRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  return `${toDisplayTime(start)}–${toDisplayTime(end)}`;
}

/** A short "dd/MM", for a date sitting next to a label that already supplies the context,
 * or "dd/MM/yyyy" when the year can't be taken for granted. */
export function formatDayMonth(isoDate: string, includeYear = false): string {
  const date = parse(isoDate);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return includeYear ? `${day}/${month}/${date.getFullYear()}` : `${day}/${month}`;
}

/** isoDate shifted by whole days, forward or back. */
export function addDays(isoDate: string, days: number): string {
  const date = parse(isoDate);
  // setDate walks the local calendar, so a DST boundary in between doesn't shift the day.
  date.setDate(date.getDate() + days);
  return toIso(date);
}

/** Whole days from one date to another, negative when `to` is the earlier. In UTC, so a DST
 * change in between counts no hour. */
export function daysBetween(from: string, to: string): number {
  const utc = (isoDate: string) => {
    const [y, m, d] = isoDate.split("-").map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** Whether isoDate is a Saturday or Sunday, the weekend everywhere in the app. */
export function isWeekend(isoDate: string): boolean {
  const day = parse(isoDate).getDay();
  return day === 0 || day === 6;
}

/** The first work day strictly after isoDate: a weekday that isHoliday doesn't reject.
 * Callers with no holiday calendar to hand omit isHoliday and get weekdays only. */
export function nextWorkingDay(isoDate: string, isHoliday?: (iso: string) => boolean): string {
  const date = parse(isoDate);
  // Bounded: a region with every weekday marked a holiday would otherwise spin forever.
  for (let i = 0; i < 366; i++) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() === 0 || date.getDay() === 6) continue;
    const iso = toIso(date);
    if (!isHoliday?.(iso)) return iso;
  }
  return toIso(date);
}

// The app's own names for weekdays and months, in English as every other text of the app is,
// rather than Intl in the browser's language: a Spanish browser would label a month
// "diciembre" that Find date, which reads English, refuses, and a Thai one count Buddhist
// years (docs/decisions/0044).
// prettier-ignore
export const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
/** Each weekday's first three letters, as the grid's day header shows them. */
export const WEEKDAYS_SHORT = WEEKDAYS.map((name) => name.slice(0, 3));
// prettier-ignore
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
/** Each month's first three letters, which Find date takes beside its full name. */
export const MONTHS_SHORT = MONTHS.map((name) => name.slice(0, 3));

/** A month and its year, e.g. "March 2027", as the grid's month labels and Find date say it;
 * `month` from 0, as Date counts it. */
export function formatMonthYear(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

// prettier-ignore
function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

/** A locale-independent long date, e.g. "Monday 8th of August, 2026". Deliberately not
 * Intl.DateTimeFormat, whose exact wording and even weekday/month spelling depend on the
 * browser's locale and ICU data. */
export function formatLongDate(isoDate: string): string {
  const date = parse(isoDate);
  return `${WEEKDAYS[date.getDay()]} ${ordinal(date.getDate())} of ${MONTHS[date.getMonth()]}, ${date.getFullYear()}`;
}

import { daysBetween } from "@/lib/dates";

/**
 * The span of days the calendar shows: whole months around today, rather than a calendar
 * year, so an absence crossing 31 December is drawn whole (docs/decisions/0039). Lined up
 * on months, so the period, and what it caches, changes once a month rather than every day.
 *
 * Every date here is a "yyyy-MM-dd" string, as the API and lib/dates.ts write them.
 */

/** Whole months, both ends included: from the 1st of its first month to the last day of
 * its last. */
export interface Period {
  from: string;
  to: string;
}

/** A calendar quarter: what the browser cache holds absences and holidays by, so a period
 * moved by a quarter reuses most of what it stored. `key` names it in a cache key. */
export interface Quarter {
  key: string;
  from: string;
  to: string;
}

/** A day of the period to show, its column in the middle of the view or at the left edge of
 * the day area. */
export interface DayPlace {
  day: string;
  at: "center" | "left";
}

/** Where the calendar's view goes when its period changes: the days in view kept where they
 * are on screen (the period following the scroll, periodForView), or a day found (Find date,
 * and Find today, a find of today). */
export type PeriodPlace = "keep" | DayPlace;

/** A from..to read from the API, both ends included. */
export interface DateRange {
  from: string;
  to: string;
}

// The period's length, one setting either side of today's month: to be shortened if
// performance ever asks for it (docs/decisions/0039).
export const MONTHS_BEFORE = 3;
export const MONTHS_AFTER = 12;
const PERIOD_MONTHS = MONTHS_BEFORE + 1 + MONTHS_AFTER;

// The most the period grows to as the view nears its ends, before it shifts instead: three
// years, so the absence runs of a row stay within the DOM budget (docs/decisions/0045).
export const MAX_MONTHS = 36;
// How near an end the days in view come before the next quarter that way is added. Two
// months: a growth on the right is drawn in under 40 ms, in which the fastest fling measured
// covers a fortnight at most (change spec 0020's measurement).
export const LEAD_MONTHS = 2;
// What the period grows or shifts by: a quarter, three months, so its quarters, which the
// cache holds, change one at a time.
const QUARTER_MONTHS = 3;
// How far either side of the period the quarters it grew or shifted past stay in memory, so
// scrolling back to them shows them at once. Farther ones are let go and read again if the
// view comes back to them: a page open all day holds the period and at most a year either
// side, however far it was scrolled (docs/decisions/0047).
export const KEEP_MONTHS = 12;

/** The most days one read may span: the API's ReadRange.MaxDays, which refuses more. */
export const MAX_RANGE_DAYS = 366;

const pad = (n: number) => String(n).padStart(2, "0");

// From year and month numbers rather than a Date, so no time zone or DST change can move a
// day: a Date at local midnight does not exist on some DST days.
function iso(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function lastDayOf(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** A month counted from year 0, so adding months is adding numbers. */
function monthNumber(isoDate: string): number {
  const [year, month] = isoDate.split("-").map(Number);
  return year! * 12 + month! - 1;
}

/** `count` whole months from the month numbered `first`. */
function months(first: number, count: number): Period {
  const last = first + count - 1;
  const [fy, fm] = [Math.floor(first / 12), first % 12];
  const [ly, lm] = [Math.floor(last / 12), last % 12];
  return { from: iso(fy, fm, 1), to: iso(ly, lm, lastDayOf(ly, lm)) };
}

/** Days from `from` to `to`, both included. */
function daysIn({ from, to }: DateRange): number {
  return daysBetween(from, to) + 1;
}

/** The period the calendar opens on: from the 1st of the month three months before
 * today's month to the end of the twelfth month after it. */
export function periodAround(today: string): Period {
  return months(monthNumber(today) - MONTHS_BEFORE, PERIOD_MONTHS);
}

/**
 * The period a view showing the days `first` to `last` needs (docs/decisions/0045): three
 * months more at an end the view has come within LEAD_MONTHS of, and the months that take it
 * past MAX_MONTHS dropped at the other end, so past the cap it shifts. `period` itself when
 * it needs nothing.
 *
 * Moving the period's start moves every day right or left, and the scroll position with them,
 * which may cut a gesture short, so the start moves only when `startMayMove`: when the scroll
 * is at rest, or the app moves it itself. Until then a growth on the left waits, and one on
 * the right keeps the start, running the period up to a quarter over the cap, whose months are
 * dropped once the start may move.
 */
export function periodForView(
  period: Period,
  first: string,
  last: string,
  startMayMove: boolean,
): Period {
  const from = monthNumber(period.from);
  const to = monthNumber(period.to);
  let start = from;
  let end = to;
  if (monthNumber(last) > to - LEAD_MONTHS) {
    // A quarter over the cap is as far as it runs while its start waits.
    if (startMayMove || to - from + 1 <= MAX_MONTHS) end += QUARTER_MONTHS;
  } else if (monthNumber(first) < from + LEAD_MONTHS && startMayMove) {
    start -= QUARTER_MONTHS;
  }
  const over = end - start + 1 - MAX_MONTHS;
  if (over > 0) {
    // Dropped at the end that did not grow: the end moves nothing on screen.
    if (start < from) end -= over;
    else if (startMayMove) start += over;
  }
  return start === from && end === to ? period : months(start, end - start + 1);
}

/** Every calendar quarter the period touches, in order. */
export function quartersOf(period: Period): Quarter[] {
  const first = monthNumber(period.from);
  const last = monthNumber(period.to);
  const quarters: Quarter[] = [];
  for (let start = first - (first % 3); start <= last; start += 3) {
    const { from, to } = months(start, 3);
    quarters.push({ key: `${Math.floor(start / 12)}-Q${(start % 12) / 3 + 1}`, from, to });
  }
  return quarters;
}

/** The quarters within KEEP_MONTHS of the period, its own among them: what is kept in memory
 * of the quarters a period that grew or shifted has left. */
export function quartersKept(period: Period): Quarter[] {
  const first = monthNumber(period.from) - KEEP_MONTHS;
  return quartersOf(months(first, monthNumber(period.to) + KEEP_MONTHS - first + 1));
}

/**
 * The fewest reads that cover `quarters`, which come in order: quarters end to end are read
 * together, as long as one read stays within MAX_RANGE_DAYS, and a gap starts another.
 * Joining greedily is the fewest, since the quarters lie on a line and any read of them is
 * a run of neighbours.
 */
export function requestRanges(quarters: readonly Quarter[]): DateRange[] {
  const ranges: DateRange[] = [];
  let current: DateRange | null = null;
  for (const quarter of quarters) {
    if (
      current &&
      daysIn({ from: current.to, to: quarter.from }) === 2 &&
      daysIn({ from: current.from, to: quarter.to }) <= MAX_RANGE_DAYS
    ) {
      current.to = quarter.to;
      continue;
    }
    current = { from: quarter.from, to: quarter.to };
    ranges.push(current);
  }
  return ranges;
}

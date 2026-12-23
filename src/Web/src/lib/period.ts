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
 * are on screen (an edge step), the period's first day at the left (a year picked), today's
 * column in the middle (Find today), or a day found (Find date). */
export type PeriodPlace = "keep" | "start" | "today" | DayPlace;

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

/** A period as long as the one around today, starting on 1 January of `year`: where the
 * year control goes. */
export function periodFromYear(year: number): Period {
  return months(year * 12, PERIOD_MONTHS);
}

/** The same period moved by three months per quarter, later for a positive count and
 * earlier for a negative one, keeping its length. */
export function shiftPeriod(period: Period, quarters: number): Period {
  const first = monthNumber(period.from);
  return months(first + quarters * 3, monthNumber(period.to) - first + 1);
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

import { formatTimeRange } from "@/lib/dates";
import { sameList } from "@/lib/reconcile";
import { ABSENCE_TYPE_LABEL, type AbsenceDto, type AbsenceType } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";
import type { PersonDto } from "@/types/person";

/** A nationwide holiday (no subdivision suffix) covers everyone in the country; a
 * subdivision's own holiday covers only people set to that exact subdivision, not
 * siblings under the same country. Mirrors the API's RegionCode.BelongsTo. */
export function holidayAppliesToPerson(holidayRegion: string, personHomeCity: string): boolean {
  if (holidayRegion === personHomeCity) return true;
  const holidayIsNationwide = !holidayRegion.includes("-");
  const personCountry = personHomeCity.split("-")[0] ?? personHomeCity;
  return holidayIsNationwide && personCountry === holidayRegion;
}

const NO_HOLIDAYS: ReadonlyMap<string, readonly BankHolidayDto[]> = new Map();

// Whether a day is a bank holiday for this specific person - the day it's off *as a
// holiday*, not as a personal absence. A person with no region set has none: there's
// nothing to match a holiday's region against.
function isRegionalHoliday(
  iso: string,
  personHomeCity: string | null,
  holidaysByIso: ReadonlyMap<string, readonly BankHolidayDto[]>,
): boolean {
  if (!personHomeCity) return false;
  const entries = holidaysByIso.get(iso);
  if (!entries) return false;
  return entries.some((h) => holidayAppliesToPerson(h.region, personHomeCity));
}

/** The one thing a day contributes to segmenting: whether an absence paints over it. */
export interface SegmentDay {
  iso: string;
  isWeekend: boolean;
}

/**
 * A contiguous run of days that render identically for one person: the same absences and
 * the same painted/unpainted state. This is what the calendar grid renders one element
 * for, instead of one cell per day: a person with fifty absences a year is a few dozen
 * segments, not 365 cells.
 *
 * `start`/`end` are inclusive indices into the days array the segments were built from.
 */
export interface AbsenceSegment {
  start: number;
  end: number;
  /** Every absence touching these days - own or not, tooltips are visible to everyone. */
  absences: AbsenceDto[];
  /** Whether the run shows the person's color. A weekend isn't a work day, so an absence
   * stretch doesn't paint over it. Neither does a bank holiday that applies to the
   * person's own region (nationwide, or that exact subdivision): the cell is a holiday,
   * not a personal day, and painting over it would hide that. A bank holiday that doesn't
   * apply to them is a normal working day as far as they're concerned, so an absence still
   * paints over it, same as always. */
  painted: boolean;
  /** The type whose color fills the run: its owner's (see ownerOf). Set on an unpainted
   * run too; `painted` alone decides whether anything is drawn. */
  type: AbsenceType;
  /** Whether the run takes only part of its day, which is what hatches its fill: true
   * when no whole-day absence is on it. Set on an unpainted run too. */
  partDay: boolean;
  /** Whether an absence on this run goes on before the first day, and this is the first run
   * of it that paints: it fades toward that edge, saying the absence goes on beyond
   * (docs/decisions/0039). Never set on an unpainted run, which has nothing to fade. */
  cutBefore: boolean;
  /** The same toward the last day. */
  cutAfter: boolean;
}

/** Maps each day's ISO date to its index in the array, built once per period. */
export function dayIndexOf(days: readonly SegmentDay[]): Map<string, number> {
  return new Map(days.map((day, index) => [day.iso, index]));
}

// The absence a day is drawn as. A day holds at most one whole-day absence (mutual
// exclusivity is enforced server-side), which then owns it. Otherwise it holds only
// time-based ones, any number of which can stack, all PartOfDay (docs/decisions/0033), and
// the first entry owns it: the tooltip lists every one of them.
function ownerOf(dayAbsences: AbsenceDto[]): AbsenceDto {
  return dayAbsences.find((a) => !a.startTime) ?? dayAbsences[0]!;
}

/**
 * One person's absences, expanded onto the period's days and merged into runs. Two adjacent
 * days join a run when they hold exactly the same absences and paint the same way, so a
 * five-day vacation is one painted run, the weekend inside a longer one is its own
 * unpainted run (still carrying the absence for its tooltip), and a time-based absence,
 * being single-day, always ends up in a run of its own.
 *
 * Absences are clamped to the days: the API returns anything overlapping the range, so a
 * stretch can start before the first day or end after the last. The first and last runs of
 * it that paint are marked cut on that side (cutBefore, cutAfter).
 *
 * `personHomeCity` and `holidaysByIso` decide which days are *that person's* bank
 * holidays (see `painted` on AbsenceSegment) - both optional so callers that don't care
 * about the distinction, like most of the test suite, can ignore it.
 */
export function segmentsForPerson(
  absences: readonly AbsenceDto[],
  days: readonly SegmentDay[],
  dayIndex: Map<string, number>,
  personHomeCity: string | null = null,
  holidaysByIso: ReadonlyMap<string, readonly BankHolidayDto[]> = NO_HOLIDAYS,
): AbsenceSegment[] {
  if (days.length === 0 || absences.length === 0) return [];
  const firstIso = days[0]!.iso;
  const lastIso = days[days.length - 1]!.iso;

  // Sparse: only days touched by an absence get an array, everything else stays undefined.
  const byDay = new Array<AbsenceDto[] | undefined>(days.length);
  let cut = false;
  for (const absence of absences) {
    if (absence.startDate < firstIso || absence.endDate > lastIso) cut = true;
    const start = absence.startDate < firstIso ? 0 : dayIndex.get(absence.startDate);
    const end = absence.endDate > lastIso ? days.length - 1 : dayIndex.get(absence.endDate);
    if (start === undefined || end === undefined) continue;
    for (let i = start; i <= end; i++) {
      const list = byDay[i];
      if (list) list.push(absence);
      else byDay[i] = [absence];
    }
  }

  const segments: AbsenceSegment[] = [];
  let current: AbsenceSegment | null = null;
  for (let i = 0; i < days.length; i++) {
    const dayAbsences = byDay[i];
    if (dayAbsences === undefined) {
      current = null;
      continue;
    }
    const painted =
      !days[i]!.isWeekend && !isRegionalHoliday(days[i]!.iso, personHomeCity, holidaysByIso);
    // Every day's list is filled by the same pass in the same absence order, so two days
    // holding the same absences hold them in the same order too.
    if (current && current.painted === painted && sameList(current.absences, dayAbsences)) {
      current.end = i;
      continue;
    }
    const owner = ownerOf(dayAbsences);
    current = {
      start: i,
      end: i,
      absences: dayAbsences,
      painted,
      type: owner.type,
      partDay: Boolean(owner.startTime),
      cutBefore: false,
      cutAfter: false,
    };
    segments.push(current);
  }
  if (cut) markCuts(segments, firstIso, lastIso);
  return segments;
}

// Marks, for each absence running past the first or last day, the run nearest that edge
// that paints. Not the run at the edge itself: where the days end on a weekend, that run
// paints nothing, and the fade belongs on the last run that shows the absence.
function markCuts(segments: AbsenceSegment[], firstIso: string, lastIso: string): void {
  const before = new Set<AbsenceDto>();
  for (const segment of segments) {
    if (!segment.painted) continue;
    for (const a of segment.absences) {
      if (a.startDate >= firstIso || before.has(a)) continue;
      before.add(a);
      segment.cutBefore = true;
    }
  }
  const after = new Set<AbsenceDto>();
  for (let i = segments.length - 1; i >= 0; i--) {
    const segment = segments[i]!;
    if (!segment.painted) continue;
    for (const a of segment.absences) {
      if (a.endDate <= lastIso || after.has(a)) continue;
      after.add(a);
      segment.cutAfter = true;
    }
  }
}

/** The segment covering a day index, if any. Segments are few and ordered, so a linear scan
 * is cheaper than anything smarter. */
export function segmentAt(segments: readonly AbsenceSegment[], dayIdx: number) {
  for (const segment of segments) {
    if (segment.start > dayIdx) return undefined;
    if (segment.end >= dayIdx) return segment;
  }
  return undefined;
}

const NOT_CUT = { cutBefore: false, cutAfter: false };

/**
 * The tooltip for a cell's absences: every absence on it, own or not - tooltips are
 * visible to everyone, only editing is restricted. One line per absence, so several
 * same-day time-based absences each get their own. Used both as the hovered cell's title
 * and as each segment's accessible label.
 *
 * `cut` is the run's: a run the period's edge cuts says in words what its fade shows, that
 * the absence goes on beyond the period (docs/decisions/0040).
 */
export function absenceTooltip(
  person: PersonDto,
  absences: readonly AbsenceDto[],
  isMine: boolean,
  homeTimeZone: string | undefined,
  cut: Pick<AbsenceSegment, "cutBefore" | "cutAfter"> = NOT_CUT,
): string {
  const name = person.displayName ?? person.username;
  const lines = absences.map((a) => {
    const timeRange = a.startTime ? ` ${formatTimeRange(a.startTime, a.endTime)}` : "";
    const label = ABSENCE_TYPE_LABEL[a.type];
    const body = a.note ? `${label}${timeRange}: ${a.note}` : `${label}${timeRange}`;
    return `${name} — ${body}`;
  });
  // Once at the end rather than repeated per line: every time here is in the same zone,
  // same as the add/edit form's own (Europe/Zurich) labels.
  if (homeTimeZone && absences.some((a) => a.startTime)) lines.push(`(times in ${homeTimeZone})`);
  const beyond = [cut.cutBefore && "before", cut.cutAfter && "after"].filter(Boolean);
  if (beyond.length > 0) lines.push(`(continues ${beyond.join(" and ")} the period shown)`);
  if (isMine) lines.push("(click to edit)");
  return lines.join("\n");
}

import { type Ref, computed, watch } from "vue";

import { useToday } from "@/composables/useToday";
import {
  type AbsenceSegment,
  type SegmentDay,
  dayIndexOf,
  segmentsForPerson,
} from "@/lib/absenceSegments";
import { WEEKDAYS_SHORT, parse, toIso } from "@/lib/dates";
import type { Period } from "@/lib/period";
import type { AbsenceDto } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";

/**
 * The calendar grid's days for the period `period` gives, each by its date, and today's place
 * among them. Today moves at midnight with the page open (UI-29), and the period stays: today
 * is found in the period's days rather than written into them, so a new day rebuilds no day
 * and clears no row's runs (useSegmentCache), and only today's outline and its header move.
 */
export function usePeriodDays(period: () => Period) {
  const days = computed(() => {
    // Midday, not midnight: where a DST jump lands on 00:00 (America/Santiago, Asia/Beirut)
    // that midnight doesn't exist, so `d` gets pushed to 01:00 and setDate keeps it there for
    // the rest of the period. Against a midnight `end` that silently drops its last day.
    const start = parse(period().from);
    start.setHours(12);
    const end = parse(period().to);
    end.setHours(12);

    const result = [];
    for (const d = start; d <= end; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      result.push({
        iso,
        year: d.getFullYear(),
        month: d.getMonth(),
        dayNum: d.getDate(),
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        weekdayLabel: WEEKDAYS_SHORT[d.getDay()],
      });
    }
    return result;
  });

  const dayIndex = computed(() => dayIndexOf(days.value));
  const todayIso = useToday();
  const todayIdx = computed(() => dayIndex.value.get(todayIso.value) ?? -1);
  return { days, dayIndex, todayIso, todayIdx };
}

/** The runs of a person with no absences: one array, so that their row's v-memo sees the
 * same one every time. */
export const NO_SEGMENTS: AbsenceSegment[] = [];

interface SegmentCacheEntry {
  segments: AbsenceSegment[];
  /** undefined when the person had no absences at all - still a valid, comparable input. */
  sourceAbsences: AbsenceDto[] | undefined;
  homeCity: string | null;
}

/**
 * Each person's runs over the period's days, `segmentsFor(personId, homeCity)`.
 *
 * Segments are cached per person and computed on demand, so only the people in the
 * window ever pay for theirs, and a person keeps the same segments array - which the row
 * v-memo compares - while the absences it was built from match by identity (see
 * absencesByPerson in CalendarGrid) and their home region hasn't moved. A changed name can't
 * stale an entry, but a changed region can: it decides which bank holidays paint as the
 * person's own (see absenceSegments.ts's `painted`), so it's part of what makes an entry
 * valid. Entries for people currently filtered out or scrolled away are kept; the ceiling is
 * the whole roster, which is what's in memory anyway. A period change swaps the days every
 * entry was built against, so it drops the whole cache - which also stops it pinning the
 * previous period's absences. Holidays loading or changing does the same: which days count
 * as someone's own holiday is baked into every cached entry, and there are few enough
 * people that clearing everyone's beats tracking per-entry whether their own region was
 * touched. A new day does neither (usePeriodDays).
 */
export function useSegmentCache(
  days: Readonly<Ref<readonly SegmentDay[]>>,
  dayIndex: Readonly<Ref<Map<string, number>>>,
  absencesByPerson: Readonly<Ref<Map<number, AbsenceDto[]>>>,
  holidayMap: Readonly<Ref<ReadonlyMap<string, readonly BankHolidayDto[]>>>,
) {
  const segmentCache = new Map<number, SegmentCacheEntry>();
  watch(days, () => segmentCache.clear(), { flush: "sync" });
  watch(holidayMap, () => segmentCache.clear(), { flush: "sync" });

  function segmentsFor(personId: number, homeCity: string | null): AbsenceSegment[] {
    const source = absencesByPerson.value.get(personId);
    const entry = segmentCache.get(personId);
    if (entry && entry.sourceAbsences === source && entry.homeCity === homeCity)
      return entry.segments;
    const segments = source
      ? segmentsForPerson(source, days.value, dayIndex.value, homeCity, holidayMap.value)
      : NO_SEGMENTS;
    segmentCache.set(personId, { segments, sourceAbsences: source, homeCity });
    return segments;
  }

  return segmentsFor;
}

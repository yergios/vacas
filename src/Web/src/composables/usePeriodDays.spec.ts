import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EffectScope, effectScope, ref, shallowRef } from "vue";

import { periodAround } from "@/lib/period";
import type { AbsenceDto } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";

import { usePeriodDays, useSegmentCache } from "./usePeriodDays";

const vacation: AbsenceDto = {
  id: 1,
  personId: 1,
  startDate: "2026-12-14",
  endDate: "2026-12-18",
  type: "Vacation",
  note: null,
  createdAt: "2026-12-01T00:00:00",
  startTime: null,
  endTime: null,
};

describe("usePeriodDays and useSegmentCache", () => {
  let scope: EffectScope | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    // useToday listens for the page being shown again, and Node has no document.
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  });

  afterEach(() => {
    scope?.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The grid's days and runs for the period around 31 December 2026, in a scope of their own
   * as the grid's are, with one person's week of vacation. */
  function grid() {
    scope = effectScope();
    return scope.run(() => {
      const period = ref(periodAround("2026-12-31"));
      const absences = shallowRef(new Map([[1, [vacation]]]));
      const holidays = shallowRef(new Map<string, BankHolidayDto[]>());
      const days = usePeriodDays(() => period.value);
      const segmentsFor = useSegmentCache(days.days, days.dayIndex, absences, holidays);
      return { period, ...days, segmentsFor };
    })!;
  }

  it("[UI-29] a new day moves today among the same days, and rebuilds no day and no row's runs", () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
    const { period, days, dayIndex, todayIdx, segmentsFor } = grid();
    const before = { days: days.value, dayIndex: dayIndex.value, runs: segmentsFor(1, null) };
    expect(days.value[todayIdx.value]!.iso).toBe("2026-12-31");
    expect(before.runs.some((run) => run.painted)).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(days.value[todayIdx.value]!.iso).toBe("2027-01-01");
    expect(days.value).toBe(before.days);
    expect(dayIndex.value).toBe(before.dayIndex);
    expect(segmentsFor(1, null)).toBe(before.runs);

    // What a rebuild looks like here: another period builds new days and new runs.
    period.value = periodAround("2027-01-31");
    expect(days.value).not.toBe(before.days);
    expect(segmentsFor(1, null)).not.toBe(before.runs);
  });
});

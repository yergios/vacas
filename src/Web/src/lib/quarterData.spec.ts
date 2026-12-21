import { describe, expect, it } from "vitest";

import { periodAround, quartersOf } from "@/lib/period";
import type { AbsenceDto } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";

import {
  type KnownQuarters,
  type QuarterData,
  confirmQuarters,
  dropAbsence,
  mergeQuarters,
  putAbsence,
} from "./quarterData";

// The period around 21 December 2026: September 2026 to December 2027, six quarters.
const quarters = quartersOf(periodAround("2026-12-21"));
const NOTHING: QuarterData = { absences: [], holidays: [] };

function absence(id: number, startDate: string, endDate: string): AbsenceDto {
  return {
    id,
    personId: 1,
    startDate,
    endDate,
    type: "Vacation",
    note: null,
    createdAt: "2026-12-01T00:00:00",
    startTime: null,
    endTime: null,
  };
}

function holiday(id: number, date: string): BankHolidayDto {
  return { id, region: "CH", date, name: "Christmas", source: "Manual", isRecurringAnnually: true };
}

// Each quarter as the browser cache gives it back: its own parsed copy of every absence
// that overlaps it, so an absence spanning two quarters comes as two objects.
function cached(absences: AbsenceDto[], holidays: BankHolidayDto[] = []): KnownQuarters {
  const known: KnownQuarters = new Map();
  confirmQuarters(known, quarters, { absences, holidays });
  for (const [key, data] of known) known.set(key, structuredClone(data));
  return known;
}

// 28 December 2026 to 5 January 2027: in the fourth quarter of 2026 and the first of 2027.
const acrossTheYear = absence(1, "2026-12-28", "2027-01-05");

describe("mergeQuarters", () => {
  it("[UI-2] [UI-22] draws an absence held by two quarters once, as the first quarter's copy", () => {
    const known = cached([acrossTheYear, absence(2, "2027-03-01", "2027-03-05")]);
    const merged = mergeQuarters(quarters, known, NOTHING);
    expect(merged.absences.map((a) => a.id)).toEqual([1, 2]);
    expect(merged.absences[0]).toBe(known.get("2026-Q4")!.absences[0]);
  });

  it("[HOL-8] [UI-22] keeps a recurring holiday's occurrence in each year of the period", () => {
    const known: KnownQuarters = new Map();
    // One stored holiday, projected onto both years the period holds: the same id twice.
    confirmQuarters(known, quarters, {
      absences: [],
      holidays: [holiday(7, "2026-12-25"), holiday(7, "2027-12-25")],
    });
    const merged = mergeQuarters(quarters, known, NOTHING);
    expect(merged.holidays.map((h) => h.date)).toEqual(["2026-12-25", "2027-12-25"]);
  });

  it("[UI-7] keeps both lists' arrays when a revalidation confirms the cache", () => {
    const known = cached(
      [acrossTheYear, absence(2, "2027-03-01", "2027-03-05")],
      [holiday(7, "2026-12-25"), holiday(7, "2027-12-25")],
    );
    const painted = mergeQuarters(quarters, known, NOTHING);

    // The network's answer: the same records as fresh JSON, every object new, the absence
    // across the year twice, as two read ranges would each answer it.
    const changed = confirmQuarters(known, quarters, {
      absences: structuredClone([...painted.absences, acrossTheYear]),
      holidays: structuredClone(painted.holidays),
    });
    const repainted = mergeQuarters(quarters, known, painted);

    expect(changed).toEqual([]);
    expect(repainted.absences).toBe(painted.absences);
    expect(repainted.holidays).toBe(painted.holidays);
  });

  it("[UI-7] hands back new arrays when the quarters hold something else", () => {
    const known = cached([acrossTheYear]);
    const painted = mergeQuarters(quarters, known, NOTHING);
    putAbsence(known, quarters, absence(1, "2026-12-28", "2027-01-08"));
    expect(mergeQuarters(quarters, known, painted).absences).not.toBe(painted.absences);
  });
});

describe("putAbsence and dropAbsence", () => {
  const holding = (known: KnownQuarters, id: number) =>
    [...known].filter(([, data]) => data.absences.some((a) => a.id === id)).map(([key]) => key);

  it("[UI-4] [UI-22] an edit shows the saved absence once, in every quarter it overlaps and no other", () => {
    const known = cached([acrossTheYear]);
    // Still across the year: both quarters keep holding it, now as the saved copy.
    const longer = absence(1, "2026-12-28", "2027-01-08");
    putAbsence(known, quarters, longer);
    expect(mergeQuarters(quarters, known, NOTHING).absences).toEqual([longer]);
    expect(mergeQuarters(quarters, known, NOTHING).absences[0]).toBe(longer);
    expect(holding(known, 1)).toEqual(["2026-Q4", "2027-Q1"]);

    // Into January alone: the fourth quarter lets go of it.
    const january = absence(1, "2027-01-04", "2027-01-08");
    putAbsence(known, quarters, january);
    expect(mergeQuarters(quarters, known, NOTHING).absences).toEqual([january]);
    expect(mergeQuarters(quarters, known, NOTHING).absences[0]).toBe(january);
    expect(holding(known, 1)).toEqual(["2027-Q1"]);
  });

  it("[UI-22] say which quarters they changed, the ones the cache stores again", () => {
    const known = cached([acrossTheYear, absence(2, "2027-03-01", "2027-03-05")]);
    const keys = (changed: { key: string }[]) => changed.map((q) => q.key);
    expect(keys(putAbsence(known, quarters, absence(1, "2026-12-28", "2027-01-08")))).toEqual([
      "2026-Q4",
      "2027-Q1",
    ]);
    expect(keys(dropAbsence(known, quarters, 2))).toEqual(["2027-Q1"]);
    expect(keys(dropAbsence(known, quarters, 2))).toEqual([]);
    // From the network: the quarters whose lists differ, and one not known before.
    const fresh = cached([acrossTheYear]);
    fresh.delete("2027-Q4");
    const december = absence(1, "2026-12-28", "2026-12-31");
    expect(keys(confirmQuarters(fresh, quarters, { absences: [december], holidays: [] }))).toEqual([
      "2026-Q4",
      "2027-Q1",
      "2027-Q4",
    ]);
  });

  it("[UI-4] [UI-22] a deleted absence leaves every quarter it was in, not only the one it starts in", () => {
    const known = cached([acrossTheYear, absence(2, "2027-03-01", "2027-03-05")]);
    dropAbsence(known, quarters, 1);
    expect(mergeQuarters(quarters, known, NOTHING).absences.map((a) => a.id)).toEqual([2]);
    expect(holding(known, 1)).toEqual([]);
  });
});

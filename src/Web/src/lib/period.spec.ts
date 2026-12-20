import { describe, expect, it } from "vitest";

import { forAll } from "@/lib/propertyTesting";

import {
  MAX_RANGE_DAYS,
  type Period,
  type Quarter,
  periodAround,
  periodFromYear,
  quartersOf,
  requestRanges,
  shiftPeriod,
} from "./period";

/** Days from `from` to `to`, both included. UTC, so a DST change in between counts no hour. */
function daysIn({ from, to }: { from: string; to: string }): number {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return (utc(to) - utc(from)) / 86_400_000 + 1;
}

/** How many whole months a period spans. */
function monthsIn({ from, to }: Period): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty! - fy!) * 12 + (tm! - fm!) + 1;
}

/** A day between 1990 and 2100, as ISO. */
const anyDay = (gen: { between(min: number, max: number): number }) => {
  const date = new Date(gen.between(1990, 2100), gen.between(0, 11), gen.between(1, 28), 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

describe("periodAround", () => {
  it("[UI-22] runs from three months before today's month to the end of the twelfth after it, for a today in January", () => {
    expect(periodAround("2027-01-15")).toEqual({ from: "2026-10-01", to: "2028-01-31" });
  });

  it("[UI-22] crosses into the next year for a today in December", () => {
    expect(periodAround("2026-12-21")).toEqual({ from: "2026-09-01", to: "2027-12-31" });
  });

  it("[UI-22] ends on 28 February for a today on 29 February", () => {
    expect(periodAround("2028-02-29")).toEqual({ from: "2027-11-01", to: "2029-02-28" });
  });

  it("[UI-22] is the same for every day of a month: it changes once a month", () => {
    expect(periodAround("2026-12-01")).toEqual(periodAround("2026-12-31"));
  });

  it("[UI-22] always holds today and spans sixteen whole months", () => {
    forAll(300, anyDay, (today) => {
      const period = periodAround(today);
      expect(period.from <= today && today <= period.to).toBe(true);
      expect(period.from.endsWith("-01")).toBe(true);
      expect(monthsIn(period)).toBe(16);
    });
  });
});

describe("periodFromYear", () => {
  it("[UI-25] starts on 1 January of the year, as long as the period around today", () => {
    expect(periodFromYear(2027)).toEqual({ from: "2027-01-01", to: "2028-04-30" });
    expect(monthsIn(periodFromYear(2027))).toBe(monthsIn(periodAround("2027-06-15")));
  });
});

describe("shiftPeriod", () => {
  it("[UI-23] moves the period three months later per quarter", () => {
    expect(shiftPeriod({ from: "2026-09-01", to: "2027-12-31" }, 1)).toEqual({
      from: "2026-12-01",
      to: "2028-03-31",
    });
  });

  it("[UI-23] moves the period three months earlier per quarter back", () => {
    expect(shiftPeriod({ from: "2026-09-01", to: "2027-12-31" }, -1)).toEqual({
      from: "2026-06-01",
      to: "2027-09-30",
    });
  });

  it("[UI-23] keeps the length either way, and a step back undoes a step forward", () => {
    forAll(
      300,
      (gen) => ({ today: anyDay(gen), quarters: gen.between(-8, 8) }),
      ({ today, quarters }) => {
        const period = periodAround(today);
        const moved = shiftPeriod(period, quarters);
        expect(monthsIn(moved)).toBe(monthsIn(period));
        expect(shiftPeriod(moved, -quarters)).toEqual(period);
      },
    );
  });
});

describe("quartersOf", () => {
  it("[UI-22] lists every calendar quarter the period touches, in order", () => {
    expect(quartersOf({ from: "2026-08-01", to: "2027-11-30" })).toEqual([
      { key: "2026-Q3", from: "2026-07-01", to: "2026-09-30" },
      { key: "2026-Q4", from: "2026-10-01", to: "2026-12-31" },
      { key: "2027-Q1", from: "2027-01-01", to: "2027-03-31" },
      { key: "2027-Q2", from: "2027-04-01", to: "2027-06-30" },
      { key: "2027-Q3", from: "2027-07-01", to: "2027-09-30" },
      { key: "2027-Q4", from: "2027-10-01", to: "2027-12-31" },
    ]);
  });

  it("[UI-22] covers the period, quarters end to end", () => {
    forAll(300, anyDay, (today) => {
      const period = periodAround(today);
      const quarters = quartersOf(period);
      expect(quarters[0]!.from <= period.from).toBe(true);
      expect(quarters.at(-1)!.to >= period.to).toBe(true);
      for (let i = 1; i < quarters.length; i++)
        expect(daysIn({ from: quarters[i - 1]!.to, to: quarters[i]!.from })).toBe(2);
    });
  });
});

describe("requestRanges", () => {
  it("[UI-22] reads six quarters in a row in two ranges", () => {
    const quarters = quartersOf({ from: "2026-09-01", to: "2027-12-31" });
    expect(requestRanges(quarters)).toEqual([
      { from: "2026-07-01", to: "2027-06-30" },
      { from: "2027-07-01", to: "2027-12-31" },
    ]);
  });

  it("[UI-22] reads quarters apart in ranges of their own", () => {
    const [a, , c] = quartersOf({ from: "2026-01-01", to: "2026-09-30" });
    expect(requestRanges([a!, c!])).toEqual([
      { from: "2026-01-01", to: "2026-03-31" },
      { from: "2026-07-01", to: "2026-09-30" },
    ]);
  });

  it("[UI-22] reads nothing when no quarter is missing", () => {
    expect(requestRanges([])).toEqual([]);
  });

  it("[UI-22] covers exactly the quarters asked for, in the fewest ranges, none over the API's bound", () => {
    forAll(
      300,
      (gen) => {
        const all = quartersOf(periodAround(anyDay(gen)));
        return all.filter(() => gen.chance(0.7));
      },
      (missing: Quarter[]) => {
        const ranges = requestRanges(missing);
        for (const range of ranges) expect(daysIn(range)).toBeLessThanOrEqual(MAX_RANGE_DAYS);
        const covered = missing.filter((q) => ranges.some((r) => r.from <= q.from && q.to <= r.to));
        expect(covered).toEqual(missing);
        // Nothing read that was not asked for.
        const asked = missing.reduce((sum, q) => sum + daysIn(q), 0);
        expect(ranges.reduce((sum, r) => sum + daysIn(r), 0)).toBe(asked);
        // Four quarters in a row always fit the bound and five never do, so a run of n
        // quarters takes ceil(n / 4) ranges, and no fewer will do.
        let runs = 0;
        let run = 0;
        missing.forEach((q, i) => {
          const joined = i > 0 && daysIn({ from: missing[i - 1]!.to, to: q.from }) === 2;
          if (!joined && run > 0) runs += Math.ceil(run / 4);
          run = joined ? run + 1 : 1;
        });
        if (run > 0) runs += Math.ceil(run / 4);
        expect(ranges.length).toBe(runs);
      },
    );
  });
});

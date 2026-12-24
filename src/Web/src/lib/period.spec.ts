import { describe, expect, it } from "vitest";

import { forAll } from "@/lib/propertyTesting";

import {
  LEAD_MONTHS,
  MAX_MONTHS,
  MAX_RANGE_DAYS,
  type Period,
  type Quarter,
  periodAround,
  periodForView,
  quartersKept,
  quartersOf,
  requestRanges,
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

describe("periodForView", () => {
  // Sixteen months, from September 2026 to December 2027, as a period opened in December
  // 2026 is.
  const opened: Period = { from: "2026-09-01", to: "2027-12-31" };
  // A view about two months wide, its first day `first`.
  const viewFrom = (first: string): [string, string] => {
    const [y, m, d] = first.split("-").map(Number);
    const last = new Date(Date.UTC(y!, m! - 1, d! + 58));
    return [first, last.toISOString().slice(0, 10)];
  };

  it("[UI-30] needs nothing while the view is more than two months from either end", () => {
    expect(LEAD_MONTHS).toBe(2);
    expect(periodForView(opened, ...viewFrom("2027-03-01"), false)).toBe(opened);
    expect(periodForView(opened, ...viewFrom("2027-03-01"), true)).toBe(opened);
  });

  it("[UI-30] adds the next three months at the end once the view is within two months of it, the start kept, at rest or not", () => {
    // Its last day in October, the third month from the end: not yet.
    expect(periodForView(opened, "2027-09-01", "2027-10-31", false)).toBe(opened);
    // Its last day in November, within two months of the end.
    for (const startMayMove of [false, true])
      expect(periodForView(opened, "2027-09-03", "2027-11-01", startMayMove)).toEqual({
        from: "2026-09-01",
        to: "2028-03-31",
      });
  });

  it("[UI-30] adds the three months before the start once the view is within two months of it, only when the start may move", () => {
    // Its first day in November, the third month of the period: not yet.
    expect(periodForView(opened, ...viewFrom("2026-11-01"), true)).toBe(opened);
    // In October, within two months of the start: while the scroll runs, nothing.
    expect(periodForView(opened, ...viewFrom("2026-10-31"), false)).toBe(opened);
    expect(periodForView(opened, ...viewFrom("2026-10-31"), true)).toEqual({
      from: "2026-06-01",
      to: "2027-12-31",
    });
  });

  it("[UI-30] grows a quarter at a time to 36 months, then shifts, the length staying 36 months", () => {
    forAll(
      100,
      (gen) => ({ today: anyDay(gen), steps: gen.between(8, 16) }),
      ({ today, steps }) => {
        let period = periodAround(today);
        const lengths: number[] = [];
        for (let i = 0; i < steps; i++) {
          const next = periodForView(period, period.to, period.to, true);
          // Always three months more at the end; the start moves only past the cap.
          expect(monthsIn({ from: period.from, to: next.to }) - monthsIn(period)).toBe(3);
          period = next;
          lengths.push(monthsIn(period));
        }
        expect(lengths.slice(0, 6)).toEqual([19, 22, 25, 28, 31, 34]);
        expect(lengths.slice(6)).toEqual(Array(steps - 6).fill(MAX_MONTHS));
      },
    );
  });

  it("[UI-30] at the cap, going left adds before the start and drops at the end, at once", () => {
    const capped: Period = { from: "2026-09-01", to: "2029-08-31" };
    expect(monthsIn(capped)).toBe(MAX_MONTHS);
    expect(periodForView(capped, ...viewFrom("2026-09-15"), true)).toEqual({
      from: "2026-06-01",
      to: "2029-05-31",
    });
  });

  it("[UI-30] at the cap, while the scroll runs, going right runs a quarter over it and no more, and drops the start once at rest", () => {
    const capped: Period = { from: "2026-09-01", to: "2029-08-31" };
    const over = periodForView(capped, "2029-06-03", "2029-08-01", false);
    expect(over).toEqual({ from: "2026-09-01", to: "2029-11-30" });
    expect(monthsIn(over)).toBe(MAX_MONTHS + 3);
    // Still running, near the new end: no further.
    expect(periodForView(over, "2029-09-03", "2029-11-01", false)).toBe(over);
    // At rest, wherever the view is, the start drops what is over the cap.
    expect(periodForView(over, ...viewFrom("2028-01-01"), true)).toEqual({
      from: "2026-12-01",
      to: "2029-11-30",
    });
    // And near the new end at rest, both at once.
    expect(periodForView(over, "2029-09-03", "2029-11-01", true)).toEqual({
      from: "2027-03-01",
      to: "2030-02-28",
    });
  });

  it("[UI-30] keeps whole months, never runs over a quarter past the cap, and needs nothing again once grown, wherever the view", () => {
    forAll(
      300,
      (gen) => {
        const period = periodAround(anyDay(gen));
        const length = monthsIn(period);
        const from = gen.between(0, length * 30);
        return { period, from, startMayMove: gen.between(0, 1) === 1, grow: gen.between(0, 8) };
      },
      ({ period, from, startMayMove, grow }) => {
        let p = period;
        for (let i = 0; i < grow; i++) p = periodForView(p, p.to, p.to, true);
        const [y, m] = p.from.split("-").map(Number);
        const first = new Date(Date.UTC(y!, m! - 1, 1 + from)).toISOString().slice(0, 10);
        const [, last] = viewFrom(first);
        const next = periodForView(p, first, last <= p.to ? last : p.to, startMayMove);
        expect(next.from.endsWith("-01")).toBe(true);
        expect(monthsIn(next)).toBeLessThanOrEqual(MAX_MONTHS + 3);
        if (next !== p)
          expect(periodForView(next, first, last <= p.to ? last : p.to, startMayMove)).toBe(next);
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

describe("quartersKept", () => {
  it("[UI-30] holds the period's quarters and those within a year either side of it", () => {
    expect(quartersKept({ from: "2026-08-01", to: "2027-11-30" }).map((q) => q.key)).toEqual([
      "2025-Q3",
      "2025-Q4",
      "2026-Q1",
      "2026-Q2",
      ...quartersOf({ from: "2026-08-01", to: "2027-11-30" }).map((q) => q.key),
      "2028-Q1",
      "2028-Q2",
      "2028-Q3",
      "2028-Q4",
    ]);
  });

  it("[UI-30] holds, quarters end to end, every day from a year before the period's first month to a year after its last, and no quarter wholly outside that", () => {
    forAll(300, anyDay, (today) => {
      const period = periodAround(today);
      const [fy, fm] = period.from.split("-").map(Number);
      const [ty, tm] = period.to.split("-").map(Number);
      const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
      const yearBefore = iso(Date.UTC(fy! - 1, fm! - 1, 1));
      const yearAfter = iso(Date.UTC(ty! + 1, tm!, 0));
      const kept = quartersKept(period);
      expect(kept[0]!.from <= yearBefore && yearBefore <= kept[0]!.to).toBe(true);
      expect(kept.at(-1)!.from <= yearAfter && yearAfter <= kept.at(-1)!.to).toBe(true);
      for (let i = 1; i < kept.length; i++)
        expect(daysIn({ from: kept[i - 1]!.to, to: kept[i]!.from })).toBe(2);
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

import { describe, expect, it } from "vitest";

import { forAll } from "@/lib/propertyTesting";

import {
  type DateRead,
  type DateRefusal,
  type FoundDate,
  MAX_YEAR,
  MIN_YEAR,
  describeDate,
  readDate,
} from "./findDate";

/** What Find date reads in `text`, with 2026 in view. */
const read = (text: string, yearInView = 2026) => readDate(text, yearInView);

const day = (first: string): FoundDate => ({ kind: "day", first });
const month = (first: string): FoundDate => ({ kind: "month", first });
const year = (first: string): FoundDate => ({ kind: "year", first });
const refused = (reason: DateRefusal): DateRead => ({ kind: "refused", reason });

describe("readDate", () => {
  it("[UI-25] reads nothing in an empty or blank text", () => {
    expect(read("")).toBeNull();
    expect(read("   ")).toBeNull();
  });

  it("[UI-25] reads a year of four digits as that year, from 1 January", () => {
    expect(read("2027")).toEqual(year("2027-01-01"));
    expect(read("  2027 ")).toEqual(year("2027-01-01"));
  });

  it("[UI-25] reads a year and a month, the month in one or two digits, after / or -", () => {
    expect(read("2027/3")).toEqual(month("2027-03-01"));
    expect(read("2027-03")).toEqual(month("2027-03-01"));
    expect(read("2027/12")).toEqual(month("2027-12-01"));
  });

  it("[UI-25] reads a year, a month and a day, each separator / or -", () => {
    expect(read("2027/3/15")).toEqual(day("2027-03-15"));
    expect(read("2027-03-15")).toEqual(day("2027-03-15"));
    expect(read("2027/03-5")).toEqual(day("2027-03-05"));
    expect(read("2027-3/05")).toEqual(day("2027-03-05"));
  });

  it("[UI-25] reads every day from 1900 to 2999 written year first as that day", () => {
    forAll(
      500,
      (gen) =>
        new Date(gen.between(MIN_YEAR, MAX_YEAR), gen.between(0, 11), gen.between(1, 31), 12),
      (date) => {
        const [y, m, d] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
        const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        expect(read(`${y}/${m}/${d}`)).toEqual(day(iso));
        expect(read(iso)).toEqual(day(iso));
      },
    );
  });

  it("[UI-25] refuses a day its month does not have", () => {
    expect(read("2027/2/29")).toEqual(refused("no-such-day"));
    expect(read("2028/2/29")).toEqual(day("2028-02-29"));
    expect(read("2027/4/31")).toEqual(refused("no-such-day"));
    expect(read("2027/1/0")).toEqual(refused("no-such-day"));
    expect(read("2027/1/32")).toEqual(refused("no-such-day"));
  });

  it("[UI-25] refuses a month that is not one", () => {
    expect(read("2027/13")).toEqual(refused("not-a-date"));
    expect(read("2027/0")).toEqual(refused("not-a-date"));
    expect(read("2027/13/1")).toEqual(refused("not-a-date"));
  });

  it("[UI-25] refuses a year outside the API's, 1900 to 2999, in every form", () => {
    expect(read("1900")).toEqual(year("1900-01-01"));
    expect(read("2999/12/31")).toEqual(day("2999-12-31"));
    expect(read("1899")).toEqual(refused("year-out-of-range"));
    expect(read("3000")).toEqual(refused("year-out-of-range"));
    expect(read("1899/12/31")).toEqual(refused("year-out-of-range"));
    expect(read("3000/1")).toEqual(refused("year-out-of-range"));
    expect(read("March 1899")).toEqual(refused("year-out-of-range"));
    expect(read("3000 march")).toEqual(refused("year-out-of-range"));
  });

  it("[UI-25] refuses a date that is not year first, rather than guess its order", () => {
    expect(read("12/12/2026")).toEqual(refused("not-a-date"));
    expect(read("15/3/2027")).toEqual(refused("not-a-date"));
    expect(read("3/2027")).toEqual(refused("not-a-date"));
    expect(read("27/3/15")).toEqual(refused("not-a-date"));
  });

  it("[UI-25] refuses anything else", () => {
    for (const text of [
      "hello",
      "202",
      "20271",
      "2027/",
      "2027//3",
      "2027/3/15/1",
      "2027 / 3",
      "2027.3.15",
      "march 27",
      "2027 march 15",
      "tomorrow",
      "today",
      "marzo",
      "März",
      "Sept 2027 1",
      "Ma",
      "Marc",
      "Septem",
      "2027 march 2028",
    ])
      expect(read(text), text).toEqual(refused("not-a-date"));
  });

  it("[UI-25] reads a month's English name, long or three letters short, in any case, as that month in the year in view", () => {
    expect(read("march")).toEqual(month("2026-03-01"));
    expect(read("March", 2031)).toEqual(month("2031-03-01"));
    expect(read("  MAR ")).toEqual(month("2026-03-01"));
    expect(read("sep")).toEqual(month("2026-09-01"));
    const names = [
      ["January", "Jan"],
      ["February", "Feb"],
      ["March", "Mar"],
      ["April", "Apr"],
      ["May", "May"],
      ["June", "Jun"],
      ["July", "Jul"],
      ["August", "Aug"],
      ["September", "Sep"],
      ["October", "Oct"],
      ["November", "Nov"],
      ["December", "Dec"],
    ];
    names.forEach(([long, short], index) => {
      const first = `2026-${String(index + 1).padStart(2, "0")}-01`;
      expect(read(long!), long).toEqual(month(first));
      expect(read(short!), short).toEqual(month(first));
    });
  });

  it("[UI-25] reads a short name with a trailing period, and Sept as September", () => {
    expect(read("Mar.")).toEqual(month("2026-03-01"));
    expect(read("2027 dec.")).toEqual(month("2027-12-01"));
    expect(read("Sept")).toEqual(month("2026-09-01"));
    expect(read("sept. 2027")).toEqual(month("2027-09-01"));
  });

  it("[UI-25] reads a month's name followed by a year, or after one", () => {
    expect(read("Mar 2027")).toEqual(month("2027-03-01"));
    expect(read("2027 march")).toEqual(month("2027-03-01"));
    expect(read("september   2030")).toEqual(month("2030-09-01"));
  });
});

describe("describeDate", () => {
  it("[UI-25] says a day, a month or a year in the app's English", () => {
    expect(describeDate(day("2027-03-15"))).toBe("15 March 2027");
    expect(describeDate(day("2027-09-01"))).toBe("1 September 2027");
    expect(describeDate(month("2027-03-01"))).toBe("March 2027");
    expect(describeDate(year("2027-01-01"))).toBe("2027");
  });
});

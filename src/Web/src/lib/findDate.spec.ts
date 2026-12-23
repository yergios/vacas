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
  todayWord,
} from "./findDate";

const TODAY = "2026-12-23";

/** What Find date reads in `text`, in English with 2026 in view. */
const read = (text: string, language = "en", yearInView = 2026) =>
  readDate(text, language, yearInView, TODAY);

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
    ])
      expect(read(text), text).toEqual(refused("not-a-date"));
  });

  it("[UI-25] reads a month's long or short name, in any case, as that month in the year in view", () => {
    expect(read("march")).toEqual(month("2026-03-01"));
    expect(read("March", "en", 2031)).toEqual(month("2031-03-01"));
    expect(read("  MAR ")).toEqual(month("2026-03-01"));
    expect(read("sep")).toEqual(month("2026-09-01"));
  });

  it("[UI-25] reads a month's name followed by a year, or after one", () => {
    expect(read("Mar 2027")).toEqual(month("2027-03-01"));
    expect(read("2027 march")).toEqual(month("2027-03-01"));
    expect(read("september   2030")).toEqual(month("2030-09-01"));
  });

  it("[UI-25] reads the month names of the browser's language, without diacritics and with or without a short name's period", () => {
    expect(read("marzo", "es")).toEqual(month("2026-03-01"));
    expect(read("2027 sept", "es")).toEqual(month("2027-09-01"));
    expect(read("März 2027", "de")).toEqual(month("2027-03-01"));
    expect(read("marz", "de")).toEqual(month("2026-03-01"));
    expect(read("sept.", "fr")).toEqual(month("2026-09-01"));
    expect(read("sept 2027", "fr")).toEqual(month("2027-09-01"));
    expect(read("Février", "fr")).toEqual(month("2026-02-01"));
    expect(read("fevrier 2027", "fr")).toEqual(month("2027-02-01"));
    // A name of more than one word.
    expect(read("tháng 3 2027", "vi")).toEqual(month("2027-03-01"));
    // Another language's names are not this one's.
    expect(read("marzo", "en")).toEqual(refused("not-a-date"));
  });

  it("[UI-25] reads today's word in the browser's language as the day today", () => {
    expect(read("today")).toEqual(day(TODAY));
    expect(read(" Today ")).toEqual(day(TODAY));
    expect(read("hoy", "es")).toEqual(day(TODAY));
    expect(read("HEUTE", "de")).toEqual(day(TODAY));
    expect(read("today", "es")).toEqual(refused("not-a-date"));
  });
});

describe("describeDate", () => {
  it("[UI-25] says a day, a month or a year as the browser's language writes it", () => {
    expect(describeDate(day("2027-03-15"), "en-GB")).toBe("15 March 2027");
    expect(describeDate(day("2027-03-15"), "en-US")).toBe("March 15, 2027");
    expect(describeDate(month("2027-03-01"), "en")).toBe("March 2027");
    expect(describeDate(year("2027-01-01"), "en")).toBe("2027");
  });
});

describe("todayWord", () => {
  it("[UI-25] is today's word in the browser's language", () => {
    expect(todayWord("en")).toBe("today");
    expect(todayWord("es")).toBe("hoy");
  });
});

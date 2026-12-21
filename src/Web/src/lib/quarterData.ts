import type { Quarter } from "@/lib/period";
import { reconcileList, sameList } from "@/lib/reconcile";
import type { AbsenceDto } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";

/**
 * What the calendar knows of each calendar quarter of its period, from the cache or the
 * network, and the one list of each it draws from them (docs/decisions/0039). Kept per
 * quarter, as the cache is, so a period moved by a quarter paints the quarters it shares at
 * once and reads only the new one. Out of HomeView so the rules of the merge and of a patch
 * can be tested without a component around them.
 */

/** One quarter's absences, every one overlapping it, and its holidays, every one dated in
 * it. An absence spanning quarters is in each, so each quarter is whole on its own. */
export interface QuarterData {
  absences: AbsenceDto[];
  holidays: BankHolidayDto[];
}

/** Known quarters by their key (Quarter.key). */
export type KnownQuarters = Map<string, QuarterData>;

export const overlaps = (a: AbsenceDto, q: Quarter) => a.endDate >= q.from && a.startDate <= q.to;
export const within = (h: BankHolidayDto, q: Quarter) => h.date >= q.from && h.date <= q.to;

/**
 * The known quarters' lists as one each, an absence held by several quarters once: the
 * first quarter's object, so the same quarters give the same objects. A holiday falls in
 * one quarter, a recurring one once in each year with the same id, so its occurrences are
 * not merged. A list holding what `previous`'s does, in the same order, is `previous`'s own
 * array: identity is what the grid's caches compare, so a revalidation that confirms the
 * cache re-renders nothing (UI-7).
 */
export function mergeQuarters(
  quarters: readonly Quarter[],
  known: ReadonlyMap<string, QuarterData>,
  previous: QuarterData,
): QuarterData {
  const seen = new Set<number>();
  const absences: AbsenceDto[] = [];
  const holidays: BankHolidayDto[] = [];
  for (const q of quarters) {
    const data = known.get(q.key);
    if (!data) continue;
    for (const a of data.absences) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      absences.push(a);
    }
    holidays.push(...data.holidays);
  }
  return {
    absences: sameList(previous.absences, absences) ? previous.absences : absences,
    holidays: sameList(previous.holidays, holidays) ? previous.holidays : holidays,
  };
}

/**
 * Takes what the network answered for `quarters` into `known`, and returns those of them
 * that changed: what the cache must store again. Each quarter keeps its previous objects, and
 * its previous arrays when nothing changed at all, wherever the fresh copies are
 * field-for-field equal (lib/reconcile.ts). Reconciled per quarter, where an id is unique: a
 * recurring holiday occurs once a year.
 */
export function confirmQuarters(
  known: KnownQuarters,
  quarters: readonly Quarter[],
  fetched: QuarterData,
): Quarter[] {
  // An absence crossing from one read range into the next comes in both: once is enough.
  const absences = [...new Map(fetched.absences.map((a) => [a.id, a])).values()];
  const changed: Quarter[] = [];
  for (const q of quarters) {
    const previous = known.get(q.key);
    const next = {
      absences: reconcileList(
        previous?.absences ?? [],
        absences.filter((a) => overlaps(a, q)),
      ),
      holidays: reconcileList(
        previous?.holidays ?? [],
        fetched.holidays.filter((h) => within(h, q)),
      ),
    };
    if (next.absences !== previous?.absences || next.holidays !== previous?.holidays) {
      known.set(q.key, next);
      changed.push(q);
    }
  }
  return changed;
}

/**
 * Each known quarter of `quarters` patched by `update`, and those it changed returned. Every
 * one, not only the one a record starts in: an absence spanning quarters is in each, and a
 * copy left in one would still be drawn. A record dated outside every quarter has no cell to
 * paint here, and the period that holds it reads it on entry anyway; one in a quarter but
 * outside the period is kept, out of sight, so the quarter stays whole for a period that
 * moves onto it.
 */
function patchQuarters(
  known: KnownQuarters,
  quarters: readonly Quarter[],
  update: (q: Quarter, data: QuarterData) => QuarterData,
): Quarter[] {
  const changed: Quarter[] = [];
  for (const q of quarters) {
    const data = known.get(q.key);
    if (!data) continue;
    const next = update(q, data);
    if (sameList(next.absences, data.absences) && sameList(next.holidays, data.holidays)) continue;
    known.set(q.key, next);
    changed.push(q);
  }
  return changed;
}

/** A saved absence in each quarter it overlaps, in place of the copy it replaces, which
 * leaves every quarter, those the new dates still overlap included. This and the three
 * below return the quarters they changed. */
export function putAbsence(known: KnownQuarters, quarters: readonly Quarter[], saved: AbsenceDto) {
  return patchQuarters(known, quarters, (q, data) => {
    const absences = data.absences.filter((a) => a.id !== saved.id);
    if (overlaps(saved, q)) absences.push(saved);
    return { ...data, absences };
  });
}

/** A deleted absence out of every quarter. */
export function dropAbsence(known: KnownQuarters, quarters: readonly Quarter[], id: number) {
  return patchQuarters(known, quarters, (_, data) => ({
    ...data,
    absences: data.absences.filter((a) => a.id !== id),
  }));
}

/** A saved holiday that does not recur, in the quarter it is dated in, in place of the copy
 * it replaces. A recurring one is read again instead (HomeView). */
export function putHoliday(
  known: KnownQuarters,
  quarters: readonly Quarter[],
  saved: BankHolidayDto,
) {
  return patchQuarters(known, quarters, (q, data) => {
    const holidays = data.holidays.filter((h) => h.id !== saved.id);
    if (within(saved, q)) holidays.push(saved);
    return { ...data, holidays };
  });
}

/** A deleted holiday out of every quarter: each occurrence of a recurring one carries the
 * stored record's id. */
export function dropHoliday(known: KnownQuarters, quarters: readonly Quarter[], id: number) {
  return patchQuarters(known, quarters, (_, data) => ({
    ...data,
    holidays: data.holidays.filter((h) => h.id !== id),
  }));
}

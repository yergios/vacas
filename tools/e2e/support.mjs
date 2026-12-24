// What the end-to-end flows share: the browser a file runs them in, the instance they run
// against, flow(), which every flow runs in, and the helpers more than one file uses. node
// --test runs each *.test.mjs file in a process of its own, so each file has a browser, a
// page and a count of flows of its own, and the bindings here are that file's. See README.md.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { launch, settle } from "../browser/driver.mjs";

/** The instance this file's flows run against, as the dev identity with every permission:
 * set by useApp() at the top of the file, since each file that changes data has an instance
 * and a database of its own, so that no flow sees another file's data. */
export let APP_URL;
/** Where a failing flow leaves its screenshot, console and violations. */
export const OUT = process.env.E2E_OUT ?? path.join(tmpdir(), "vacas-e2e");

/** The prefix everything the app stores in the browser lives under (lib/browserCache.ts). */
export const STORAGE_PREFIX = "vacas:";

let browser;
export let page;

/** A mouse: a pointer that hovers and is fine, as a desktop has. Headless, the browser has
 * no pointer at all, and Tailwind applies its hover: styles only under (hover: hover), so a
 * flow could not see them. The performance harness keeps the driver's default, so what it
 * measures stays comparable with its baseline. */
const MOUSE = "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4";

/** Points the file's flows at the instance the environment variable `variable` names, or at
 * `fallback` for a run by hand. */
export function useApp(variable, fallback) {
  APP_URL = new URL(process.env[variable] ?? fallback);
}

export async function launchBrowser() {
  browser = await launch({ args: [MOUSE] });
  page = browser.page;
}

export function closeBrowser() {
  browser?.close();
}

/** Calls the API directly. The dev identity authenticates every request, so no token. */
export async function api(base, route, init = {}) {
  const response = await fetch(new URL(route, base), {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** Polls a condition on what the test process holds, such as the violations reported. */
export async function until(condition, what, timeout = 5_000) {
  const deadline = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out after ${timeout} ms waiting for ${what}`);
    await settle(50);
  }
}

function slug(name) {
  return name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
}

/** How many flows the file has, and how many ran to the end with nothing unexpected: what
 * the file's [SEC-3] summary at its end reads, through assertEveryFlowPassed(). */
let flowCount = 0;
let flowsPassed = 0;

/** Wraps a flow for test(): it must leave no violation behind that `expected` does not
 * match, and no uncaught exception, and on any failure it saves what the page showed and
 * what it said while this flow ran.
 *
 * @param {(t: import("node:test").TestContext) => Promise<void>} fn
 * @param {{ expected?: ((violation: object) => boolean)[] }} [options] Violations the flow
 *   expects, each matched by a predicate, so a known one never hides a new one.
 */
export function flow(fn, { expected = [] } = {}) {
  flowCount++;
  return async (t) => {
    const from = {
      console: page.console.length,
      violations: page.violations.length,
      exceptions: page.exceptions.length,
    };
    const own = (kind) => page[kind].slice(from[kind]);
    try {
      await fn(t);
      const unexpected = own("violations").filter((v) => !expected.some((match) => match(v)));
      assert.deepEqual(unexpected, [], "Content-Security-Policy violations");
      assert.deepEqual(own("exceptions"), [], "uncaught exceptions");
      flowsPassed++;
    } catch (error) {
      mkdirSync(OUT, { recursive: true });
      const base = path.join(OUT, slug(t.name));
      await page.screenshot(`${base}.png`).catch(() => {});
      for (const kind of ["console", "violations", "exceptions"])
        writeFileSync(`${base}.${kind}.json`, JSON.stringify(own(kind), null, 2));
      throw error;
    }
  };
}

/** Asserts that every flow of this file ran to the end with nothing unexpected: what its
 * [SEC-3] summary checks. */
export function assertEveryFlowPassed() {
  assert.equal(flowsPassed, flowCount, "flows that did not run, or did not pass");
}

/** Sets up the dev identity's profile as onboarding does, for a file whose flows need your
 * own row but are not about setting it up. A rerun against the same database starts from no
 * profile too. */
export async function createProfile() {
  await api(APP_URL, "api/people/me", { method: "DELETE" });
  const { status } = await api(APP_URL, "api/people", {
    method: "POST",
    body: JSON.stringify({ displayName: "E2E Member", homeCity: null }),
  });
  assert.equal(status, 201, "setting up the profile");
}

/** The calendar with the signed-in member's own row in it. */
export async function openCalendar() {
  await page.navigate(APP_URL.href);
  await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });
}

/** The first day the calendar opens on, at midday: the 1st of the month three months before
 * today's (UI-22). */
export function periodStart() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() - 3, 1, 12);
}

/** The day after the last the calendar opens on: the 1st of the thirteenth month after
 * today's. */
export function periodEnd() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() + 13, 1, 12);
}

/** How many days the calendar shows. */
export function periodDays() {
  return Math.round((periodEnd() - periodStart()) / 86_400_000);
}

/** The calendar quarters the period touches, as the cache names them (lib/period.ts). */
export function periodQuarters() {
  const keys = [];
  const start = periodStart();
  for (const d = new Date(start.getFullYear(), start.getMonth() - (start.getMonth() % 3), 1, 12); d < periodEnd(); d.setMonth(d.getMonth() + 3))
    keys.push(`${d.getFullYear()}-Q${d.getMonth() / 3 + 1}`);
  return keys;
}

/** The index of the day `iso` in the calendar's days, from 0 on its first. */
export function dayIndexOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - periodStart()) / 86_400_000);
}

/** The day header of the day `iso`, by its column index, which counts the names column
 * first. Only the months in view have day headers, so this finds one only there. */
export const dayHeader = (iso) => `document.querySelector('[role=columnheader][aria-colindex="${dayIndexOf(iso) + 2}"]')`;

/** Scrolls the grid so the day `iso` is in the middle of its day area, where its header and
 * column are rendered. */
export async function showDay(iso) {
  await page.evaluate(`(() => {
    const grid = document.querySelector("[role=grid]");
    const [corner, day] = grid.querySelectorAll("[role=columnheader]");
    const width = day.getBoundingClientRect().width;
    const names = corner.getBoundingClientRect().width;
    grid.scrollLeft = ${dayIndexOf(iso)} * width - (grid.clientWidth - names - width) / 2;
  })()`);
  await page.waitFor(dayHeader(iso), { what: `the day header of ${iso}` });
  await page.frames(2);
}

/** What a screen reader is told about each element `expression` evaluates to (an array of
 * elements): its role, accessible name and description as the browser computes them, and
 * where the name came from. Read from the browser's own accessibility tree, so a label no
 * longer tied to its field shows here as it would to a reader, not as markup suggests. */
export async function accessibility(expression) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression });
  if (exceptionDetails) throw new Error(`page threw: ${JSON.stringify(exceptionDetails).slice(0, 500)}`);
  try {
    const { result: entries } = await page.send("Runtime.getProperties", {
      objectId: result.objectId,
      ownProperties: true,
    });
    const found = [];
    for (const { name, value } of entries.filter((e) => /^\d+$/.test(e.name))) {
      const {
        nodes: [node],
      } = await page.send("Accessibility.getPartialAXTree", {
        objectId: value.objectId,
        fetchRelatives: false,
      });
      const source = node.name?.sources?.find((s) => s.value?.value && !s.superseded);
      found[Number(name)] = {
        element: value.description,
        role: node.role?.value ?? "",
        name: node.name?.value ?? "",
        nameFrom: source?.type ?? null,
        description: node.description?.value ?? "",
      };
    }
    return found;
  } finally {
    await page.send("Runtime.releaseObject", { objectId: result.objectId });
  }
}

/** Moves the focus to the first element matching `selector`. */
export function focusOn(selector) {
  return page.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
}

/** Presses a key where the focus is, as the keyboard would: Return types its character too,
 * so a focused button is pressed and a textarea gets a new line. */
export async function press(key) {
  const { text, ...codes } = {
    Enter: { code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
    Escape: { code: "Escape", windowsVirtualKeyCode: 27 },
  }[key];
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, ...codes, text });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, ...codes });
}

/** Long enough for a press that went through to have closed its dialog: what a check that
 * nothing happened waits before it looks. */
export const NOTHING_HAPPENED_MS = 500;

/** The year in the grid's corner, and the year of the day at the center of the grid's day
 * area, read from that day's header. */
export const yearsShown = `(() => {
  const g = document.querySelector("[role=grid]");
  const [corner, ...headers] = g.querySelectorAll("[role=columnheader]");
  const left = corner.getBoundingClientRect().right;
  const right = g.getBoundingClientRect().left + g.clientLeft + g.clientWidth;
  const center = (left + right) / 2;
  const header = headers.find((h) => {
    const r = h.getBoundingClientRect();
    return r.left <= center && center < r.right;
  });
  return {
    year: document.querySelector('[data-perf="view-year"]').textContent.replace(/[^0-9]/g, ""),
    col: Number(header.getAttribute("aria-colindex")),
    top: g.scrollTop,
    left: g.scrollLeft,
    colCount: Number(g.getAttribute("aria-colcount")),
    firstDayLeft: document.querySelector('[role=columnheader][aria-colindex="2"]')?.getBoundingClientRect().left ?? null,
    cornerRight: left,
  };
})()`;

/** The period around the day `iso` (UI-22, UI-27): its first day, at midday, and how many
 * days it holds. */
export function periodAroundDay(iso) {
  const [y, m] = iso.split("-").map(Number);
  const start = new Date(y, m - 1 - 3, 1, 12);
  return { start, days: Math.round((new Date(y, m - 1 + 13, 1, 12) - start) / 86_400_000) };
}

/** The column index of the day `iso` in a period from `start`, the names column first. */
export function colIn(iso, start) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - start) / 86_400_000) + 2;
}

/** Where the day header of column `col` is, null while it is not rendered: its center from
 * the center of the grid's view, and its left edge from the day area's. */
export const dayPlace = (col) => `(() => {
  const g = document.querySelector("[role=grid]");
  const h = g.querySelector('[role=columnheader][aria-colindex="${col}"]');
  if (!h) return null;
  const r = h.getBoundingClientRect();
  const view = g.getBoundingClientRect().left + g.clientLeft;
  const dayArea = g.querySelector("[role=columnheader]").getBoundingClientRect().right;
  return { center: r.left + r.width / 2 - (view + g.clientWidth / 2), left: r.left - dayArea };
})()`;

export const findField = `document.querySelector('[data-perf="find-date"]')`;

/** Types `text` into Find date in place of what it holds. */
export async function typeDate(text) {
  await focusOn('[data-perf="find-date"]');
  await page.evaluate(`${findField}.select()`);
  await page.send("Input.insertText", { text });
}

// prettier-ignore
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The tooltip of the month label over the column `col`, which names its month and year. */
export const monthOver = (col) => `(() => {
  const g = document.querySelector("[role=grid]");
  const h = g.querySelector('[role=columnheader][aria-colindex="${col}"]').getBoundingClientRect();
  const x = h.left + h.width / 2;
  return [...g.querySelectorAll("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")]
    .find((l) => { const r = l.getBoundingClientRect(); return r.left <= x && x < r.right; })?.dataset.tooltip ?? null;
})()`;

/** Finds `text` with Find date and waits for the day `first` to be shown at `at` of the view
 * ("center", or "left" for the day area's left edge), and, unless `loaded` is false, no
 * skeleton left in the grid: in the period shown if it holds that day, which it only scrolls,
 * grown first if the view nears an end (UI-30), and otherwise in the period around that day
 * (UI-27). Then checks the month over that day names its year: periods four years apart have
 * the same shape, so the period's length and the day's place alone would take a find in
 * another year for this one. */
export async function findDate(text, first, at, { loaded = true } = {}) {
  const shown = await shownPeriod();
  const inShown = shown.from <= first && first <= shown.to;
  await typeDate(text);
  await press("Enter");
  const skeleton = loaded ? ` && !document.querySelector("[role=grid] .animate-pulse")` : "";
  let start;
  if (inShown) {
    // The period kept, or grown: never started again.
    const deadline = Date.now() + 10_000;
    for (;;) {
      const now = await shownPeriod();
      const kept = now.from <= shown.from && now.to >= shown.to;
      const place = await page.evaluate(`(() => { const p = ${dayPlace(colIn(first, now.start))}; return p && p.${at}; })()`);
      if (kept && place !== null && Math.abs(place) < 2 && (await page.evaluate(`true${skeleton}`))) {
        start = now.start;
        break;
      }
      if (Date.now() > deadline)
        throw new Error(`timed out waiting for ${first} at the ${at} of the period shown after a find of "${text}": ${JSON.stringify({ shown, now, place })}`);
      await settle(50);
    }
  } else {
    const around = periodAroundDay(first);
    start = around.start;
    await page.waitFor(
      `document.querySelector("[role=grid]").getAttribute("aria-colcount") === "${around.days + 1}"${skeleton}`,
      { what: `the period around ${first} after a find of "${text}"` },
    );
  }
  const col = colIn(first, start);
  await page.waitFor(`(() => { const p = ${dayPlace(col)}; return p !== null && Math.abs(p.${at}) < 2; })()`, {
    what: `${first} at the ${at} of the view after a find of "${text}"`,
  });
  const [y, m] = first.split("-").map(Number);
  assert.equal(await page.evaluate(monthOver(col)), `${MONTH_NAMES[m - 1]} ${y}`, `the month found by "${text}"`);
}

/** The grid's period and horizontal place. */
export const gridAt = `(() => {
  const g = document.querySelector("[role=grid]");
  return { colCount: g.getAttribute("aria-colcount"), left: g.scrollLeft, top: g.scrollTop };
})()`;

/** Each pulse of a find as it is running (UI-27): where it is, the column's header or body, a
 * month's label or the corner's year, with how many times its opacity peaks over all the
 * animation's runs and how many peaks that is a second. Read paused, so the one-second
 * animation cannot end first. */
export const findPulse = `[...document.querySelectorAll(".calendar-find-pulse")].map((el) => {
  const [animation] = el.getAnimations();
  const row = el.closest("[role=grid] [role=row]");
  const part = el.closest(".calendar-body") ? "body"
    : el.closest('[data-perf="view-year"]') ? "year"
    : row ? (el.getBoundingClientRect().top - row.getBoundingClientRect().top < 1 ? "month" : "header")
    : "elsewhere";
  if (!animation) return { part, peaks: 0, perSecond: 0, mark: el.dataset.e2e ?? null };
  const opacities = animation.effect.getKeyframes().map((k) => Number(k.opacity));
  const perRun = opacities.filter((o, i) => o > 0 && o > (opacities[i - 1] ?? 0) && o >= (opacities[i + 1] ?? 0)).length;
  const { iterations, duration } = animation.effect.getTiming();
  return { part, peaks: perRun * iterations, perSecond: perRun / (duration / 1000), mark: el.dataset.e2e ?? null };
})`;

/** Where each pulse of a find is against what it pulses: the left and right edges of each,
 * from the left of the grid's view, and those of the day header of column `col`, of the month
 * label starting on it, and of the corner's year. */
export const pulsedAt = (col) => `(() => {
  const g = document.querySelector("[role=grid]");
  const x = (e) => {
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.right)];
  };
  const header = g.querySelector('[role=columnheader][aria-colindex="${col}"]');
  const label = header && [...g.querySelectorAll("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")]
    .find((l) => Math.abs(l.getBoundingClientRect().left - header.getBoundingClientRect().left) < 1);
  return {
    pulses: [...document.querySelectorAll(".calendar-find-pulse")].map(x),
    day: x(header),
    month: x(label),
    year: x(document.querySelector('[data-perf="view-year"]')),
  };
})()`;

/** Adds `count` people named to sort before "E2E Member", so the grid can scroll down, and
 * returns their ids. */
export async function addFillers(count, prefix) {
  const created = [];
  for (let i = 0; i < count; i++) {
    const { status, body } = await api(APP_URL, "api/admin/people", {
      method: "POST",
      body: JSON.stringify({ username: `${prefix}${i}`, displayName: `Aaa ${prefix} ${String(i).padStart(2, "0")}` }),
    });
    assert.equal(status, 201, `creating ${prefix} ${i}`);
    created.push(body.id);
  }
  return created;
}

/** The period of what gridShown read: its first day, from a month label's tooltip and the day
 * its left edge stands on, at midday, and how many days and months it holds. */
function periodOf({ labels, days }) {
  const label = labels.find((l) => l.tooltip);
  const [name, year] = label.tooltip.split(" ");
  const start = new Date(Number(year), MONTH_NAMES.indexOf(name), 1 - label.index, 12);
  const after = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days, 12);
  const months = (after.getFullYear() - start.getFullYear()) * 12 + after.getMonth() - start.getMonth();
  const last = isoOf(new Date(after.getFullYear(), after.getMonth(), after.getDate() - 1, 12));
  return { start, from: isoOf(start), to: last, days, months };
}

/** The period the grid shows, read from what it draws (periodOf). */
export async function shownPeriod() {
  return periodOf(await page.evaluate(gridShown));
}

/** The day at the left edge of the grid's day area, and how far into it the view starts, in
 * pixels: where the days in view are, whatever period holds them. */
export async function viewStart() {
  const shown = await page.evaluate(gridShown);
  const { start } = periodOf(shown);
  const { left, day } = shown;
  const index = Math.floor(left / day + 1e-6);
  return { day: isoOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12)), into: Math.round(left - index * day) };
}

/** How many reads of absences and of holidays the page has had answered since it loaded: two
 * for each range it reads. */
export const periodReads = `performance.getEntriesByType("resource").filter((e) => /\\/api\\/(absences|bank-holidays\\/catalog)$/.test(new URL(e.name).pathname)).length`;

/** The absences and holidays the page reads while `fn` runs, as "<what> <from> <to>". */
export async function periodReadsDuring(fn) {
  const requests = await apiRequestsDuring(fn);
  return requests
    .map(({ url }) => new URL(url))
    .filter((url) => /\/api\/(absences|bank-holidays\/catalog)$/.test(url.pathname))
    .map((url) => `${url.pathname.split("/api/")[1]} ${url.searchParams.get("from")} ${url.searchParams.get("to")}`)
    .sort();
}

/** Polls the period the grid shows until `condition` holds of it, and returns it. */
export async function untilPeriod(condition, what, timeout = 5_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const period = await shownPeriod();
    if (condition(period)) return period;
    if (Date.now() > deadline) throw new Error(`timed out after ${timeout} ms waiting for ${what}: ${JSON.stringify(period)}`);
    await settle(50);
  }
}

/** How many months from the month of `from` to that of `to`. */
export function monthsBetween(from, to) {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + tm - fm;
}

/** Where the left edge of the view is, in pixels from the day `origin` (a date at midday),
 * whatever period holds the days in view: what a scroll moved them, the days a change of
 * period added or dropped at its start taken out. */
export async function viewFrom(origin) {
  const { day, into } = await viewStart();
  const width = await page.evaluate(`document.querySelector("[role=grid]").querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - origin) / 86_400_000) * width + into;
}

/** Waits until the grid's horizontal scroll has held still for a few frames: a smooth scroll
 * has run to its end. Returns where it came to rest, and the positions it was at on each frame
 * till then: called as a scroll starts, a smooth one passes through positions between where
 * it started and where it came to rest, and an instant one is there at once. */
export function gridScrollSettled() {
  return page.evaluate(`new Promise((resolve) => {
    const g = document.querySelector("[role=grid]");
    const path = [];
    let last = Number.NaN;
    let still = 0;
    const tick = () => {
      path.push(g.scrollLeft);
      if (g.scrollLeft === last) still++;
      else [last, still] = [g.scrollLeft, 0];
      if (still >= 10) resolve({ left: g.scrollLeft, end: g.scrollLeft >= g.scrollWidth - g.clientWidth - 1, path });
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })`);
}

/** The centre of the arrow beside the grid on `side`. */
export function sideButton(side) {
  return page.evaluate(`(() => {
    const g = document.querySelector("[role=grid]").getBoundingClientRect();
    const button = [...document.querySelectorAll("main button")].find((b) => {
      const r = b.getBoundingClientRect();
      return ${side === "right" ? "r.left >= g.right" : "r.right <= g.left"} && r.top < g.bottom && r.bottom > g.top;
    });
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
}

/** The grid's month labels rendered now, each with the index of the day its left edge
 * stands on, its text and its tooltip. */
export const monthLabels = `(() => {
  const g = document.querySelector("[role=grid]");
  const [corner, day] = g.querySelectorAll("[role=columnheader]");
  const width = day.getBoundingClientRect().width;
  const dayZero = corner.getBoundingClientRect().right - g.scrollLeft;
  return [...g.querySelectorAll("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")].map((label) => {
    const index = Math.round((label.getBoundingClientRect().left - dayZero) / width);
    return { index, text: label.textContent.trim(), tooltip: label.dataset.tooltip ?? null };
  });
})()`;

/** What the grid draws of its period and its view, read in one evaluation: its month labels
 * (monthLabels), its days, its scroll position and a day's width. Read apart, a change of
 * period landing between two reads would pair one period's labels with another's days. */
const gridShown = `(() => {
  const g = document.querySelector("[role=grid]");
  return {
    labels: ${monthLabels},
    days: Number(g.getAttribute("aria-colcount")) - 1,
    left: g.scrollLeft,
    day: g.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width,
  };
})()`;

/** Runs `fn` with the grid's scroll never at rest as far as the app can tell: its scrollend
 * events are stopped on their way down, so the period does not grow or shift on the left
 * (UI-30) while a flow reads the days of the period opened on by their columns. */
export async function withoutRest(fn) {
  await page.evaluate(`window.e2eNoRest = (e) => e.stopPropagation(); window.addEventListener("scrollend", window.e2eNoRest, true)`);
  try {
    return await fn();
  } finally {
    await page.evaluate(`window.removeEventListener("scrollend", window.e2eNoRest, true)`);
  }
}

/** Scrolls the grid to `left`, and back the position it reached. */
export async function scrollGridTo(left) {
  await page.evaluate(`document.querySelector("[role=grid]").scrollLeft = ${left}`);
  await page.frames(3);
  return page.evaluate(`(() => {
    const g = document.querySelector("[role=grid]");
    return { left: g.scrollLeft, end: g.scrollLeft >= g.scrollWidth - g.clientWidth - 1 };
  })()`);
}

/** A date as the API and the calendar write it, in this machine's time zone, which is the
 * browser's. */
export function isoOf(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}

/** Adds an absence of the signed-in member's and returns its id. */
export async function addOwnAbsence(absence) {
  const { status, body } = await api(APP_URL, "api/absences", {
    method: "POST",
    body: JSON.stringify(absence),
  });
  assert.equal(status, 201, `adding ${JSON.stringify(absence)}`);
  return body.id;
}

/** How the day `iso` is drawn, scrolled into view: the run in your own row there and the
 * column under it, each as its computed style says, and your own row's overlay. Found by
 * position, since the grid places everything by its geometry: the day's header gives the
 * column, your row's overlay the row. */
export async function drawnOn(iso) {
  await showDay(iso);
  return page.evaluate(`(() => {
    const header = ${dayHeader(iso)}.getBoundingClientRect();
    const mine = document.querySelector(".calendar-mine");
    const x = header.left + header.width / 2;
    const y0 = mine.getBoundingClientRect().top + mine.getBoundingClientRect().height / 2;
    const at = (selector) => [...document.querySelectorAll(selector)].find((e) => {
      const r = e.getBoundingClientRect();
      return r.left <= x && x <= r.right && r.top <= y0 && y0 <= r.bottom;
    });
    const style = (e) => {
      if (!e) return null;
      const s = getComputedStyle(e);
      return {
        classes: e.className,
        label: e.getAttribute("aria-label"),
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        borderColor: s.borderTopColor,
        borderStyle: s.borderTopStyle,
        outline: s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth),
        outlineColor: s.outlineColor,
        mask: s.maskImage,
      };
    };
    return {
      run: style(at(".calendar-row [role=gridcell]")),
      // The day columns are the body's first children, before its lines and overlays.
      column: style(at(".calendar-body > div")),
      mine: style(mine),
    };
  })()`);
}

/** Records the app's API requests while `fn` runs: the URL, its Authorization header, and
 * the status it was answered with. */
export async function apiRequestsDuring(fn) {
  const requests = new Map();
  let recording = true;
  page.on("Network.requestWillBeSent", ({ requestId, request }) => {
    if (recording && new URL(request.url).pathname.includes("/api/"))
      requests.set(requestId, { url: request.url, authorization: request.headers.Authorization });
  });
  page.on("Network.responseReceived", ({ requestId, response }) => {
    const request = requests.get(requestId);
    if (recording && request) request.status = response.status;
  });
  await page.send("Network.enable");
  try {
    await fn();
  } finally {
    recording = false;
    await page.send("Network.disable");
  }
  return [...requests.values()];
}

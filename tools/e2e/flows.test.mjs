// The app's main flows in a real browser, against the production build in Development
// (holidays off): most of them as the dev identity, and the sign-in flows at the end
// through a stub OIDC provider this file starts (oidc-stub.mjs).
// `node --test --test-timeout=120000 tools/e2e/flows.test.mjs`. See README.md.
//
// Each test's name carries the requirement IDs it verifies in brackets, which
// scripts/check-spec-trace.mjs reads like Vitest's. Every flow also fails on any
// Content-Security-Policy violation it does not name as expected, and on any uncaught
// exception the page reports while it runs, and saves a screenshot and what the page said
// during that flow when it fails.
//
// The tests run in order and build on each other: onboarding creates the profile the
// calendar flows use.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

import { launch, settle } from "../browser/driver.mjs";
import { startOidcStub } from "./oidc-stub.mjs";

/** The app with every permission. */
const APP_URL = new URL(process.env.APP_URL ?? "http://localhost:8080/");
/** A second instance whose dev identity holds no permission
 * (Auth:DevUser:GrantAllPermissions=false). */
const NO_PERMISSIONS_URL = new URL(process.env.APP_URL_NO_PERMISSIONS ?? "http://localhost:8081/");
/** Instances that sign in through the stub provider (Auth:Provider=Oidc): one whose
 * Auth:Authority is the stub's own-origin tenant, and two on its split tenant, whose token
 * endpoint is on a second origin, without and with that origin in Auth:ExtraOrigins. */
const OIDC_URL = new URL(process.env.APP_URL_OIDC ?? "http://localhost:8082/");
const OIDC_SPLIT_URL = new URL(process.env.APP_URL_OIDC_SPLIT ?? "http://localhost:8083/");
const OIDC_SPLIT_EXTRA_URL = new URL(
  process.env.APP_URL_OIDC_SPLIT_EXTRA_ORIGIN ?? "http://localhost:8084/",
);
/** Where the stub provider listens: its issuer's port, and its second origin's. The app
 * instances above are configured with these. */
const OIDC_STUB_PORT = Number(process.env.OIDC_STUB_PORT ?? 9000);
const OIDC_STUB_TOKEN_PORT = Number(process.env.OIDC_STUB_TOKEN_PORT ?? 9001);
/** Where a failing flow leaves its screenshot, console and violations. */
const OUT = process.env.E2E_OUT ?? path.join(tmpdir(), "vacas-e2e");

/** The prefix everything the app stores in the browser lives under (lib/browserCache.ts). */
const STORAGE_PREFIX = "vacas:";

let browser;
let page;
let stub;

/** A mouse: a pointer that hovers and is fine, as a desktop has. Headless, the browser has
 * no pointer at all, and Tailwind applies its hover: styles only under (hover: hover), so a
 * flow could not see them. The performance harness keeps the driver's default, so what it
 * measures stays comparable with its baseline. */
const MOUSE = "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4";

before(async () => {
  stub = await startOidcStub({ port: OIDC_STUB_PORT, tokenPort: OIDC_STUB_TOKEN_PORT });
  browser = await launch({ args: [MOUSE] });
  page = browser.page;
});

after(async () => {
  browser?.close();
  await stub?.close();
});

/** Calls the API directly. The dev identity authenticates every request, so no token. */
async function api(base, route, init = {}) {
  const response = await fetch(new URL(route, base), {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** Polls a condition on what the test process holds, such as the violations reported. */
async function until(condition, what, timeout = 5_000) {
  const deadline = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out after ${timeout} ms waiting for ${what}`);
    await settle(50);
  }
}

function slug(name) {
  return name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
}

/** How many flows there are, and how many ran to the end with nothing unexpected: what
 * the [SEC-3] summary at the end reads. */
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
function flow(fn, { expected = [] } = {}) {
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

/** The path of a URL, or "" when it is not one (an inline script has no file). */
function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

/** Whether a violation, as the event or as the console report, is the API reference's
 * one known one: Scalar's bundle probing whether eval works, which the reference's policy
 * refuses (docs/decisions/0017). Matched by directive, blocked URI and file, never by
 * line, so the same probe moving within the bundle still matches and nothing else does. */
function scalarEvalProbe(v) {
  const fromScalar = (url) => pathOf(url).endsWith("/scalar/scalar.js");
  if ("report" in v) return /'unsafe-eval'/.test(v.report) && fromScalar(v.url);
  return /^script-src(-elem)?$/.test(v.directive) && v.blockedURI === "eval" && fromScalar(v.sourceFile);
}

/** Whether a violation is an inline script refused, as the event or the console report. */
function inlineScriptRefused(v) {
  if ("report" in v) return /^Executing inline script violates/.test(v.report);
  return v.directive === "script-src-elem" && v.blockedURI === "inline";
}

/** The calendar with the signed-in member's own row in it. */
async function openCalendar() {
  await page.navigate(APP_URL.href);
  await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });
}

/** The light and dark choice: on the profile page, in its Appearance section, with or
 * without a profile (docs/decisions/0029). */
const themeGroup = `main [role="group"][aria-labelledby="appearance-heading"]`;
const themeButton = `${themeGroup} button`;

/** The profile page, once its light and dark choice is there to click. */
async function openProfile() {
  await page.navigate(new URL("profile", APP_URL).href);
  await page.waitFor(`document.querySelector(${JSON.stringify(themeButton)})`, {
    what: "the Appearance section",
  });
}

/** The first day the calendar opens on, at midday: the 1st of the month three months before
 * today's (UI-22). */
function periodStart() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() - 3, 1, 12);
}

/** The day after the last the calendar opens on: the 1st of the thirteenth month after
 * today's. */
function periodEnd() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() + 13, 1, 12);
}

/** How many days the calendar shows. */
function periodDays() {
  return Math.round((periodEnd() - periodStart()) / 86_400_000);
}

/** The calendar quarters the period touches, as the cache names them (lib/period.ts). */
function periodQuarters() {
  const keys = [];
  const start = periodStart();
  for (const d = new Date(start.getFullYear(), start.getMonth() - (start.getMonth() % 3), 1, 12); d < periodEnd(); d.setMonth(d.getMonth() + 3))
    keys.push(`${d.getFullYear()}-Q${d.getMonth() / 3 + 1}`);
  return keys;
}

/** The index of the day `iso` in the calendar's days, from 0 on its first. */
function dayIndexOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - periodStart()) / 86_400_000);
}

/** The day header of the day `iso`, by its column index, which counts the names column
 * first. Only the months in view have day headers, so this finds one only there. */
const dayHeader = (iso) => `document.querySelector('[role=columnheader][aria-colindex="${dayIndexOf(iso) + 2}"]')`;

/** Scrolls the grid so the day `iso` is in the middle of its day area, where its header and
 * column are rendered. */
async function showDay(iso) {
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

/** A weekday in view in your own row, away from the name column: where to click, and its
 * date. A day header's column index gives its day. */
function ownDayInView({ weekend = false } = {}) {
  const start = periodStart();
  return page.evaluate(`(() => {
    const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
    const grid = document.querySelector("[role=grid]").getBoundingClientRect();
    const [corner, ...days] = document.querySelectorAll("[role=columnheader]");
    const left = corner.getBoundingClientRect().right;
    for (const header of days) {
      const r = header.getBoundingClientRect();
      const i = Number(header.getAttribute("aria-colindex")) - 2;
      const date = new Date(${start.getFullYear()}, ${start.getMonth()}, ${start.getDate()} + i, 12);
      const weekday = date.getDay() !== 0 && date.getDay() !== 6;
      if (weekday !== ${weekend} && r.left > left + 2 * r.width && r.right < grid.right - r.width) {
        const iso = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
          .map((n) => String(n).padStart(2, "0")).join("-");
        return { x: r.left + r.width / 2, y: mine.top + mine.height / 2, iso };
      }
    }
    return null;
  })()`);
}

async function ownAbsencesOn(iso) {
  const me = await api(APP_URL, "api/people/me");
  const { body } = await api(APP_URL, `api/absences?from=${iso}&to=${iso}`);
  return body.absences.filter((a) => a.personId === me.body.id);
}

/** Sets a form control's value the way typing or picking would, so v-model sees it. */
function setValue(selector, value) {
  return page.evaluate(`(() => {
    const e = document.querySelector(${JSON.stringify(selector)});
    e.value = ${JSON.stringify(value)};
    e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  })()`);
}

const modalOpen = `document.querySelector("[aria-modal=true]")`;
const modalClosed = `!document.querySelector("[aria-modal=true]")`;

/** What a screen reader is told about each element `expression` evaluates to (an array of
 * elements): its role, accessible name and description as the browser computes them, and
 * where the name came from. Read from the browser's own accessibility tree, so a label no
 * longer tied to its field shows here as it would to a reader, not as markup suggests. */
async function accessibility(expression) {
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
function focusOn(selector) {
  return page.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
}

/** Presses a key where the focus is, as the keyboard would: Return types its character too,
 * so a focused button is pressed and a textarea gets a new line. */
async function press(key) {
  const { text, ...codes } = {
    Enter: { code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
    Escape: { code: "Escape", windowsVirtualKeyCode: 27 },
  }[key];
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, ...codes, text });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, ...codes });
}

/** The modifiers a key event names besides Ctrl, as DevTools numbers them. */
const ALT = 1;
const SHIFT = 8;

/** Presses Ctrl and a letter where the focus is, as the keyboard would, with Alt or Shift too
 * when `modifiers` says so; Shift makes the key upper case. */
async function pressCtrl(letter, modifiers = 0) {
  const codes = {
    key: modifiers & SHIFT ? letter.toUpperCase() : letter,
    code: `Key${letter.toUpperCase()}`,
    windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0),
    modifiers: 2 | modifiers,
  };
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...codes });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...codes });
}

/** Each page with a search box: where it is, and the box's id. */
const searchPages = [
  { what: "the calendar", path: "", search: "personSearch" },
  { what: "the People page", path: "admin/people", search: "peopleSearch" },
  { what: "the Audit log", path: "admin/audit", search: "auditSearch" },
];

/** Opens a page of `searchPages`, once its search box is there. */
async function openSearchPage({ what, path: route, search }) {
  if (route === "") return openCalendar();
  await page.navigate(new URL(route, APP_URL).href);
  // The box's id is the page's own; before 0013 the admin boxes had none, so this is
  // where a page without the shared box fails.
  await page.waitFor(`document.getElementById(${JSON.stringify(search)})`, {
    what: `the search box on ${what}`,
  });
}

const closeButton = `[aria-modal=true] button[aria-label="Close"]`;

/** The open dialog as a screen reader meets it: its role, name and description, beside the
 * text of its title, and the name of the button in its title band. */
async function openDialogAsRead() {
  const [dialog] = await accessibility(`[document.querySelector("[aria-modal=true]")]`);
  const [close] = await accessibility(`[document.querySelector("[aria-modal=true] h5 ~ button")]`);
  const title = await page.evaluate(
    `document.querySelector("[aria-modal=true] h5").textContent.trim()`,
  );
  const { role, name, description } = dialog;
  return { role, name, description, title, close: close.name };
}

/** Closes a dialog each way it offers, opening it with `open` before each: Escape, its ×, its
 * backdrop, and its Cancel when it has one. After each the dialog is gone, and `unchanged`
 * checks that closing it did nothing else. */
async function closesEachWay(open, { cancel, unchanged }) {
  const ways = {
    Escape: () => press("Escape"),
    "its ×": () => page.click(closeButton),
    // The backdrop's corner, which the window never covers.
    "its backdrop": () => page.clickAt(5, 5),
  };
  if (cancel) ways["its Cancel"] = () => page.click("[aria-modal=true] button", { text: "Cancel" });
  for (const [way, close] of Object.entries(ways)) {
    await open();
    await close();
    await page.waitFor(modalClosed, { what: `${way} to close the dialog` });
    await unchanged(way);
  }
}

/** The visible inputs, selects and textareas under `scope` (a selector), and those of them a
 * screen reader would announce with no name: none at all, or only their placeholder, which
 * is an example of what to type rather than what the field is. */
async function fieldNames(scope) {
  const selector = JSON.stringify(`${scope} :is(input, select, textarea)`);
  const fields = await accessibility(
    `[...document.querySelectorAll(${selector})].filter((e) => e.checkVisibility())`,
  );
  const unnamed = fields.filter((f) => !f.name.trim() || f.nameFrom === "placeholder");
  return { count: fields.length, unnamed: unnamed.map((f) => f.element) };
}

/** Asserts that `scope` has visible fields, that every one of them has a name, and that each
 * required mark there is inside its field's label, so that the field's name still ends with
 * it: the mark is drawn past the label's edge (styles/index.css), and only its place in the
 * markup keeps it in the name. */
async function assertFieldsNamed(scope, what) {
  const { count, unnamed } = await fieldNames(scope);
  assert.ok(count > 0, `no fields in ${what}`);
  assert.deepEqual(unnamed, [], `fields with no name in ${what}`);

  const marks = `[...document.querySelectorAll(${JSON.stringify(`${scope} .required-mark`)})]`;
  const outside = await page.evaluate(`${marks}.filter((m) => !m.closest("label"))
    .map((m) => (m.previousElementSibling ?? m.parentElement).textContent.trim())`);
  assert.deepEqual(outside, [], `required marks outside a label in ${what}`);
  const required = await accessibility(`${marks}.map((m) => m.closest("label").control).filter(Boolean)`);
  const unmarked = required.filter((f) => !f.name.endsWith("*")).map((f) => `${f.element}: ${f.name}`);
  assert.deepEqual(unmarked, [], `required fields whose name does not end with the mark in ${what}`);
}

/** Asserts that `scope` has form labels, and that each visible one's line is as tall as a
 * control, which is what sets it level with its field (styles/index.css). */
async function assertLabelsLevel(scope, what) {
  const labels = await page.evaluate(`(() => {
    const probe = document.createElement("div");
    probe.style.height = "var(--control-h)";
    document.body.append(probe);
    const control = getComputedStyle(probe).height;
    probe.remove();
    return [...document.querySelectorAll(${JSON.stringify(`${scope} .form-grid > label`)})]
      .filter((l) => l.checkVisibility())
      .map((l) => ({ label: l.textContent.trim(), lineHeight: getComputedStyle(l).lineHeight, control }));
  })()`);
  assert.ok(labels.length > 0, `no form labels in ${what}`);
  assert.deepEqual(
    labels.filter((l) => l.lineHeight !== l.control),
    [],
    `form labels whose line is not as tall as a control in ${what}`,
  );
}

/** Asserts that `scope` has fields, and that none of them animates a change of its border,
 * shadow or outline: focus is drawn with those (styles/index.css), and would be animated
 * too, where it has to show at once. A property with no duration and no delay is not
 * animated, which is every element's default (`all 0s`). Returns the fields' ids. */
async function assertFocusInstant(scope, what) {
  const fields = await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`${scope} .field`)})]
    .map((f) => {
      const s = getComputedStyle(f);
      const times = (value) => value.split(", ").map(parseFloat);
      const [durations, delays] = [times(s.transitionDuration), times(s.transitionDelay)];
      const animated = s.transitionProperty.split(", ").filter((p, i) =>
        durations[i % durations.length] + delays[i % delays.length] > 0 &&
        /^(all|box-shadow|border|outline)/.test(p));
      return { field: f.id || f.outerHTML.slice(0, 80), animated };
    })`);
  assert.ok(fields.length > 0, `no fields in ${what}`);
  assert.deepEqual(
    fields.filter((f) => f.animated.length > 0),
    [],
    `fields that animate what draws their focus in ${what}`,
  );
  return fields.map((f) => f.field);
}

// Before onboarding, the one point at which the dev identity has no profile: the header
// offers "Set up profile" beside the navigation.
test(
  "[UI-13] before a profile is set up, the header does not move when the web font arrives",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await api(APP_URL, "api/people/me", { method: "DELETE" });
    await page.navigate(APP_URL.href);
    await page.waitFor(
      `[...document.querySelectorAll("header button")]
        .some((b) => b.textContent.trim() === "Set up profile")`,
      { what: "Set up profile in the header" },
    );
    const measured = await assertHoldsStill();
    assert.ok(measured.includes("Set up profile"), `measured ${measured}, not Set up profile`);
  }),
);

// Before onboarding, like the flow above: without a profile there is no row to find.
test(
  "[UI-17] without a profile, Find me is disabled and says why",
  flow(async () => {
    await api(APP_URL, "api/people/me", { method: "DELETE" });
    await page.navigate(APP_URL.href);
    const findMe = `[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Find me")`;
    await page.waitFor(findMe, { what: "Find me" });
    assert.deepEqual(
      await page.evaluate(`(() => {
        const button = ${findMe};
        return { disabled: button.disabled, tooltip: button.closest("[data-tooltip]")?.dataset.tooltip };
      })()`),
      { disabled: true, tooltip: "Set up your profile first!" },
    );
  }),
);

// The profile page without a profile still offers the choice, which is about this screen,
// not about a profile. Here, before onboarding, rather than in the flows below, which run
// with the profile onboarding sets up and would have to delete it to get here.
test(
  "[UI-12] without a profile, the profile page offers light and dark, and applies the choice",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await api(APP_URL, "api/people/me", { method: "DELETE" });
    // Reached as a member would, by the header's Profile link, which is there with or
    // without a profile (docs/decisions/0030).
    await page.navigate(APP_URL.href);
    await page.click("header nav a", { text: "Profile" });
    await page.waitFor(`document.querySelector(${JSON.stringify(themeButton)})`, {
      what: "the Appearance section",
    });
    await page.waitFor(`document.querySelector("main").innerText.includes("You don't have a profile yet")`, {
      what: "the profile page without a profile",
    });

    await page.click(themeButton, { text: "Dark" });
    await page.waitFor(`document.documentElement.dataset.theme === "dark"`, { what: "dark applied" });
    await page.click(themeButton, { text: "System" });
    await page.waitFor(`!document.documentElement.hasAttribute("data-theme")`, {
      what: "the choice forgotten",
    });
  }),
);

test(
  "[UI-14] the onboarding dialog is named by its title, names its fields, and closes each way it offers",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await api(APP_URL, "api/people/me", { method: "DELETE" });
    await page.navigate(APP_URL.href);
    const open = async () => {
      await page.click("header button", { text: "Set up profile" });
      await page.waitFor(`document.querySelector("[aria-modal=true] #displayName")`, {
        what: "the onboarding dialog",
      });
    };

    await open();
    assert.deepEqual(await openDialogAsRead(), {
      role: "dialog",
      name: "Welcome",
      description: "",
      title: "Welcome",
      close: "Close",
    });
    await assertFieldsNamed("[aria-modal=true]", "the onboarding dialog");
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });

    await closesEachWay(open, {
      cancel: false,
      unchanged: async (way) =>
        assert.equal((await api(APP_URL, "api/people/me")).status, 404, `${way} set up a profile`),
    });
  }),
);

test(
  "[UI-14] Escape in an open region list closes the list and leaves the dialog open",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await api(APP_URL, "api/people/me", { method: "DELETE" });
    await page.navigate(APP_URL.href);
    await page.click("header button", { text: "Set up profile" });
    await page.waitFor(`document.querySelector("[aria-modal=true] #homeCountry")`, {
      what: "the country field in the onboarding dialog",
    });

    // The field opens its list when it takes the focus.
    await focusOn("#homeCountry");
    const listOpen = `document.querySelector("#homeCountry-list")`;
    await page.waitFor(listOpen, { what: "the country list to open" });
    await press("Escape");
    await page.waitFor(`!${listOpen}`, { what: "Escape to close the country list" });
    assert.ok(await page.evaluate(modalOpen), "Escape in the country list closed the dialog too");

    // With the list closed, Escape is the dialog's again.
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the second Escape to close the dialog" });
  }),
);

test(
  "[PPL-1] onboarding: the first visit sets up a profile",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await api(APP_URL, "api/people/me", { method: "DELETE" });

    await page.navigate(APP_URL.href);
    await page.click("header button", { text: "Set up profile" });
    await page.waitFor(modalOpen, { what: "the onboarding dialog" });
    await setValue("#displayName", "E2E Member");
    await page.click("[aria-modal=true] button", { text: "Get started" });
    await page.waitFor(modalClosed, { what: "the onboarding dialog to close" });
    await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });

    const me = await api(APP_URL, "api/people/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.displayName, "E2E Member");
  }),
);

test(
  "[UI-4] add an absence from an empty day in your own row, edit it, delete it",
  flow(async () => {
    await openCalendar();
    const day = await ownDayInView();
    assert.ok(day, "no weekday of this year is in view");
    assert.deepEqual(await ownAbsencesOn(day.iso), [], `${day.iso} is not empty`);

    await page.clickAt(day.x, day.y);
    await page.waitFor(modalOpen, { what: "the add absence dialog" });
    assert.equal(await page.evaluate(`document.querySelector("#absenceStart").value`), day.iso);
    await page.click("[aria-modal=true] button", { text: "Add absence" });
    await page.waitFor(modalClosed, { what: "the dialog to close after adding" });
    const [added] = await ownAbsencesOn(day.iso);
    assert.equal(added?.type, "Vacation");

    await page.clickAt(day.x, day.y);
    await page.waitFor(`document.querySelector("#absenceType")?.value === "Vacation"`, {
      what: "the absence in the edit dialog",
    });
    await setValue("#absenceType", "Other");
    await page.click("[aria-modal=true] button", { text: "Save changes" });
    await page.waitFor(modalClosed, { what: "the dialog to close after saving" });
    const [edited] = await ownAbsencesOn(day.iso);
    assert.equal(edited?.id, added.id);
    assert.equal(edited.type, "Other");

    await page.clickAt(day.x, day.y);
    await page.waitFor(`document.querySelector("#absenceType")?.value === "Other"`, {
      what: "the edited absence in the edit dialog",
    });
    await page.click("[aria-modal=true] button", { text: "Delete" });
    await page.waitFor(modalClosed, { what: "the dialog to close after deleting" });
    assert.deepEqual(await ownAbsencesOn(day.iso), []);
  }),
);

// The calendar never paints a weekend, and no absence starts or ends on one (ABS-13), so an
// empty weekend day in your row offers nothing to add (docs/decisions/0037).
test(
  "[UI-4] an empty weekend day in your own row offers no add: no tooltip for it, no pointer, and a click opens nothing",
  flow(async () => {
    await openCalendar();
    const weekday = await ownDayInView();
    const weekend = await ownDayInView({ weekend: true });
    assert.ok(weekday && weekend, "no weekday and weekend day of this year in view");
    assert.deepEqual(await ownAbsencesOn(weekend.iso), [], `${weekend.iso} is not empty`);
    // What the pointer meets there: the grid's one hover cell, which carries the cursor, and
    // the tooltip it shows.
    const under = ({ x, y }) =>
      page.evaluate(`(() => {
        const tip = document.querySelector("#app-tooltip");
        return {
          cursor: getComputedStyle(document.elementFromPoint(${x}, ${y})).cursor,
          tooltip: tip.dataset.shown === "true" ? tip.textContent.trim() : "",
        };
      })()`);
    const moveTo = ({ x, y }) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    try {
      // A weekday offers it, so the checks below can tell.
      await moveTo(weekday);
      await page.waitFor(`document.querySelector("#app-tooltip").textContent.includes("Click to add absence")`, {
        what: "the add tooltip on a weekday",
      });
      assert.equal((await under(weekday)).cursor, "pointer", "the cursor on a weekday");

      await moveTo(weekend);
      await page.frames(10);
      const there = await under(weekend);
      assert.ok(!/click to add/i.test(there.tooltip), `the tooltip on a weekend: ${there.tooltip}`);
      assert.notEqual(there.cursor, "pointer", "the cursor on a weekend");

      await page.clickAt(weekend.x, weekend.y);
      await page.frames(5);
      assert.ok(await page.evaluate(modalClosed), "a dialog opened from a weekend day");
    } finally {
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
      if (await page.evaluate(modalOpen)) await press("Escape");
    }
  }),
);

// The dialog refuses what the API would (ABS-13) before sending it, as it does any other
// incomplete form: its default button disabled, saying why (docs/decisions/0037).
test(
  "[UI-4] the absence dialog refuses a start, end or part of the day on a weekend, saying why",
  flow(async () => {
    await openCalendar();
    await page.click("main button", { text: "+ Add absence" });
    await page.waitFor(`document.querySelector("#absenceStart")`, { what: "the add absence dialog" });
    // A week of this year, from its Monday.
    const year = new Date().getFullYear();
    const monday = new Date(year, 2, 1);
    while (monday.getDay() !== 1) monday.setDate(monday.getDate() + 1);
    const day = (offset) => isoOf(new Date(year, monday.getMonth(), monday.getDate() + offset));
    const state = `(() => {
      const button = [...document.querySelectorAll("[aria-modal=true] button")]
        .find((b) => b.textContent.trim() === "Add absence");
      return { disabled: button.disabled, why: button.closest("[data-tooltip]")?.dataset.tooltip ?? null };
    })()`;
    const refused = { disabled: true, why: "An absence can't start or end on a weekend." };
    const accepted = { disabled: false, why: null };
    try {
      for (const [start, end, expected, what] of [
        [day(5), day(7), refused, "starting on a Saturday"],
        [day(0), day(6), refused, "ending on a Sunday"],
        [day(3), day(8), accepted, "Thursday to Tuesday, across the weekend"],
      ]) {
        await setValue("#absenceStart", start);
        await setValue("#absenceEnd", end);
        await page.frames(1);
        assert.deepEqual(await page.evaluate(state), expected, what);
      }
      await setValue("#absenceType", "PartOfDay");
      await page.waitFor(`document.querySelector("#apptStart")`, { what: "the time fields" });
      await setValue("#apptStart", "09:00");
      await setValue("#apptEnd", "10:00");
      for (const [date, expected, what] of [
        [day(5), refused, "a part of a Saturday"],
        [day(2), accepted, "a part of a Wednesday"],
      ]) {
        await setValue("#apptDate", date);
        await page.frames(1);
        assert.deepEqual(await page.evaluate(state), expected, what);
      }
    } finally {
      await press("Escape");
      await page.waitFor(modalClosed, { what: "the dialog closed" });
    }
  }),
);

test(
  "[UI-4] a day's list names each Delete by its absence's times, and deletes that absence",
  flow(async () => {
    await openCalendar();
    const { iso } = await ownDayInView();
    assert.deepEqual(await ownAbsencesOn(iso), [], `${iso} is not empty`);
    // Two on one day is what opens the list; the notes are what a name must never carry.
    const seeded = [
      { startTime: "09:00:00", endTime: "10:00:00", note: "E2E first" },
      { startTime: "11:00:00", endTime: "12:30:00", note: "E2E second" },
    ];
    try {
      for (const times of seeded)
        await addOwnAbsence({ startDate: iso, endDate: iso, type: "PartOfDay", ...times });
      await openCalendar();
      const day = await ownDayInView();
      assert.equal(day.iso, iso, "the calendar opened on another day");
      await page.clickAt(day.x, day.y);
      await page.waitFor(
        `document.querySelector("[aria-modal=true] h5")?.textContent.trim() === "Choose an absence"`,
        { what: "the day's list" },
      );

      const deletes = await accessibility(
        `[...document.querySelectorAll("[aria-modal=true] [role=button] button")]`,
      );
      assert.deepEqual(
        deletes.map((d) => d.name),
        ["Delete 09:00–10:00", "Delete 11:00–12:30"],
      );

      await page.click(`[aria-modal=true] button[aria-label="Delete 11:00–12:30"]`);
      await page.waitFor(modalClosed, { what: "the dialog to close after deleting" });
      const left = await ownAbsencesOn(iso);
      assert.deepEqual(
        left.map((a) => a.startTime),
        ["09:00:00"],
        "the absence left",
      );
    } finally {
      for (const { id } of await ownAbsencesOn(iso))
        await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

test(
  "[UI-6] an absence's start and end times are described by the time zone they are in",
  flow(async () => {
    await openCalendar();
    const day = await ownDayInView();
    assert.ok(day, "no weekday of this year is in view");
    assert.deepEqual(await ownAbsencesOn(day.iso), [], `${day.iso} is not empty`);

    await page.clickAt(day.x, day.y);
    await page.waitFor(modalOpen, { what: "the add absence dialog" });
    await setValue("#absenceType", "PartOfDay");
    await page.waitFor(`document.querySelector("#apptStart")`, { what: "the time fields" });
    const { body: config } = await api(APP_URL, "api/config");
    const times = await accessibility(`[...document.querySelectorAll("#apptStart, #apptEnd")]`);
    assert.equal(times.length, 2, "the start and end time fields");
    for (const time of times) assert.equal(time.description, config.homeTimeZone, time.element);

    await page.click(`[aria-modal=true] button[aria-label="Close"]`);
    await page.waitFor(modalClosed, { what: "the dialog to close" });
    assert.deepEqual(await ownAbsencesOn(day.iso), []);
  }),
);

/** Long enough for a press that went through to have closed its dialog: what a check that
 * nothing happened waits before it looks. */
const NOTHING_HAPPENED_MS = 500;

test(
  "[UI-14] Return in an absence's field presses its default button when enabled, never in the note",
  flow(async () => {
    await openCalendar();
    const day = await ownDayInView();
    assert.ok(day, "no weekday of this year is in view");
    assert.deepEqual(await ownAbsencesOn(day.iso), [], `${day.iso} is not empty`);
    const defaultButton = `document.querySelector("[aria-modal=true] .btn-default")`;
    try {
      await page.clickAt(day.x, day.y);
      await page.waitFor(modalOpen, { what: "the add absence dialog" });

      // In the note, Return is a new line.
      await focusOn("#absenceNote");
      await press("Enter");
      await settle(NOTHING_HAPPENED_MS);
      assert.equal(await page.evaluate(`document.querySelector("#absenceNote").value`), "\n");
      assert.ok(await page.evaluate(modalOpen), "Return in the note closed the dialog");
      assert.deepEqual(await ownAbsencesOn(day.iso), [], "Return in the note added the absence");

      // With no start date the default button is disabled, and Return does nothing.
      await setValue("#absenceStart", "");
      await page.waitFor(`${defaultButton}.disabled`, { what: "the default button disabled" });
      await focusOn("#absenceEnd");
      await press("Enter");
      await settle(NOTHING_HAPPENED_MS);
      assert.ok(await page.evaluate(modalOpen), "Return closed the dialog");
      assert.deepEqual(await ownAbsencesOn(day.iso), [], "Return pressed a disabled button");

      await setValue("#absenceStart", day.iso);
      await page.waitFor(`!${defaultButton}.disabled`, { what: "the default button enabled" });
      await focusOn("#absenceStart");
      await press("Enter");
      await page.waitFor(modalClosed, { what: "Return to add the absence" });
      const [added] = await ownAbsencesOn(day.iso);
      assert.equal(added?.type, "Vacation");
    } finally {
      for (const { id } of await ownAbsencesOn(day.iso))
        await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

test(
  "[UI-14] [UI-13] the absence dialog is named by its title, names its fields, sets its labels level with them, focuses them at once, and closes each way it offers",
  flow(async () => {
    await openCalendar();
    const day = await ownDayInView();
    assert.ok(day, "no weekday of this year is in view");
    assert.deepEqual(await ownAbsencesOn(day.iso), [], `${day.iso} is not empty`);
    const open = async () => {
      await page.clickAt(day.x, day.y);
      await page.waitFor(`document.querySelector("[aria-modal=true] #absenceType")`, {
        what: "the add absence dialog",
      });
    };

    await open();
    assert.deepEqual(await openDialogAsRead(), {
      role: "dialog",
      name: "Add absence",
      description: "",
      title: "Add absence",
      close: "Close",
    });
    // Each type shows other fields: the dates for a whole day, the day and times for part of
    // one. Part of the day is the only type with times, so nothing switches an Other to
    // them (docs/decisions/0033).
    const checkbox = `!!document.querySelector("[aria-modal=true] [type=checkbox]")`;
    for (const type of ["Vacation", "Other", "PartOfDay"]) {
      await setValue("#absenceType", type);
      const timed = type === "PartOfDay";
      await page.waitFor(
        `!!document.querySelector("#apptStart") === ${timed} &&
          !!document.querySelector("#absenceStart") === ${!timed} && !${checkbox}`,
        { what: `the fields for ${type}` },
      );
      await assertFieldsNamed("[aria-modal=true]", `the absence dialog, for ${type}`);
      await assertLabelsLevel("[aria-modal=true]", `the absence dialog, for ${type}`);
      await assertFocusInstant("[aria-modal=true]", `the absence dialog, for ${type}`);
    }
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });

    await closesEachWay(open, {
      cancel: true,
      unchanged: async (way) =>
        assert.deepEqual(await ownAbsencesOn(day.iso), [], `${way} added an absence`),
    });
  }),
);

test(
  "[UI-14] the bank holiday dialog is named by its title, names its fields, and closes each way it offers",
  flow(async () => {
    await openCalendar();
    const open = async () => {
      await page.click("header button", { text: "+ Add bank holiday" });
      await page.waitFor(`document.querySelector("[aria-modal=true] #holidayName")`, {
        what: "the add bank holiday dialog",
      });
    };
    const year = new Date().getFullYear();
    const holidays = async () =>
      (await api(APP_URL, `api/bank-holidays/catalog?from=${year}-01-01&to=${year}-12-31`)).body;
    const before = await holidays();

    await open();
    assert.deepEqual(await openDialogAsRead(), {
      role: "dialog",
      name: "Add bank holiday",
      description: "",
      title: "Add bank holiday",
      close: "Close",
    });
    await assertFieldsNamed("[aria-modal=true]", "the bank holiday dialog");
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });

    await closesEachWay(open, {
      cancel: true,
      unchanged: async (way) =>
        assert.deepEqual(await holidays(), before, `${way} changed the bank holidays`),
    });
  }),
);

test(
  "[UI-14] a confirmation opens with the focus on Cancel, and nothing but its confirming action confirms",
  flow(async () => {
    await page.navigate(new URL("profile", APP_URL).href);
    const open = async () => {
      await page.click("main button", { text: "Delete profile" });
      await page.waitFor(`document.querySelector("[aria-modal=true]")`, {
        what: "the confirmation",
      });
    };
    // Confirming deletes after the dialog has closed, so a check made at once could pass
    // while the deletion is still on its way.
    const profileKept = async (way) => {
      await settle(NOTHING_HAPPENED_MS);
      assert.equal((await api(APP_URL, "api/people/me")).status, 200, `${way} deleted the profile`);
    };

    await page.waitFor(`document.querySelector("main #homeRegion")`, { what: "the profile form" });
    await assertFieldsNamed("main", "the profile page");

    await open();
    assert.deepEqual(await openDialogAsRead(), {
      role: "alertdialog",
      name: "Delete profile",
      description: "Delete your profile? This cannot be undone.",
      title: "Delete profile",
      close: "Close",
    });
    assert.equal(
      await page.evaluate(`document.activeElement.closest("[aria-modal=true]") &&
        document.activeElement.textContent.trim()`),
      "Cancel",
      "the focus on open",
    );
    // What has the focus answers Return, and that is Cancel.
    await press("Enter");
    await page.waitFor(modalClosed, { what: "Return on Cancel to close the confirmation" });
    await profileKept("Return on Cancel");

    await closesEachWay(open, { cancel: true, unchanged: profileKept });
  }),
);

test(
  "[UI-14] every field on the admin pages has a name",
  flow(async () => {
    // Each page, and a field that shows it has finished loading.
    const pages = {
      // The add and edit form is a dialog now (docs/decisions/0034), checked on its own below.
      people: "#peopleRegionFilter",
      audit: "input[type=date]",
      "bank-holidays": "#bankHolidaySyncRegion",
    };
    for (const [path, loaded] of Object.entries(pages)) {
      await page.navigate(new URL(`admin/${path}`, APP_URL).href);
      await page.waitFor(`document.querySelector(${JSON.stringify(`main ${loaded}`)})`, {
        what: `the ${path} page`,
      });
      await assertFieldsNamed("main", `the ${path} page`);
    }
  }),
);

test(
  "[UI-14] the person dialog is named by its title, names its fields, closes each way it offers, and adds on Return",
  flow(async () => {
    await page.navigate(new URL("admin/people", APP_URL).href);
    const open = async () => {
      await page.click("main button", { text: "+ Add person" });
      await page.waitFor(`document.querySelector("[aria-modal=true] #adminUsername")`, {
        what: "the add person dialog",
      });
    };
    const total = async () => (await api(APP_URL, "api/people/paged?page=1&pageSize=1")).body.total;
    const before = await total();

    await open();
    assert.deepEqual(await openDialogAsRead(), {
      role: "dialog",
      name: "Add person",
      description: "",
      title: "Add person",
      close: "Close",
    });
    await assertFieldsNamed("[aria-modal=true]", "the person dialog");
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });

    await closesEachWay(open, {
      cancel: true,
      unchanged: async (way) => assert.equal(await total(), before, `${way} changed the people`),
    });

    // Edit opens the same dialog on the row's person.
    await page.click("main tbody button", { text: "Edit" });
    await page.waitFor(`document.querySelector("[aria-modal=true] #adminDisplayName")`, {
      what: "the edit person dialog",
    });
    assert.equal((await openDialogAsRead()).name, "Edit person");
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });

    // Return in a field adds the person, closes the dialog and shows them in the table.
    await open();
    await setValue("#adminUsername", "dialog-added");
    await setValue("#adminDisplayName", "Aaa Dialog Added");
    await focusOn("#adminDisplayName");
    // Held in the network, so the dialog is seen to stay put through Escape while it saves:
    // closed then, the page would never hear the save finish and never show the person.
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/admin/people" }] });
    try {
      const paused = page.once("Fetch.requestPaused", { what: "the request adding the person to pause" });
      await press("Enter");
      const { requestId } = await paused;
      await press("Escape");
      await settle(NOTHING_HAPPENED_MS);
      assert.ok(await page.evaluate(modalOpen), "Escape closed the dialog while it saved");
      await page.send("Fetch.continueRequest", { requestId });
    } finally {
      await page.send("Fetch.disable");
    }
    await page.waitFor(modalClosed, { what: "the dialog to close on saving" });
    await page.waitFor(
      `[...document.querySelectorAll("main tbody td")].some((td) => td.textContent.trim() === "Aaa Dialog Added")`,
      { what: "the added person in the table" },
    );
    const { body } = await api(APP_URL, "api/people/paged?page=1&pageSize=200&search=Aaa%20Dialog");
    assert.equal(body.total, 1, "the added person");
    await api(APP_URL, `api/admin/people/${body.people[0].id}`, { method: "DELETE" });
  }),
);

test(
  "[UI-10] with every permission the admin entry is shown",
  flow(async () => {
    await openCalendar();
    await page.waitFor(
      `[...document.querySelectorAll("header nav a")].some((a) => a.textContent.trim() === "Admin")`,
      { what: "the Admin entry" },
    );
  }),
);

test(
  "[UI-10] with no permission there is no admin entry, and /admin is the 403 page",
  flow(async () => {
    // With no profile set up here: the navigation is every member's, with one or without
    // (docs/decisions/0030).
    await page.navigate(NO_PERMISSIONS_URL.href);
    const links = await page.waitFor(
      `(() => {
        const links = [...document.querySelectorAll("header nav a")].map((a) => a.textContent.trim());
        return links.includes("Profile") ? links : null;
      })()`,
      { what: "the navigation" },
    );
    assert.deepEqual(links, ["Home", "Profile"]);

    await page.navigate(new URL("admin", NO_PERMISSIONS_URL).href);
    await page.waitFor(`location.pathname.endsWith("/403")`, { what: "the 403 page" });
    await page.waitFor(`document.body.innerText.includes("403")`, { what: "the 403 page's text" });
  }),
);

/** What decides light or dark, and what it comes to on screen. */
const themeState = `({
  attribute: document.documentElement.getAttribute("data-theme"),
  stored: localStorage.getItem(${JSON.stringify(`${STORAGE_PREFIX}theme`)}),
  background: getComputedStyle(document.body).backgroundColor,
  pressed: [...document.querySelectorAll(${JSON.stringify(`${themeButton}[aria-pressed="true"]`)})]
    .map((b) => b.textContent.trim()),
})`;

// The two values of theme.css's background. The browser the checks run in reports a light
// system, so the dark one on screen can only be the member's choice.
const LIGHT_BACKGROUND = "rgb(255, 255, 255)";
const DARK_BACKGROUND = "rgb(30, 30, 30)";

test(
  "[UI-12] Dark chosen on the profile page, and not in the header, is kept across a reload and applied before the page's body; System forgets it",
  flow(async () => {
    await openProfile();
    const [group] = await accessibility(`[document.querySelector(${JSON.stringify(themeGroup)})]`);
    assert.equal(group.name, "Appearance", "the choice is not named by its section's heading");
    // On the profile page alone (docs/decisions/0029).
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll("header button")]
        .filter((b) => b.hasAttribute("aria-pressed") || b.textContent.trim() === "System")
        .map((b) => b.textContent.trim())`),
      [],
      "a light and dark choice in the header",
    );
    assert.deepEqual(await page.evaluate(themeState), {
      attribute: null,
      stored: null,
      background: LIGHT_BACKGROUND,
      pressed: ["System"],
    });

    await page.click(themeButton, { text: "Dark" });
    await page.waitFor(`document.documentElement.dataset.theme === "dark"`, { what: "dark applied" });

    // Run in the next document before any of its own scripts: records whether <body> had
    // started when the attribute first appeared. The shell's inline script is in <head>,
    // so it sets it with no body yet and nothing to paint; the bundle, which sets it again,
    // runs once the document is parsed.
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `new MutationObserver((_, observer) => {
        window.__themeSetBeforeBody = document.body === null;
        observer.disconnect();
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-theme"] });`,
    });
    try {
      await openProfile();
      assert.deepEqual(await page.evaluate(themeState), {
        attribute: "dark",
        stored: JSON.stringify("dark"),
        background: DARK_BACKGROUND,
        pressed: ["Dark"],
      });
      assert.equal(
        await page.evaluate(`window.__themeSetBeforeBody`),
        true,
        "the stored choice was not applied before the page's body",
      );
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }

    await page.click(themeButton, { text: "System" });
    await page.waitFor(`!document.documentElement.hasAttribute("data-theme")`, {
      what: "the attribute to be removed",
    });
    assert.deepEqual(await page.evaluate(themeState), {
      attribute: null,
      stored: null,
      background: LIGHT_BACKGROUND,
      pressed: ["System"],
    });
  }),
);

test(
  "[UI-12] Light chosen against a dark system is light, and still after a reload",
  flow(async () => {
    await page.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });
    try {
      await openProfile();
      // Followed while nothing is chosen, so the choice below is what overrides it.
      assert.equal((await page.evaluate(themeState)).background, DARK_BACKGROUND);

      await page.click(themeButton, { text: "Light" });
      await page.waitFor(`document.documentElement.dataset.theme === "light"`, { what: "light applied" });
      assert.equal((await page.evaluate(themeState)).background, LIGHT_BACKGROUND);

      await openProfile();
      assert.deepEqual(await page.evaluate(themeState), {
        attribute: "light",
        stored: JSON.stringify("light"),
        background: LIGHT_BACKGROUND,
        pressed: ["Light"],
      });

      await page.click(themeButton, { text: "System" });
      await page.waitFor(`!document.documentElement.hasAttribute("data-theme")`, {
        what: "the choice forgotten",
      });
    } finally {
      await page.send("Emulation.setEmulatedMedia", { features: [] });
    }
  }),
);

/** The elements matching `selector`: where each is, how wide, and whether anything in it
 * runs past its box. Elements laid out inline are not asked, since their scroll and client
 * widths are always 0. */
const controlsAt = (selector) => `[...document.querySelectorAll(${JSON.stringify(selector)})]
  .map((e) => {
    const r = e.getBoundingClientRect();
    return {
      name: e.textContent.trim() || e.getAttribute("aria-label"),
      left: r.left,
      width: r.width,
      overflowing: [e, ...e.querySelectorAll("*")]
        .filter((x) => getComputedStyle(x).display !== "inline")
        .some((x) => x.scrollWidth > x.clientWidth),
    };
  })`;

/** The header's and the calendar toolbar's controls. The deployment's name is left out: it
 * is as wide as Team:OrgName makes it, and nothing on its side of the header comes after
 * it. */
const headerControls = controlsAt("header :is(a, button, input):not(header > div > a:first-child)");

/** Waits for the web font, then runs `fn` with it, and again with the face the page falls
 * back to until it arrives: the stack's families after the first, set through CSSOM, which
 * the shell's style-src allows. Returns what each run returned. */
async function inBothFaces(fn) {
  const loaded = await page.evaluate(`document.fonts.ready.then(() => [...document.fonts]
    .some((f) => f.family.replaceAll('"', "") === "Source Sans 3" && f.status === "loaded"))`);
  assert.ok(loaded, "Source Sans 3 never loaded");
  const stack = await page.evaluate(`getComputedStyle(document.documentElement).fontFamily`);
  assert.match(stack, /^"Source Sans 3", /, "the web font is not first in the stack");
  const webFont = await fn();
  await page.evaluate(
    `document.documentElement.style.fontFamily = ${JSON.stringify(stack.slice(stack.indexOf(",") + 1).trim())}`,
  );
  try {
    await page.frames(2);
    return { webFont, fallback: await fn() };
  } finally {
    await page.evaluate(`document.documentElement.style.fontFamily = ""`);
  }
}

/** The names of the controls in `controls` whose label runs past their box. */
const overflowing = (controls) => controls.filter((c) => c.overflowing).map((c) => c.name);

/** Measures the controls `controls` finds (the header's and the toolbar's unless told
 * otherwise) in both faces, asserts that none moves or changes width, and that none
 * overflows in the web font, and returns the names of those measured. A label cut in the
 * fallback face is cut only until the web font arrives, which the owner accepts
 * (docs/decisions/0035), so that face is not asked about fit. */
async function assertHoldsStill(controls = headerControls) {
  const { webFont, fallback } = await inBothFaces(() => page.evaluate(controls));
  const boxes = (controls) => controls.map(({ name, left, width }) => ({ name, left, width }));
  assert.deepEqual(boxes(fallback), boxes(webFont));
  assert.deepEqual(overflowing(webFont), [], "labels that do not fit in the web font");
  return webFont.map((c) => c.name);
}

/** The header's home link: whether the app's icon comes first in it, as what, from where,
 * loaded and how big, and where it and the deployment's name start. The address is read
 * from the attribute, as the app wrote it: the src property resolves a bare "/favicon.svg"
 * to the same URL as appUrl()'s at the root base, and only the attribute tells the
 * absolute address under the base from one that would skip a ReverseProxy:PathBase. */
const headerHome = `(() => {
  const link = document.querySelector("header > div > a");
  const icon = link.firstElementChild;
  const r = icon?.getBoundingClientRect();
  const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT, (n) => n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP);
  const range = document.createRange();
  range.selectNodeContents(walker.nextNode());
  return {
    icon: icon && {
      tag: icon.tagName,
      alt: icon.getAttribute("alt"),
      src: icon.getAttribute("src") === new URL("favicon.svg", document.baseURI).href ? "the favicon, under the base" : icon.getAttribute("src"),
      loaded: icon.complete && icon.naturalWidth > 0,
      width: r.width,
      height: r.height,
    },
    iconLeft: r?.left,
    nameLeft: range.getBoundingClientRect().left,
  };
})()`;

/** The toolbar's visible controls in order, each by its name and box, with the window's and
 * the page's widths. */
const toolbarRow = `(() => {
  const controls = [...document.querySelector("#personSearch").closest("header").querySelectorAll("input, button")]
    .filter((e) => e.offsetParent !== null)
    .map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.textContent.trim() || e.getAttribute("aria-label"), top: r.top, left: r.left, right: r.right };
    });
  return { controls, innerWidth, scrollWidth: document.documentElement.scrollWidth };
})()`;

test(
  "[UI-13] [UI-18] the header and toolbar hold still as the web font arrives; the toolbar is one row at 1366 px and at 1280 px, with search, Sort and Filter as icons, and wraps whole at 600 px",
  flow(async () => {
    await openCalendar();
    await assertHoldsStill();

    // The app's icon before the deployment's name, sized in the markup so that the name
    // stays put whichever face it is in (docs/decisions/0031).
    const { webFont, fallback } = await inBothFaces(() => page.evaluate(headerHome));
    assert.deepEqual(
      webFont.icon,
      { tag: "IMG", alt: "", src: "the favicon, under the base", loaded: true, width: 28, height: 28 },
      "the header's icon",
    );
    assert.ok(webFont.nameLeft > webFont.iconLeft + webFont.icon.width, "the name does not follow the icon");
    assert.deepEqual(fallback, webFont, "the header's icon and name in the fallback face");

    // One width for the three, which keeps them in one row on a 1920 px window
    // (docs/decisions/0029).
    assert.equal(await page.evaluate(`innerWidth`), 1920, "the window's width");
    const boxes = await page.evaluate(`["#personSearch", '[data-perf="sort"] > button', '[data-perf="filter"] > button']
      .map((selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { selector, width: r.width, top: r.top };
      })`);
    const [{ width, top }] = boxes;
    assert.deepEqual(boxes, boxes.map(({ selector }) => ({ selector, width, top })), "search, Sort and Filter");

    // From a 1366 px window up, all six controls share one row, from one edge of the toolbar
    // to the other, and nothing runs past the window (docs/decisions/0031).
    const height = await page.evaluate(`innerHeight`);
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1366, height, deviceScaleFactor: 1, mobile: false });
    try {
      await page.frames(2);
      const row = await page.evaluate(toolbarRow);
      const { controls } = row;
      assert.deepEqual(
        controls.slice(3).map((c) => c.name),
        ["Off today", "+ Add absence", "+ Add bank holiday"],
        "the toolbar's right group",
      );
      assert.equal(controls.length, 6, `the toolbar's controls: ${controls.map((c) => c.name)}`);
      assert.deepEqual(
        controls.map(({ name, top }) => ({ name, top })),
        controls.map(({ name }) => ({ name, top: controls[0].top })),
        "the toolbar's controls on one row at 1366 px",
      );
      assert.equal(row.innerWidth - controls.at(-1).right, controls[0].left, "the toolbar's right margin");
      assert.ok(row.scrollWidth <= row.innerWidth, `the page is ${row.scrollWidth} px wide in a ${row.innerWidth} px window`);

      // Below 1366 px search, Sort and Filter shrink to their icons, and the six stay on one
      // row (docs/decisions/0035).
      await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height, deviceScaleFactor: 1, mobile: false });
      await page.frames(2);
      const narrow = await page.evaluate(toolbarRow);
      assert.equal(narrow.controls.length, 6, `the toolbar's controls at 1280 px: ${narrow.controls.map((c) => c.name)}`);
      assert.deepEqual(
        narrow.controls.map(({ name, top }) => ({ name, top })),
        narrow.controls.map(({ name }) => ({ name, top: narrow.controls[0].top })),
        "the toolbar's controls on one row at 1280 px",
      );
      assert.deepEqual(await page.evaluate(leftControlWidths), [CONTROL_H, CONTROL_H, CONTROL_H], "the three at 1280 px");
      assert.equal(narrow.innerWidth - narrow.controls.at(-1).right, narrow.controls[0].left, "the toolbar's right margin at 1280 px");

      // When even the icons leave no room the row wraps, and the right group goes to the
      // next line as a whole, still at the right, rather than one button at a time
      // (docs/decisions/0031).
      await page.send("Emulation.setDeviceMetricsOverride", { width: 600, height, deviceScaleFactor: 1, mobile: false });
      await page.frames(2);
      const wrapped = await page.evaluate(toolbarRow);
      const [left, right] = [wrapped.controls.slice(0, 3), wrapped.controls.slice(3)];
      assert.deepEqual(
        wrapped.controls.map(({ name, top }) => ({ name, top })),
        wrapped.controls.map(({ name }, i) => ({ name, top: (i < 3 ? left : right)[0].top })),
        "the toolbar's two groups, each on one row, at 600 px",
      );
      assert.ok(right[0].top > left[0].top, `the right group at top ${right[0].top}, not below the left group at ${left[0].top}`);
      assert.equal(wrapped.innerWidth - right.at(-1).right, left[0].left, "the toolbar's right margin at 600 px");
    } finally {
      await page.send("Emulation.setDeviceMetricsOverride", { width: 1920, height, deviceScaleFactor: 1, mobile: false });
    }
  }),
);

/** A control's height, which is also the side of search, Sort and Filter shrunk to their
 * icons (docs/decisions/0035). */
const CONTROL_H = 30;
/** The full width of search, Sort and Filter (docs/decisions/0029). */
const TOOLBAR_CONTROL_W = 264;

/** The widths of the calendar's search box, Sort and Filter, in that order. */
const leftControlWidths = `["#personSearch", '[data-perf="sort"]', '[data-perf="filter"]']
  .map((s) => document.querySelector(s).getBoundingClientRect().width)`;

test(
  "[UI-18] below 1366 px search, Sort and Filter are icons that take their full width while focused, open or holding a query, and Sort and Filter mark a setting away from its default",
  flow(async () => {
    await openCalendar();
    const sortKey = `${STORAGE_PREFIX}teamSortMode`;
    const filterKey = `${STORAGE_PREFIX}teamRegionFilter`;
    const [width, height] = await page.evaluate(`[innerWidth, innerHeight]`);
    const setWidth = async (at) => {
      await page.send("Emulation.setDeviceMetricsOverride", { width: at, height, deviceScaleFactor: 1, mobile: false });
      await page.frames(2);
    };
    const widths = () => page.evaluate(leftControlWidths);
    const tops = `[...document.querySelector("#personSearch").closest("header").querySelectorAll("input, button")]
      .filter((e) => e.offsetParent !== null).map((e) => e.getBoundingClientRect().top)`;
    const oneRow = async (what) => {
      const all = await page.evaluate(tops);
      assert.deepEqual(all, all.map(() => all[0]), `the toolbar on one row ${what}`);
    };
    const blur = () => page.evaluate(`document.activeElement?.blur()`);
    const tooltipOf = (selector) =>
      page.evaluate(`document.querySelector(${JSON.stringify(selector)}).closest("[data-tooltip]")?.dataset.tooltip ?? null`);
    // The dot a collapsed Sort or Filter carries, the one span its root holds beside the button.
    const dotShown = (perf) =>
      page.evaluate(`(() => {
        const dot = document.querySelector('[data-perf="${perf}"] > span');
        return !!dot && getComputedStyle(dot).display !== "none";
      })()`);
    const sortButton = `[data-perf="sort"] > button`;
    try {
      await page.evaluate(`localStorage.removeItem(${JSON.stringify(sortKey)});
        localStorage.removeItem(${JSON.stringify(filterKey)})`);
      await page.navigate(APP_URL.href);
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });
      await blur();

      // Wide: full width, and no tooltip that only repeats what the control says.
      assert.deepEqual(await widths(), [TOOLBAR_CONTROL_W, TOOLBAR_CONTROL_W, TOOLBAR_CONTROL_W], "the three at 1920 px");
      assert.equal(await tooltipOf("#personSearch"), null, "the search box's tooltip at 1920 px");
      assert.equal(await tooltipOf('[data-perf="filter"] > button'), null, "Filter's tooltip at 1920 px");

      await setWidth(1280);
      assert.deepEqual(await widths(), [CONTROL_H, CONTROL_H, CONTROL_H], "the three at 1280 px");
      // Only the icon is drawn, and the buttons are still named by their labels. The box's
      // placeholder needs nothing: its padding is wider than the box, so no text is drawn.
      const drawn = await page.evaluate(`(() => {
        const input = document.querySelector("#personSearch");
        const kbd = input.parentElement.querySelector("kbd");
        const label = (perf) => document.querySelector('[data-perf="' + perf + '"] .truncate');
        return {
          hint: kbd ? getComputedStyle(kbd).display : "none",
          sortLabel: label("sort").getBoundingClientRect().width <= 1,
          filterLabel: label("filter").getBoundingClientRect().width <= 1,
          chevrons: [...document.querySelectorAll('[data-perf] > button > svg')]
            .map((svg) => getComputedStyle(svg).display),
          sortName: document.querySelector('${sortButton}').textContent.trim(),
        };
      })()`);
      assert.deepEqual(
        drawn,
        {
          hint: "none",
          sortLabel: true,
          filterLabel: true,
          chevrons: ["none", "none"],
          sortName: "Sort: Me first, then name",
        },
        "what the three draw at 1280 px",
      );
      assert.equal(await tooltipOf("#personSearch"), `Search people (${process.platform === "darwin" ? "⌘K" : "Ctrl K"})`, "the search box's tooltip");
      assert.equal(await tooltipOf('[data-perf="filter"] > button'), "Filter", "Filter's tooltip");
      assert.equal(await tooltipOf(sortButton), "Sort: Me first, then name", "Sort's tooltip");
      assert.deepEqual([await dotShown("sort"), await dotShown("filter")], [false, false], "the dots at their defaults");

      // Focused, the box is full width, and the row is still one row.
      await focusOn("#personSearch");
      assert.deepEqual(await widths(), [TOOLBAR_CONTROL_W, CONTROL_H, CONTROL_H], "the focused search box");
      await oneRow("with the search box focused");
      await blur();
      assert.deepEqual(await widths(), [CONTROL_H, CONTROL_H, CONTROL_H], "the search box left");

      // Ctrl+K reaches it from anywhere and opens it too.
      await pressCtrl("k");
      assert.deepEqual(await widths(), [TOOLBAR_CONTROL_W, CONTROL_H, CONTROL_H], "the search box after Ctrl+K");

      // A query keeps it open after the focus has gone, since a query out of sight would be a
      // filter out of sight.
      await page.send("Input.insertText", { text: "E2E" });
      await blur();
      assert.deepEqual(await widths(), [TOOLBAR_CONTROL_W, CONTROL_H, CONTROL_H], "the search box holding a query");
      await focusOn("#personSearch");
      await press("Escape");
      await blur();
      assert.deepEqual(await widths(), [CONTROL_H, CONTROL_H, CONTROL_H], "the search box emptied");

      // Clicked with the search box open, in a browser that does not focus a button on
      // click (Safari, Firefox on a Mac), imitated here: the box loses the focus and shrinks,
      // and Sort, no longer under the pointer unless it grows while pressed, would miss
      // the click.
      await focusOn("#personSearch");
      await page.evaluate(`document.querySelector('${sortButton}').addEventListener("mousedown", (e) => {
        e.preventDefault();
        document.activeElement?.blur();
      }, { once: true })`);
      await page.click(sortButton);
      await page.waitFor(`document.querySelector('[data-perf="sort-name"]')`, {
        what: "the sort panel, clicked from the search box without taking the focus",
      });
      await press("Escape");
      await blur();
      assert.deepEqual(await widths(), [CONTROL_H, CONTROL_H, CONTROL_H], "Sort closed again");

      // Sort open: full width while its panel is, with the panel under it.
      await page.click(sortButton);
      await page.waitFor(`document.querySelector('[data-perf="sort-name"]')`, { what: "the sort panel" });
      assert.deepEqual(await widths(), [CONTROL_H, TOOLBAR_CONTROL_W, CONTROL_H], "Sort open");
      const [panelLeft, sortLeft] = await page.evaluate(`[
        document.querySelector('[data-perf="sort-name"]').parentElement.getBoundingClientRect().left,
        document.querySelector('[data-perf="sort"]').getBoundingClientRect().left]`);
      assert.equal(panelLeft, sortLeft, "the sort panel's left edge");
      await page.click('[data-perf="sort-name"]');
      await blur();
      assert.deepEqual(await widths(), [CONTROL_H, CONTROL_H, CONTROL_H], "Sort closed");
      assert.deepEqual([await dotShown("sort"), await dotShown("filter")], [true, false], "the dots with the sort by name");

      // A region filter marks Filter.
      await page.evaluate(`localStorage.setItem(${JSON.stringify(filterKey)}, '["R0"]')`);
      await page.navigate(APP_URL.href);
      await page.waitFor(`document.querySelector('[data-perf="filter"] > button')?.textContent.trim() === "Filter: 1 region"`, {
        what: "the region filter",
      });
      await blur();
      assert.deepEqual([await dotShown("sort"), await dotShown("filter")], [true, true], "the dots with a region filter");
      assert.equal(await tooltipOf('[data-perf="filter"] > button'), "Filter: 1 region", "Filter's tooltip with a region");

      // Wide again, no dot: the label says it.
      await setWidth(1920);
      assert.deepEqual([await dotShown("sort"), await dotShown("filter")], [false, false], "the dots at 1920 px");
    } finally {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await page.evaluate(`localStorage.removeItem(${JSON.stringify(sortKey)});
        localStorage.removeItem(${JSON.stringify(filterKey)})`);
    }
  }),
);

// The light and dark choice has a fixed width, as it had in the header before it moved to the
// profile page (docs/decisions/0029), so it is measured as the header is, in both faces.
test(
  "[UI-13] on the profile page, the light and dark choice holds still in either face and fits its labels in the web font, and the form's labels are level with fields that focus at once",
  flow(async () => {
    await openProfile();
    await page.waitFor(`document.querySelector("main #homeRegion")`, { what: "the profile form" });
    assert.deepEqual(await assertHoldsStill(controlsAt(themeButton)), ["System", "Light", "Dark"]);
    await assertLabelsLevel("main", "the profile page");
    await assertFocusInstant("main", "the profile page");
  }),
);

/** Where each part of the calendar page starts: the header's name, the toolbar's search box,
 * the grid's first scroll button, the legend's row and the footer's first line. */
const pageEdges = `(() => {
  const left = (e) => e.getBoundingClientRect().left;
  const findToday = [...document.querySelectorAll("main button")]
    .find((b) => b.textContent.trim() === "Find today");
  return {
    header: left(document.querySelector("header > div > a")),
    toolbar: left(document.querySelector("#personSearch")),
    scrollButton: left(document.querySelector('button[aria-label="Scroll left"]')),
    // The row the legend shares with Find me and Find today, which sit in a group of
    // their own at its right.
    legend: left(findToday.parentElement.parentElement),
    footer: left(document.querySelector("footer > div > :first-child")),
  };
})()`;

// Below 1920 px the page is the window's width; above, each part is held to 1920 px, with its
// side padding inside that limit (docs/decisions/0030).
test(
  "[UI-13] the calendar, its legend and its toolbar start where the header and the footer do, at 1440 px and at 2400 px, and the toolbar is on the page's own background",
  flow(async () => {
    await openCalendar();
    // A row on the page like the grid under it, not a band of the header's gray
    // (docs/decisions/0035).
    assert.equal(
      await page.evaluate(`getComputedStyle(document.querySelector("main header")).backgroundColor`),
      "rgba(0, 0, 0, 0)",
      "the toolbar's background",
    );
    const [width, height] = await page.evaluate(`[innerWidth, innerHeight]`);
    try {
      for (const at of [1440, 2400]) {
        await page.send("Emulation.setDeviceMetricsOverride", {
          width: at,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await page.frames(2);
        const edges = await page.evaluate(pageEdges);
        const { header } = edges;
        assert.deepEqual(edges, Object.fromEntries(Object.keys(edges).map((k) => [k, header])), `at ${at} px`);
      }
    } finally {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    }
  }),
);

/** The footer as a member reads it: whether the mark is drawn in the attribution, the
 * attribution's text, and each link after it, by its text and where it goes. */
const footerAsRead = `(() => {
  const [attribution, links] = document.querySelector("footer > div").children;
  return {
    mark: attribution.querySelector("svg") !== null,
    attribution: attribution.textContent.replace(/\\s+/g, " ").trim(),
    links: [...links.querySelectorAll("a")].map((a) => ({ text: a.textContent.trim(), href: a.href })),
  };
})()`;

// The footer keeps the product's attribution, which is one of the licensor's notices
// (NOTICE.txt), then the links a member of a hosted app needs, in this order; Contact is
// Team:SupportUrl's. The license is no longer linked, and is still served
// (docs/decisions/0031).
test(
  "[UI-15] the footer keeps the attribution, then Help, Privacy, Terms, Contact and the version",
  flow(async () => {
    await openCalendar();
    const footer = await page.evaluate(footerAsRead);
    assert.ok(footer.mark, "no mark in the footer's attribution");
    assert.equal(footer.attribution, `Vacas · © ${new Date().getFullYear()} Sergio Y. Lee`, "the footer's attribution");
    const { version } = JSON.parse(readFileSync(new URL("../../src/Web/package.json", import.meta.url), "utf8"));
    const repository = "https://github.com/yergios/vacas/blob/master/";
    assert.deepEqual(
      footer.links,
      [
        { text: "Help", href: `${repository}docs/user-guide.md` },
        { text: "Privacy", href: new URL("privacy", APP_URL).href },
        { text: "Terms", href: new URL("terms", APP_URL).href },
        { text: "Contact", href: "mailto:support@example.local" },
        { text: `v${version}`, href: `${repository}CHANGELOG.md` },
      ],
      "the footer's links",
    );
    const license = await fetch(new URL("LICENSE.txt", APP_URL));
    assert.equal(license.status, 200, "/LICENSE.txt");
    assert.match(await license.text(), /^Elastic License 2\.0\n/, "/LICENSE.txt");
  }),
);

// One search box, on every page that has one (docs/decisions/0034), and Find date beside it on
// the calendar. Each one's icon answers the pointer by its color alone, turning to ink as the
// field eases to the surface's background: it does not grow.
test(
  "[UI-13] each search box and Find date focus at once, and their icons turn to ink on hover without growing",
  flow(async () => {
    const fields = [
      ...searchPages.map((searchPage) => ({ ...searchPage, box: `#${searchPage.search}` })),
      { ...searchPages[0], what: "Find date on the calendar", box: '[data-perf="find-date"]' },
    ];
    for (const field of fields) {
      const { what, box } = field;
      await openSearchPage(field);
      const focusable = await assertFocusInstant("main", what);
      const id = await page.evaluate(`document.querySelector(${JSON.stringify(box)}).id`);
      assert.ok(focusable.includes(id), `the field is not among the fields of ${what}: ${focusable}`);

      const icon = `getComputedStyle(document.querySelector(${JSON.stringify(`${box} ~ svg`)}))`;
      const ink = await tokenColor("ink");
      const center = await page.evaluate(`(() => {
        const r = document.querySelector(${JSON.stringify(box)}).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      try {
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...center });
        // Its color changes over as long as a scale would: once it is ink, a growth would be
        // over too.
        await page.waitFor(`${icon}.color === ${JSON.stringify(ink)}`, { what: `the icon turned to ink on hover on ${what}` });
        await page.frames(2);
        const { scale, transform } = await page.evaluate(`(() => { const s = ${icon}; return { scale: s.scale, transform: s.transform }; })()`);
        assert.equal(scale, "none", `the icon's scale on hover on ${what}`);
        assert.ok(!/^matrix\((?!1, 0, 0, 1,)/.test(transform), `the icon's transform on hover on ${what}: ${transform}`);
      } finally {
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
      }
    }
  }),
);

test(
  "[UI-16] Ctrl+K focuses the search box on the calendar, the People page and the Audit log, with Caps Lock but not with Shift or Alt, and not while a dialog is open",
  flow(async () => {
    const focused = `document.activeElement?.id`;
    for (const searchPage of searchPages) {
      await openSearchPage(searchPage);
      await page.evaluate(`document.activeElement?.blur()`);
      await pressCtrl("k");
      assert.equal(await page.evaluate(focused), searchPage.search, `Ctrl+K on ${searchPage.what}`);
    }

    // Caps Lock makes the key upper case and is still the shortcut; Shift or Alt held is
    // another, left to the browser: Firefox's web console is Ctrl+Shift+K (docs/decisions/0044).
    await openCalendar();
    await page.evaluate(`window.addEventListener("keydown", (e) => (window.e2eKeyTaken = e.defaultPrevented))`);
    for (const [what, letter, modifiers, taken] of [
      ["Ctrl+K with Caps Lock", "K", 0, true],
      ["Ctrl+Shift+K", "k", SHIFT, false],
      ["Ctrl+Alt+K", "k", ALT, false],
    ]) {
      await page.evaluate(`document.activeElement?.blur()`);
      await pressCtrl(letter, modifiers);
      assert.deepEqual(
        { focused: await page.evaluate(focused), taken: await page.evaluate(`window.e2eKeyTaken`) },
        { focused: taken ? "personSearch" : "", taken },
        what,
      );
    }

    // An open floating panel goes with the focus, rather than float on over the page: the
    // People page's region filter here, the calendar's Sort and Filter the same way.
    await openSearchPage(searchPages[1]);
    await page.click("#peopleRegionFilter");
    await page.waitFor(`document.querySelector("#peopleRegionFilter[aria-expanded=true]")`, {
      what: "the region filter's panel",
    });
    await pressCtrl("k");
    assert.equal(await page.evaluate(focused), "peopleSearch", "Ctrl+K with the region panel open");
    await page.waitFor(`document.querySelector("#peopleRegionFilter[aria-expanded=false]")`, {
      what: "Ctrl+K to close the region filter's panel",
    });

    // A dialog owns the keyboard: the shortcut leaves the focus in it.
    await openCalendar();
    await page.click("header button", { text: "+ Add absence" });
    await page.waitFor(modalOpen, { what: "the add absence dialog" });
    await focusOn("[aria-modal=true] input");
    await pressCtrl("k");
    assert.ok(
      await page.evaluate(`!!document.activeElement.closest("[aria-modal=true]")`),
      `Ctrl+K with a dialog open moved the focus to ${await page.evaluate(focused)}`,
    );
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });
  }),
);

test(
  "[UI-17] Find me is as wide as Find today, clears the search and the region filter, keeps the sort and the period, brings your own row into view and pulses it twice, also when pressed while the period loads",
  flow(async () => {
    // Enough people before "E2E Member" by name to put that row well below the grid's
    // first screen, sorted by name and filtered to a region nobody is in, both kept by the
    // browser as choices in the panels are.
    const created = [];
    for (let i = 0; i < 60; i++) {
      const name = `Aaa Filler ${String(i).padStart(2, "0")}`;
      const { status, body } = await api(APP_URL, "api/admin/people", {
        method: "POST",
        body: JSON.stringify({ username: `filler${i}`, displayName: name }),
      });
      assert.equal(status, 201, `creating ${name}`);
      created.push(body.id);
    }
    const sortKey = `${STORAGE_PREFIX}teamSortMode`;
    const filterKey = `${STORAGE_PREFIX}teamRegionFilter`;
    try {
      await page.evaluate(`localStorage.setItem(${JSON.stringify(sortKey)}, '"name"');
        localStorage.setItem(${JSON.stringify(filterKey)}, '["R0"]')`);
      await page.navigate(APP_URL.href);
      const filterLabel = `document.querySelector('[data-perf="filter"] > button')?.textContent.trim()`;
      await page.waitFor(`${filterLabel} === "Filter: 1 region"`, { what: "the region filter" });
      // One fixed width for the pair, so neither moves the other when the web font arrives
      // (docs/decisions/0035).
      const widths = await page.evaluate(`["Find me", "Find today"].map((name) =>
        [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === name)
          .getBoundingClientRect().width)`);
      assert.equal(widths[0], widths[1], `Find me ${widths[0]} px wide, Find today ${widths[1]} px`);
      // Another period than today's, which Find me is to keep.
      const later = String(new Date().getFullYear() + 2);
      await findDate(later, `${later}-01-01`, "left");
      const periodShown = `(() => {
        const g = document.querySelector("[role=grid]");
        return { colCount: g.getAttribute("aria-colcount"), scrollLeft: g.scrollLeft,
          first: document.querySelector('[role=columnheader][aria-colindex="2"]')?.parentElement
            .querySelector("div:not([role]):not(.border-today)")?.textContent.trim() };
      })()`;
      const nextYear = await page.evaluate(periodShown);
      await focusOn("#personSearch");
      await page.send("Input.insertText", { text: "Filler" });
      await page.waitFor(`!document.querySelector(".calendar-mine")`, { what: "your row hidden" });

      await page.click("main button", { text: "Find me" });
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row back" });
      assert.equal(await page.evaluate(`document.querySelector("#personSearch").value`), "", "the search");
      assert.equal(await page.evaluate(filterLabel), "Filter", "the region filter");
      assert.equal(
        await page.evaluate(`document.querySelector('[data-perf="sort"] > button').textContent.trim()`),
        "Sort: Name",
        "the sort",
      );
      assert.deepEqual(await page.evaluate(periodShown), nextYear, "the period");
      // Inside the grid's scroller, below its sticky day header.
      const rowInView = `(() => {
        const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
        const grid = document.querySelector("[role=grid]").getBoundingClientRect();
        const header = document.querySelector("[role=grid] [role=row]").getBoundingClientRect();
        return mine.top >= header.bottom && mine.bottom <= grid.bottom;
      })()`;
      await page.waitFor(rowInView, { what: "your own row in view" });

      // Then it pulses twice, under the three flashes a second WCAG 2.3.1 allows
      // (docs/decisions/0036). Read paused, so the one-second animation cannot end first.
      const pulse = `(() => {
        const el = document.querySelector(".calendar-mine-pulse");
        const [animation] = el?.getAnimations() ?? [];
        if (!animation) return { element: !!el, animation: null };
        const opacities = animation.effect.getKeyframes().map((k) => Number(k.opacity));
        const perRun = opacities.filter((o, i) => o > 0 && o > (opacities[i - 1] ?? 0) && o >= (opacities[i + 1] ?? 0)).length;
        // Over all the animation's runs: a second run would pulse twice more.
        const { iterations, duration } = animation.effect.getTiming();
        return { element: true, animation: { peaks: perRun * iterations, perSecond: perRun / (duration / 1000) } };
      })()`;
      await page.send("Animation.enable");
      await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
      let pulsed;
      try {
        await page.click("main button", { text: "Find me" });
        await page.waitFor(`document.querySelector(".calendar-mine-pulse")`, { what: "the pulse" });
        pulsed = await page.evaluate(pulse);
      } finally {
        await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
      }
      assert.equal(pulsed.animation?.peaks, 2, `the pulse: ${JSON.stringify(pulsed)}`);
      assert.ok(pulsed.animation.perSecond <= 3, `${pulsed.animation.perSecond} pulses a second`);

      // Once it has run it is gone, and hiding and showing the row again, which builds its
      // overlay again, does not replay it: only a press pulses.
      await page.waitFor(`!document.querySelector(".calendar-mine-pulse")`, { what: "the pulse gone once run" });
      await focusOn("#personSearch");
      await page.send("Input.insertText", { text: "Filler" });
      await page.waitFor(`!document.querySelector(".calendar-mine")`, { what: "your row hidden again" });
      await press("Escape");
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your row back" });
      await page.frames(2);
      assert.equal(await page.evaluate(`!!document.querySelector(".calendar-mine-pulse")`), false, "a pulse with no press");

      // Nor does a pulse cut short, its row hidden before it ended (docs/decisions/0043). Held
      // paused, it cannot end on its own.
      await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
      try {
        await page.click("main button", { text: "Find me" });
        await page.waitFor(`document.querySelector(".calendar-mine-pulse")`, { what: "the pulse" });
        await focusOn("#personSearch");
        await page.send("Input.insertText", { text: "Filler" });
        await page.waitFor(`!document.querySelector(".calendar-mine")`, { what: "your row hidden as it pulses" });
        await press("Escape");
        await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your row back" });
        await page.frames(2);
        assert.equal(await page.evaluate(`!!document.querySelector(".calendar-mine-pulse")`), false, "a pulse cut short, back with no press");
      } finally {
        await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
      }

      // Under reduced motion it scrolls and does not pulse.
      await page.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      });
      try {
        await page.click("main button", { text: "Find me" });
        await page.frames(2);
        assert.deepEqual(await page.evaluate(pulse), { element: false, animation: null }, "the pulse under reduced motion");
      } finally {
        await page.send("Emulation.setEmulatedMedia", { features: [] });
      }

      // Pressed while the period is still loading, with only the skeleton's rows to scroll,
      // it scrolls once the rows are there. The period's first range of absences is held in
      // the network until then, and the cache that would paint them at once is emptied
      // first.
      await page.evaluate(`Object.keys(localStorage)
        .filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}absences:`)}))
        .forEach((k) => localStorage.removeItem(k))`);
      const [year, quarter] = periodQuarters()[0].split("-Q").map(Number);
      const firstRange = `${year}-${String((quarter - 1) * 3 + 1).padStart(2, "0")}-01`;
      await page.send("Fetch.enable", { patterns: [{ urlPattern: `*/api/absences?from=${firstRange}*` }] });
      try {
        const paused = page.once("Fetch.requestPaused", { what: "the request for the period's first quarters to pause" });
        await page.navigate(APP_URL.href);
        const { requestId } = await paused;
        await page.waitFor(
          `[...document.querySelectorAll("main button")].some((b) => b.textContent.trim() === "Find me" && !b.disabled)`,
          { what: "Find me enabled while the period loads" },
        );
        assert.ok(await page.evaluate(`!document.querySelector(".calendar-mine")`), "the period had loaded");
        await page.click("main button", { text: "Find me" });
        await page.send("Fetch.continueRequest", { requestId });
      } finally {
        await page.send("Fetch.disable");
      }
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row once loaded" });
      await page.waitFor(rowInView, { what: "your own row in view once loaded" });
    } finally {
      await page.evaluate(`localStorage.removeItem(${JSON.stringify(sortKey)});
        localStorage.removeItem(${JSON.stringify(filterKey)})`);
      for (const id of created) await api(APP_URL, `api/admin/people/${id}`, { method: "DELETE" });
    }
  }),
);

/** The year in the grid's corner, and the year of the day at the center of the grid's day
 * area, read from that day's header. */
const yearsShown = `(() => {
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

// The year in view is in the grid's corner, above "Team": level with the month labels, as the
// day header is with "Team", and no part of the corner's column header (docs/decisions/0042).
test(
  "[UI-28] the grid's corner shows the year at the center of the view, level with the month labels and above Team, following the scroll across 1 January without moving, and named apart from Team",
  flow(async () => {
    await openCalendar();
    const start = periodStart();
    const yearOfCol = (col) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + col - 2, 12).getFullYear();
    // Where the year's band and its digits are, against a month label and the day header.
    const corner = `(() => {
      const g = document.querySelector("[role=grid]");
      const box = (e) => {
        const r = e.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const [team, day] = g.querySelectorAll("[role=columnheader]");
      const year = document.querySelector('[data-perf="view-year"]');
      return {
        band: box(year),
        digits: box(year.lastElementChild),
        text: year.textContent.replace(/\\s+/g, " ").trim(),
        team: box(team),
        day: box(day),
        month: box(g.querySelector("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")),
      };
    })()`;

    const [team] = await accessibility(`[document.querySelector("[role=grid] [role=columnheader]")]`);
    assert.equal(team.name, "Team", "the corner's column header's name");

    // 1 January at the center of the view, then the day before it: the first at least three
    // months into the period, away from its start, which at rest would grow the period (UI-30)
    // and move the columns.
    const newYear = new Date(start.getFullYear() + (start.getMonth() > 9 ? 2 : 1), 0, 1, 12);
    await showDay(isoOf(newYear));
    const at = await page.evaluate(corner);
    const shownAt = await page.evaluate(yearsShown);
    assert.equal(yearOfCol(shownAt.col), newYear.getFullYear(), "1 January is not at the center of the view");
    assert.equal(shownAt.year, String(newYear.getFullYear()), "the corner's year with 1 January at the center");
    assert.equal(at.text, `Year in view ${newYear.getFullYear()}`, "what the corner's year reads as");
    assert.deepEqual([at.band.top, at.band.bottom], [at.month.top, at.month.bottom], "the year is not level with the month labels");
    assert.equal(at.team.top, at.day.top, "Team is not level with the day header");
    assert.ok(at.band.left >= at.team.left && at.band.right <= at.team.right, "the year is not in the corner, above Team");

    const day = at.day.right - at.day.left;
    await page.evaluate(`document.querySelector("[role=grid]").scrollLeft -= ${day}`);
    await page.frames(3);
    const before = await page.evaluate(corner);
    const shownBefore = await page.evaluate(yearsShown);
    assert.equal(yearOfCol(shownBefore.col), newYear.getFullYear() - 1, "31 December is not at the center of the view");
    assert.equal(shownBefore.year, String(newYear.getFullYear() - 1), "the corner's year with 31 December at the center");
    // A fixed width of tabular digits: the change moves nothing.
    assert.deepEqual(before.band, at.band, "the year's band moved as the year changed");
    assert.deepEqual(before.digits, at.digits, "the year's digits moved as the year changed");
  }),
);

/** The period around the day `iso` (UI-22, UI-27): its first day, at midday, and how many
 * days it holds. */
function periodAroundDay(iso) {
  const [y, m] = iso.split("-").map(Number);
  const start = new Date(y, m - 1 - 3, 1, 12);
  return { start, days: Math.round((new Date(y, m - 1 + 13, 1, 12) - start) / 86_400_000) };
}

/** The column index of the day `iso` in a period from `start`, the names column first. */
function colIn(iso, start) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - start) / 86_400_000) + 2;
}

/** Where the day header of column `col` is, null while it is not rendered: its center from
 * the center of the grid's view, and its left edge from the day area's. */
const dayPlace = (col) => `(() => {
  const g = document.querySelector("[role=grid]");
  const h = g.querySelector('[role=columnheader][aria-colindex="${col}"]');
  if (!h) return null;
  const r = h.getBoundingClientRect();
  const view = g.getBoundingClientRect().left + g.clientLeft;
  const dayArea = g.querySelector("[role=columnheader]").getBoundingClientRect().right;
  return { center: r.left + r.width / 2 - (view + g.clientWidth / 2), left: r.left - dayArea };
})()`;

const findField = `document.querySelector('[data-perf="find-date"]')`;

/** Types `text` into Find date in place of what it holds. */
async function typeDate(text) {
  await focusOn('[data-perf="find-date"]');
  await page.evaluate(`${findField}.select()`);
  await page.send("Input.insertText", { text });
}

// prettier-ignore
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The tooltip of the month label over the column `col`, which names its month and year. */
const monthOver = (col) => `(() => {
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
async function findDate(text, first, at, { loaded = true } = {}) {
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

/** What Find date shows at its right: its shortcut while empty, and the preview of what Enter
 * would find, with whether it offers the Enter hint. */
const findPreview = `(() => {
  const wrapper = ${findField}.parentElement;
  const preview = wrapper.querySelector(":scope > span:not(.sr-only)");
  return {
    shortcut: wrapper.querySelector(":scope > kbd")?.textContent.trim() ?? null,
    preview: preview ? preview.firstChild.textContent.trim() : null,
    enter: !!preview?.querySelector("kbd"),
  };
})()`;

/** The grid's period and horizontal place. */
const gridAt = `(() => {
  const g = document.querySelector("[role=grid]");
  return { colCount: g.getAttribute("aria-colcount"), left: g.scrollLeft, top: g.scrollTop };
})()`;

// "Find date", beside "Find me" and "Find today", in place of the year control: a day, a
// month or a year typed year first, or a month by its English name, and Enter goes to the
// period around its first day, a day centered and a month or a year from its first day at
// the left edge (docs/decisions/0042, docs/decisions/0044). Enter with nothing in it does
// what "Find today" does, and "Find today" clears it. A change of period by it or by "Find
// today" keeps the grid's vertical position, across the skeleton a period with nothing cached
// shows (docs/decisions/0036, docs/decisions/0039).
test(
  "[UI-25] [UI-27] [UI-21] Find date, before Find me, goes to each form it takes, previews what Enter would find or why not, refuses and marks 12/12/2026, finds today on an empty Enter, and Find today clears it, keeping the vertical position",
  flow(async () => {
    const created = await addFillers(60, "place");
    try {
      await openCalendar();
      const grid = `document.querySelector("[role=grid]")`;
      await page.waitFor(`Number(${grid}.getAttribute("aria-rowcount")) > 60`, { what: "the people added" });
      await page.evaluate(`${grid}.scrollTop = 600`);
      await page.frames(2);
      const top = await page.evaluate(`${grid}.scrollTop`);
      assert.ok(top > 0, "the grid did not scroll down");

      // In place of the year control, before Find me, and named.
      assert.equal(await page.evaluate(`document.querySelectorAll('[data-perf^="year-"]').length`), 0, "a year control");
      assert.deepEqual(
        await page.evaluate(`[...[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Find today")
          .parentElement.querySelectorAll("input, button")].map((e) => e.getAttribute("aria-label") ?? e.textContent.trim())`),
        ["Find date", "Find me", "Find today"],
        "the row under the grid",
      );
      assert.deepEqual(
        await page.evaluate(`(() => { const f = ${findField}; return { type: f.type, placeholder: f.placeholder, enterKeyHint: f.enterKeyHint }; })()`),
        { type: "text", placeholder: "yyyy/mm/dd or month", enterKeyHint: "go" },
        "the field",
      );
      const shortcut = await page.evaluate(`navigator.userAgent.includes("Mac") ? "⌘G" : "Ctrl G"`);
      assert.deepEqual(await page.evaluate(findPreview), { shortcut, preview: null, enter: false }, "the field empty");

      // A fixed width that holds the placeholder and the shortcut in either face, so the web
      // font's arrival moves nothing in the row (docs/decisions/0035): the placeholder's text,
      // written in as a value without telling the page, fits the field's padding.
      const row = controlsAt('main div:has(> div > [data-perf="find-date"]) :is(input, button)');
      const placeholderFits = `(() => {
        const f = ${findField};
        f.value = f.placeholder;
        const fits = f.scrollWidth <= f.clientWidth;
        f.value = "";
        return fits;
      })()`;
      const faces = await inBothFaces(async () => ({ row: await page.evaluate(row), fits: await page.evaluate(placeholderFits) }));
      const boxes = (controls) => controls.map(({ name, left, width }) => ({ name, left, width }));
      assert.deepEqual(boxes(faces.fallback.row), boxes(faces.webFont.row), "the row under the grid in either face");
      assert.deepEqual([faces.webFont.fits, faces.fallback.fits], [true, true], "the placeholder fits, in the web font and in the fallback face");

      // Its tooltip names it, its shortcut and the forms, and is its description.
      await focusOn('[data-perf="find-date"]');
      const tip = await page.waitFor(
        `(() => { const tip = document.querySelector("#app-tooltip"); return tip.dataset.shown === "true" && tip.textContent.trim(); })()`,
        { what: "Find date's tooltip" },
      );
      for (const part of ["Find date", shortcut, "yyyy/mm/dd", "yyyy/mm", "yyyy"])
        assert.ok(tip.includes(part), `the tooltip does not say "${part}": ${tip}`);
      // No word for today: Find today beside it is the way there (docs/decisions/0044).
      assert.ok(!/today/i.test(tip), `the tooltip names a word for today: ${tip}`);
      const [read] = await accessibility(`[${findField}]`);
      assert.deepEqual({ name: read.name, description: read.description.replace(/\s+/g, " ") }, { name: "Find date", description: tip.replace(/\s+/g, " ") }, "the field as read");

      // The preview: what Enter would find, in the app's English whatever the browser's
      // language, or why it would not (docs/decisions/0044).
      const yearInView = Number((await page.evaluate(yearsShown)).year);
      for (const [text, preview, enter] of [
        ["2027/3/15", "→ 15 March 2027", true],
        ["2027/3", "→ March 2027", true],
        ["2027", "→ 2027", true],
        ["June", `→ June ${yearInView}`, true],
        ["2027/2/30", "no such day", false],
        ["1899", "1900 to 2999", false],
        ["12/12/2026", "not a date", false],
        ["today", "not a date", false],
      ]) {
        await typeDate(text);
        await page.frames(1);
        assert.deepEqual(await page.evaluate(findPreview), { shortcut: null, preview, enter }, `the preview of "${text}"`);
      }

      // A refused text moves nothing and marks the field, until it is edited; 12/12/2026 is
      // refused, never guessed. Why is heard: it is the field's description, and is said by a
      // polite live region as Enter is refused, but not while typing, when the preview shows
      // it (docs/decisions/0044).
      const errorColor = await tokenColor("error");
      const marked = `(() => { const f = ${findField}; return { invalid: f.getAttribute("aria-invalid"), border: getComputedStyle(f).borderTopColor }; })()`;
      const said = `[...document.querySelectorAll('[aria-live]:not([aria-live="off"])')].map((e) => e.textContent.trim()).filter(Boolean)`;
      const described = async () => (await accessibility(`[${findField}]`))[0].description.replace(/\s+/g, " ");
      for (const [text, reason] of [
        ["12/12/2026", "not a date"],
        ["2027/2/30", "no such day"],
        ["1899", "1900 to 2999"],
        ["next week", "not a date"],
      ]) {
        const before = await page.evaluate(gridAt);
        await typeDate(text);
        await page.frames(1);
        assert.deepEqual(await page.evaluate(said), [], `what is said while "${text}" is typed`);
        assert.ok(!(await described()).includes(reason), `the field's description while "${text}" is typed: ${await described()}`);
        await press("Enter");
        await settle(NOTHING_HAPPENED_MS);
        assert.deepEqual(await page.evaluate(gridAt), before, `the grid after a find of "${text}"`);
        assert.deepEqual(await page.evaluate(marked), { invalid: "true", border: errorColor }, `the field after a find of "${text}"`);
        assert.deepEqual(await page.evaluate(said), [reason], `what is said as a find of "${text}" is refused`);
        assert.ok((await described()).startsWith(reason), `the field's description after a find of "${text}": ${await described()}`);
        // Enter again on the same text says it again: a new node in the live region.
        await page.evaluate(`document.querySelector('[aria-live="polite"]').firstElementChild.dataset.e2e = "said"`);
        await press("Enter");
        await page.frames(1);
        assert.equal(
          await page.evaluate(`document.querySelector('[aria-live="polite"]').firstElementChild?.dataset.e2e ?? null`),
          null,
          `what is said as a find of "${text}" is refused again`,
        );
        await page.send("Input.insertText", { text: "1" });
        await page.frames(1);
        assert.equal((await page.evaluate(marked)).invalid, null, `the mark once "${text}" is edited`);
        assert.deepEqual(await page.evaluate(said), [], `what is said once "${text}" is edited`);
        assert.ok(!(await described()).includes(reason), `the field's description once "${text}" is edited: ${await described()}`);
      }

      // Enter and Escape while an input method composes are the composition's: neither finds,
      // marks or clears (docs/decisions/0044).
      const composing = (key) => `${findField}.dispatchEvent(new KeyboardEvent("keydown", { key: "${key}", code: "${key}", isComposing: true, bubbles: true, cancelable: true }))`;
      for (const text of ["2029", "next week"]) {
        const before = await page.evaluate(gridAt);
        await typeDate(text);
        await page.evaluate(composing("Enter"));
        await settle(NOTHING_HAPPENED_MS);
        assert.deepEqual(await page.evaluate(gridAt), before, `the grid after an Enter composing "${text}"`);
        assert.equal((await page.evaluate(marked)).invalid, null, `the mark after an Enter composing "${text}"`);
        await page.evaluate(composing("Escape"));
        assert.equal(await page.evaluate(`${findField}.value`), text, `the field after an Escape composing "${text}"`);
      }
      // An empty Enter does what Find today does: today's column in the middle of the view,
      // pulsed, the vertical position kept, and the field cleared. White space alone is
      // nothing in it. It marks nothing.
      await press("Escape");
      assert.equal(await page.evaluate(`${findField}.value`), "", "Escape did not clear the field");
      const todayCol = colIn(isoOf(new Date()), periodStart());
      const todayPulse = `${findPulse}.filter((p) => p.part === "header" || p.part === "body").length === 2`;
      for (const text of ["", "  "]) {
        const what = text ? "an Enter on white space" : "an empty Enter";
        // Away from today, and from either end of the period, which it would grow (UI-30).
        await scrollGridTo(`(${grid}.scrollWidth - ${grid}.clientWidth) / 2`);
        await page.waitFor(`!document.querySelector(".calendar-find-pulse")`, { what: `no pulse before ${what}` });
        await typeDate(text);
        await press("Enter");
        await page.waitFor(`(() => { const p = ${dayPlace(todayCol)}; return p !== null && Math.abs(p.center) < 2; })()`, {
          what: `today at the center of the view after ${what}`,
        });
        await page.waitFor(todayPulse, { what: `today's column pulsed after ${what}` });
        assert.equal(await page.evaluate(`${grid}.getAttribute("aria-colcount")`), String(periodDays() + 1), `the period after ${what}`);
        assert.equal(await page.evaluate(`${grid}.scrollTop`), top, `the grid's vertical position after ${what}`);
        assert.equal(await page.evaluate(`${findField}.value`), "", `the field after ${what}`);
        assert.equal((await page.evaluate(marked)).invalid, null, `the mark after ${what}`);
      }

      // Each form, Enter, and the period around what was asked: a day centered, a month or a
      // year from its first day at the left edge, the vertical position kept. The case is
      // ignored, and the surrounding white space.
      const forms = [
        ["2027/3/15", "2027-03-15", "center"],
        ["2027-3/16", "2027-03-16", "center"],
        ["2028-04", "2028-04-01", "left"],
        ["2028/7", "2028-07-01", "left"],
        ["2029", "2029-01-01", "left"],
        [" SEPTEMBER 2028 ", "2028-09-01", "left"],
        ["2029 Mar.", "2029-03-01", "left"],
        // A month without a year is the one in the year in view, which the finds before have
        // moved from today's.
        ["may", null, "left"],
      ];
      for (const [text, wanted, at] of forms) {
        const inView = Number((await page.evaluate(yearsShown)).year);
        if (!wanted) assert.notEqual(inView, new Date().getFullYear(), `the year in view before a find of "${text}"`);
        const first = wanted ?? `${inView}-05-01`;
        await findDate(text, first, at);
        await page.frames(2);
        assert.equal(await page.evaluate(`${grid}.scrollTop`), top, `the grid's vertical position after a find of "${text}"`);
        // The text stays, and focusing the field again selects it.
        assert.equal(await page.evaluate(`${findField}.value`), text, `the field after a find of "${text}"`);
      }
      // Focused again, the field selects its text, so typing replaces it: focused as a keyboard
      // or a screen reader moves the focus, which places no caret, and by a click, which does.
      const selection = `(() => { const f = ${findField}; return [f.selectionStart, f.selectionEnd]; })()`;
      await page.evaluate(`document.activeElement.blur()`);
      assert.deepEqual(await page.evaluate(selection), ["may".length, "may".length], "the caret after typing");
      await focusOn('[data-perf="find-date"]');
      assert.deepEqual(await page.evaluate(selection), [0, "may".length], "the field's text not selected when focused");
      await page.evaluate(`document.activeElement.blur()`);
      await page.click('[data-perf="find-date"]');
      assert.deepEqual(await page.evaluate(selection), [0, "may".length], "the field's text not selected when clicked");
      await press("Escape");
      assert.equal(await page.evaluate(`${findField}.value`), "", "Escape did not clear the field");

      // Find today, from another period with nothing of today's cached, so it loads behind a
      // skeleton, with the field holding a text Enter refused: it clears the text, the mark
      // and the reason.
      await findDate("2029", "2029-01-01", "left");
      await typeDate("next week");
      await press("Enter");
      await page.waitFor(`${findField}.getAttribute("aria-invalid") === "true"`, { what: "the field marked before Find today" });
      await page.evaluate(`Object.keys(localStorage)
        .filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}absences:`)}))
        .forEach((k) => localStorage.removeItem(k))`);
      await page.click("main button", { text: "Find today" });
      await page.waitFor(`${grid}.getAttribute("aria-colcount") === "${periodDays() + 1}" && document.querySelector(".calendar-mine")`, {
        what: "today's period loaded",
      });
      await page.frames(2);
      assert.equal(await page.evaluate(`${grid}.scrollTop`), top, "the grid's vertical position after Find today");
      assert.equal(await page.evaluate(`${findField}.value`), "", "the field after Find today");
      assert.equal((await page.evaluate(marked)).invalid, null, "the mark after Find today");
      assert.deepEqual(await page.evaluate(said), [], "what is said after Find today");
      assert.ok(!(await described()).includes("not a date"), `the field's description after Find today: ${await described()}`);
      assert.ok(
        await page.evaluate(`(() => {
          const g = ${grid}.getBoundingClientRect();
          const today = [...document.querySelectorAll("[role=grid] .border-today")]
            .find((e) => !e.closest(".calendar-names")).getBoundingClientRect();
          return today.left >= g.left && today.right <= g.right;
        })()`),
        "today's column is not in view",
      );
    } finally {
      for (const id of created) await api(APP_URL, `api/admin/people/${id}`, { method: "DELETE" });
    }
  }),
);

/** Each pulse of a find as it is running (UI-27): where it is, the column's header or body, a
 * month's label or the corner's year, with how many times its opacity peaks over all the
 * animation's runs and how many peaks that is a second. Read paused, so the one-second
 * animation cannot end first. */
const findPulse = `[...document.querySelectorAll(".calendar-find-pulse")].map((el) => {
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
const pulsedAt = (col) => `(() => {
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

// A find shows the period around the first day of what was asked, as Find today shows
// today's, and pulses what was asked once it is drawn there: a day's column, a month's label
// or the corner's year, each as Find today pulses today's column (docs/decisions/0042).
test(
  "[UI-27] [UI-21] from another period, a find of a day, a month or a year shows the period around its first day, places it, pulses its column, label or the corner's year, and keeps the vertical position; of a day the period shown holds, it only scrolls",
  flow(async () => {
    const created = await addFillers(60, "pulse");
    const grid = `document.querySelector("[role=grid]")`;
    const year = new Date().getFullYear();
    const expected = (parts) => parts.map((part) => ({ part, peaks: 2, perSecond: 2, mark: null }));
    // What a pulse found is drawn over, against the pulses there are.
    const pulsedWhere = async (first, part) => {
      const at = await page.evaluate(pulsedAt(colIn(first, (await shownPeriod()).start)));
      return { pulses: at.pulses, target: part === "month" ? at.month : part === "year" ? at.year : at.day };
    };
    try {
      await openCalendar();
      await page.waitFor(`Number(${grid}.getAttribute("aria-rowcount")) > 60`, { what: "the people added" });
      await page.evaluate(`${grid}.scrollTop = 600`);
      await page.frames(2);
      const top = await page.evaluate(`${grid}.scrollTop`);
      assert.ok(top > 0, "the grid did not scroll down");

      // Paused, so a pulse lasts until something removes it.
      await page.send("Animation.enable");
      await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
      try {
        for (const [text, first, at, parts] of [
          [`${year + 3}/3/15`, `${year + 3}-03-15`, "center", ["header", "body"]],
          [`${year + 3}/7`, `${year + 3}-07-01`, "left", ["month"]],
          [`${year + 4}`, `${year + 4}-01-01`, "left", ["year"]],
        ]) {
          // From another period, whose own find's pulse is still there, marked: the find
          // after it starts a pulse of its own, and that one is gone.
          await findDate(String(year - 3), `${year - 3}-01-01`, "left");
          await page.waitFor(`document.querySelector(".calendar-find-pulse")`, { what: `the pulse of a find of ${year - 3}` });
          await page.evaluate(`document.querySelectorAll(".calendar-find-pulse").forEach((el) => (el.dataset.e2e = "before"))`);

          await findDate(text, first, at);
          await page.waitFor(`document.querySelector(".calendar-mine") && document.querySelector(".calendar-find-pulse:not([data-e2e])")`, {
            what: `the pulse of a find of "${text}"`,
          });
          await page.frames(2);
          assert.equal(await page.evaluate(`${grid}.scrollTop`), top, `the grid's vertical position after a find of "${text}"`);
          // Twice in one second, under the three flashes a second WCAG 2.3.1 allows.
          assert.deepEqual(await page.evaluate(findPulse), expected(parts), `the pulse of a find of "${text}"`);
          const where = await pulsedWhere(first, parts[0]);
          assert.ok(where.target, `nothing to pulse for a find of "${text}"`);
          assert.deepEqual(where.pulses, parts.map(() => where.target), `where the pulse of a find of "${text}" is`);

          // Found again, it pulses again: a new pulse, not the one running.
          await page.evaluate(`document.querySelectorAll(".calendar-find-pulse").forEach((el) => (el.dataset.e2e = "first"))`);
          await findDate(text, first, at);
          await page.waitFor(`document.querySelector(".calendar-find-pulse:not([data-e2e])")`, { what: `the pulse of a second find of "${text}"` });
          assert.deepEqual(await page.evaluate(findPulse), expected(parts), `the pulse of a second find of "${text}"`);
        }

        // In the period shown, a find only scrolls, and pulses: a day four months on, in today's
        // period though the period around it starts three months later, sets no period, so it
        // reads nothing and keeps the period (docs/decisions/0045). Not even while the
        // period's own reads are out, held in the network here, which a period set again would
        // start over.
        const now = new Date();
        const other = new Date(now.getFullYear(), now.getMonth() + 4, 15, 12);
        const day = isoOf(other);
        const held = [];
        const hold = ({ requestId }) => held.push(requestId);
        page.on("Fetch.requestPaused", hold);
        await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/absences*" }] });
        try {
          // The period around 1 January four years on shares no quarter with today's, so Find
          // today reads all of its.
          const paused = page.once("Fetch.requestPaused", { what: "a read of today's period" });
          await page.click("main button", { text: "Find today" });
          await paused;
          await page.waitFor(`${grid}.getAttribute("aria-colcount") === "${periodDays() + 1}"`, { what: "today's period" });
          await settle(NOTHING_HAPPENED_MS);
          const reading = held.length;
          await typeDate(`${other.getFullYear()}/${other.getMonth() + 1}/${other.getDate()}`);
          await press("Enter");
          await settle(NOTHING_HAPPENED_MS);
          assert.equal(held.length, reading, `the reads after a find of ${day} in the period shown while it is read`);
        } finally {
          page.off("Fetch.requestPaused", hold);
          for (const requestId of held) await page.send("Fetch.continueRequest", { requestId });
          await page.send("Fetch.disable");
        }
        await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "today's period loaded" });
        await page.waitFor(`${periodReads} >= 4`, { what: "today's period read" });
        const before = await page.evaluate(gridAt);
        await page.evaluate(`document.querySelectorAll(".calendar-find-pulse").forEach((el) => (el.dataset.e2e = "before"))`);
        const reads = await periodReadsDuring(async () => {
          await findDate(`${other.getFullYear()}/${other.getMonth() + 1}/${other.getDate()}`, day, "center");
          await page.waitFor(`document.querySelector(".calendar-find-pulse:not([data-e2e])")`, { what: `the pulse of a find of ${day}` });
          await settle(NOTHING_HAPPENED_MS);
        });
        assert.deepEqual(reads, [], `what a find of ${day} in the period shown read`);
        const after = await page.evaluate(gridAt);
        assert.deepEqual([after.colCount, after.top], [before.colCount, before.top], `the period and the vertical position after a find of ${day}`);
        assert.deepEqual(await page.evaluate(findPulse), expected(["header", "body"]), `the pulse of a find of ${day}`);
        const where = await pulsedWhere(day, "header");
        assert.deepEqual(where.pulses, [where.target, where.target], `where the pulse of a find of ${day} is`);
      } finally {
        await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
      }

      // Once run, a pulse is gone: the month's label's and the corner year's, as the day's
      // (UI-21).
      for (const [text, first] of [
        [`${year + 3}/7`, `${year + 3}-07-01`],
        [`${year + 4}`, `${year + 4}-01-01`],
      ]) {
        await findDate(text, first, "left");
        await page.waitFor(`document.querySelector(".calendar-find-pulse")`, { what: `the pulse of a find of "${text}"` });
        await page.waitFor(`!document.querySelector(".calendar-find-pulse")`, { what: `the pulse of a find of "${text}" gone once run` });
      }
    } finally {
      for (const id of created) await api(APP_URL, `api/admin/people/${id}`, { method: "DELETE" });
    }
  }),
);

// A find of a day in the period's first or last two months only scrolls, as any find in the
// period shown does, but the view it goes to nears an end, so the period grows that way first
// (UI-30): before the scroll, or the day would be put where the end clamps it, and before the
// pulse starts, which a change of period ends (UI-21).
test(
  "[UI-27] [UI-30] a find of a day in the period's first or last two months grows the period that way first, then centres the day and pulses it",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
    const expected = [
      { part: "header", peaks: 2, perSecond: 2, mark: null },
      { part: "body", peaks: 2, perSecond: 2, mark: null },
    ];
    await page.send("Animation.enable");
    await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
    try {
      for (const side of ["first", "last"]) {
        // From the middle of the period, away from either end.
        await scrollGridTo(`(${grid}.scrollWidth - ${grid}.clientWidth) / 2`);
        await gridScrollSettled();
        await settle(100);
        const shown = await shownPeriod();
        const [y, m, d] = (side === "first" ? shown.from : shown.to).split("-").map(Number);
        const first = isoOf(new Date(y, m - 1, d + (side === "first" ? 20 : -25), 12));
        await page.evaluate(`document.querySelectorAll(".calendar-find-pulse").forEach((el) => (el.dataset.e2e = "before"))`);
        const [fy, fm, fd] = first.split("-").map(Number);
        await findDate(`${fy}/${fm}/${fd}`, first, "center");
        const grown = await shownPeriod();
        assert.equal(grown.months, shown.months + 3, `the months of the period after a find of ${first}, in its ${side} two months`);
        assert.equal(side === "first" ? grown.to : grown.from, side === "first" ? shown.to : shown.from, `the other end of the period after a find of ${first}`);
        await page.waitFor(`document.querySelector(".calendar-find-pulse:not([data-e2e])")`, { what: `the pulse of a find of ${first}` });
        await page.frames(2);
        assert.deepEqual(await page.evaluate(findPulse), expected, `the pulse of a find of ${first}`);
        const at = await page.evaluate(pulsedAt(colIn(first, grown.start)));
        assert.ok(at.day, `no day header for ${first}`);
        assert.deepEqual(at.pulses, [at.day, at.day], `where the pulse of a find of ${first} is`);
      }
    } finally {
      await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
    }
  }),
);

// Ctrl+G (⌘G on a Mac) reaches Find date from anywhere on the page, as Ctrl+K reaches the
// search box, and not while a dialog is open (docs/decisions/0042).
test(
  "[UI-25] Ctrl+G focuses Find date from the grid with its text selected, with Caps Lock but not with Shift or Alt, closing an open panel first, and not while a dialog is open",
  flow(async () => {
    await openCalendar();
    await typeDate("2027/3");
    await page.evaluate(`document.activeElement.blur()`);
    const focused = `(() => { const f = ${findField}; return { focused: document.activeElement === f, selection: [f.selectionStart, f.selectionEnd] }; })()`;
    // Whether the page took the last key down from the browser.
    await page.evaluate(`window.addEventListener("keydown", (e) => (window.e2eKeyTaken = e.defaultPrevented))`);

    // From the grid: a press on a name cell, which opens nothing.
    const name = await page.evaluate(`(() => {
      const r = document.querySelector(".calendar-name").getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    // "G" without Shift is Caps Lock, which is still the shortcut.
    for (const letter of ["g", "G"]) {
      await page.clickAt(name.x, name.y);
      assert.equal(await page.evaluate(`document.activeElement === ${findField}`), false, "Find date focused before the shortcut");
      await pressCtrl(letter);
      assert.deepEqual(await page.evaluate(focused), { focused: true, selection: [0, 6] }, `Ctrl+${letter} from the grid`);
      assert.equal(await page.evaluate(`window.e2eKeyTaken`), true, `the browser's own Ctrl+${letter}`);
      await page.evaluate(`document.activeElement.blur()`);
    }
    // Shift or Alt held is another shortcut, left to the browser: Ctrl+Shift+G is its find
    // previous (docs/decisions/0044).
    for (const [what, modifiers] of [
      ["Ctrl+Shift+G", SHIFT],
      ["Ctrl+Alt+G", ALT],
    ]) {
      await page.clickAt(name.x, name.y);
      await pressCtrl("g", modifiers);
      assert.deepEqual(
        { focused: (await page.evaluate(focused)).focused, taken: await page.evaluate(`window.e2eKeyTaken`) },
        { focused: false, taken: false },
        what,
      );
    }

    // An open panel goes, rather than float on with its focus gone.
    await page.click('[data-perf="sort"] > button');
    await page.waitFor(`document.querySelector('[data-perf="sort"] [aria-expanded=true]')`, { what: "the sort panel" });
    await pressCtrl("g");
    assert.equal((await page.evaluate(focused)).focused, true, "Ctrl+G with the sort panel open");
    await page.waitFor(`!document.querySelector('[data-perf="sort"] [aria-expanded=true]')`, { what: "Ctrl+G to close the sort panel" });

    // A dialog owns the keyboard.
    await page.click("header button", { text: "+ Add absence" });
    await page.waitFor(modalOpen, { what: "the add absence dialog" });
    await focusOn("[aria-modal=true] input");
    await pressCtrl("g");
    assert.ok(
      await page.evaluate(`!!document.activeElement.closest("[aria-modal=true]")`),
      "Ctrl+G with a dialog open moved the focus out of it",
    );
    assert.equal(await page.evaluate(`window.e2eKeyTaken`), false, "Ctrl+G with a dialog open was taken");
    await press("Escape");
    await page.waitFor(modalClosed, { what: "the dialog to close" });
    await press("Escape");
  }),
);

// Find today pulses today's column, header and body, as Find me pulses a row: twice in one
// second, once today's column is in view and the period has loaded, again on each press and
// only on a press, and not under reduced motion (docs/decisions/0036, docs/decisions/0041,
// docs/decisions/0043).
test(
  "[UI-21] Find today pulses today's column, header and body, twice in a second once the period has loaded, again on each press and only on a press, and not under reduced motion",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    // Today's pulse alone, a day's: a find of a year, which this flow goes to other periods
    // by, pulses the corner's year.
    const dayPulse = `${findPulse}.filter((p) => p.part === "header" || p.part === "body")`;
    await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
    const year = Number((await page.evaluate(yearsShown)).year);
    // A year found, until the period around its 1 January is shown from that day.
    const goToYear = (to) => findDate(String(to), `${to}-01-01`, "left");
    const emptyCache = () =>
      page.evaluate(`Object.keys(localStorage)
        .filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}absences:`)}))
        .forEach((k) => localStorage.removeItem(k))`);
    // The period around 1 January two years before shares no quarter with today's, so with the
    // cache emptied, today's period loads from the network, behind the skeleton.
    await goToYear(year - 2);
    await page.waitFor(`document.querySelector(".calendar-mine")`, { what: `the period around 1 January ${year - 2} loaded` });
    await emptyCache();
    const [y, quarter] = periodQuarters()[0].split("-Q").map(Number);
    const firstRange = `${y}-${String((quarter - 1) * 3 + 1).padStart(2, "0")}-01`;
    const expected = [
      { part: "header", peaks: 2, perSecond: 2, mark: null },
      { part: "body", peaks: 2, perSecond: 2, mark: null },
    ];

    await page.send("Animation.enable");
    await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
    try {
      // No pulse while the period loads: today's period's first range held in the network.
      await page.send("Fetch.enable", { patterns: [{ urlPattern: `*/api/absences?from=${firstRange}*` }] });
      try {
        const paused = page.once("Fetch.requestPaused", { what: "the request for today's period's first quarters to pause" });
        await page.click("main button", { text: "Find today" });
        const { requestId } = await paused;
        await page.waitFor(`${grid}.getAttribute("aria-colcount") === "${periodDays() + 1}" && !document.querySelector(".calendar-mine")`, {
          what: "today's period loading",
        });
        await page.frames(2);
        assert.deepEqual(await page.evaluate(dayPulse), [], "the pulse while today's period loads");
        await page.send("Fetch.continueRequest", { requestId });
      } finally {
        await page.send("Fetch.disable");
      }
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "today's period loaded" });
      await page.waitFor(`${dayPulse}.length > 0`, { what: "the pulse once today's period has loaded" });
      // Twice in one second, under the three flashes a second WCAG 2.3.1 allows.
      assert.deepEqual(await page.evaluate(dayPulse), expected, "the pulse once today's period has loaded");
      assert.ok(
        await page.evaluate(`(() => {
          const g = ${grid}.getBoundingClientRect();
          const today = [...document.querySelectorAll("[role=grid] .border-today")]
            .find((e) => !e.closest(".calendar-names")).getBoundingClientRect();
          return today.left >= g.left && today.right <= g.right;
        })()`),
        "today's column is not in view",
      );

      // Pressed again, in today's period, it starts again: a new pulse, not the one running.
      await page.evaluate(`document.querySelectorAll(".calendar-find-pulse").forEach((el) => (el.dataset.e2e = "first"))`);
      await page.click("main button", { text: "Find today" });
      await page.waitFor(`[...document.querySelectorAll(".calendar-find-pulse")].some((el) => !el.dataset.e2e)`, { what: "the pulse started again" });
      assert.deepEqual(await page.evaluate(dayPulse), expected, "the pulse pressed again");

      // Cut short by a change of period that is not a find, the period growing with the scroll
      // (UI-30), it is over: only a press pulses (docs/decisions/0043). A find would start a
      // pulse of its own, so it could not tell. The period grown a quarter still holds today,
      // where a pulse left running would still be drawn.
      await growPeriodLater();
      await page.frames(2);
      assert.deepEqual(await page.evaluate(dayPulse), [], "the pulse after the period grew");
    } finally {
      await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
    }
    // Once it has run it is gone.
    await page.click("main button", { text: "Find today" });
    await page.waitFor(`${dayPulse}.length > 0`, { what: "the pulse" });
    await page.waitFor(`${dayPulse}.length === 0`, { what: "the pulse gone once run" });

    // Under reduced motion it is not started.
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    try {
      await page.click("main button", { text: "Find today" });
      await page.frames(3);
      assert.deepEqual(await page.evaluate(dayPulse), [], "the pulse under reduced motion");
    } finally {
      await page.send("Emulation.setEmulatedMedia", { features: [] });
    }

    // Pressed while today's period loads, and the period changed again before it has, grown
    // with the scroll to a period that still holds today, it does not pulse once that one has
    // loaded: the press was for a period no longer shown (docs/decisions/0043). Every read of
    // absences is held in the network until then, so no load ends before.
    await goToYear(year - 2);
    await page.waitFor(`document.querySelector(".calendar-mine")`, { what: `the period around 1 January ${year - 2} loaded` });
    await emptyCache();
    const held = [];
    let holding = true;
    const hold = ({ requestId }) => {
      if (holding) held.push(requestId);
      else page.send("Fetch.continueRequest", { requestId }).catch(() => {});
    };
    page.on("Fetch.requestPaused", hold);
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/absences*" }] });
    await page.send("Animation.setPlaybackRate", { playbackRate: 0 });
    try {
      await page.click("main button", { text: "Find today" });
      await page.waitFor(`${grid}.getAttribute("aria-colcount") === "${periodDays() + 1}" && !document.querySelector(".calendar-mine")`, {
        what: "today's period loading",
      });
      await growPeriodLater();
      assert.ok(await page.evaluate(`!document.querySelector(".calendar-mine")`), "the period grown a quarter had loaded");
      holding = false;
      for (const requestId of held) await page.send("Fetch.continueRequest", { requestId });
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "the period grown a quarter loaded" });
      await page.frames(3);
      assert.deepEqual(await page.evaluate(dayPulse), [], "a pulse for a press another change of period followed");
    } finally {
      page.off("Fetch.requestPaused", hold);
      await page.send("Fetch.disable");
      await page.send("Animation.setPlaybackRate", { playbackRate: 1 });
    }
  }),
);

/** Grows the period a quarter later by scrolling the grid to its right end (UI-30): a change
 * of period that is not a find. */
async function growPeriodLater() {
  const grid = `document.querySelector("[role=grid]")`;
  const days = await page.evaluate(`${grid}.getAttribute("aria-colcount")`);
  await scrollGridTo(1e7);
  await page.waitFor(`${grid}.getAttribute("aria-colcount") !== "${days}"`, { what: "the period grown a quarter later" });
}

/** Adds `count` people named to sort before "E2E Member", so the grid can scroll down, and
 * returns their ids. */
async function addFillers(count, prefix) {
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

/** The period the grid shows, read from what it draws: its first day, from a month label's
 * tooltip and the day its left edge stands on, at midday, and how many days and months it
 * holds. */
async function shownPeriod() {
  const labels = await page.evaluate(monthLabels);
  const days = Number(await page.evaluate(`document.querySelector("[role=grid]").getAttribute("aria-colcount")`)) - 1;
  const label = labels.find((l) => l.tooltip);
  const [name, year] = label.tooltip.split(" ");
  const start = new Date(Number(year), MONTH_NAMES.indexOf(name), 1 - label.index, 12);
  const after = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days, 12);
  const months = (after.getFullYear() - start.getFullYear()) * 12 + after.getMonth() - start.getMonth();
  const last = isoOf(new Date(after.getFullYear(), after.getMonth(), after.getDate() - 1, 12));
  return { start, from: isoOf(start), to: last, days, months };
}

/** The day at the left edge of the grid's day area, and how far into it the view starts, in
 * pixels: where the days in view are, whatever period holds them. */
async function viewStart() {
  const period = await shownPeriod();
  const { left, day } = await page.evaluate(`(() => {
    const g = document.querySelector("[role=grid]");
    return { left: g.scrollLeft, day: g.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width };
  })()`);
  const index = Math.floor(left / day + 1e-6);
  const { start } = period;
  return { day: isoOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12)), into: Math.round(left - index * day) };
}

/** The calendar quarters a period touches, as the cache names them (lib/period.ts). */
function quartersOfPeriod({ from, to }) {
  const keys = [];
  const [y, m] = from.split("-").map(Number);
  for (const d = new Date(y, m - 1 - ((m - 1) % 3), 1, 12); isoOf(d) <= to; d.setMonth(d.getMonth() + 3))
    keys.push(`${d.getFullYear()}-Q${d.getMonth() / 3 + 1}`);
  return keys;
}

/** How many reads of absences and of holidays the page has had answered since it loaded: two
 * for each range it reads. */
const periodReads = `performance.getEntriesByType("resource").filter((e) => /\\/api\\/(absences|bank-holidays\\/catalog)$/.test(new URL(e.name).pathname)).length`;

/** The absences and holidays the page reads while `fn` runs, as "<what> <from> <to>". */
async function periodReadsDuring(fn) {
  const requests = await apiRequestsDuring(fn);
  return requests
    .map(({ url }) => new URL(url))
    .filter((url) => /\/api\/(absences|bank-holidays\/catalog)$/.test(url.pathname))
    .map((url) => `${url.pathname.split("/api/")[1]} ${url.searchParams.get("from")} ${url.searchParams.get("to")}`)
    .sort();
}

/** periodReadsDuring's account of reading the calendar quarter holding the day `iso`, and
 * nothing else. */
function quarterRead(iso) {
  const [y, m] = iso.split("-").map(Number);
  const from = new Date(y, m - 1 - ((m - 1) % 3), 1, 12);
  const range = `${isoOf(from)} ${isoOf(new Date(from.getFullYear(), from.getMonth() + 3, 0, 12))}`;
  return [`absences ${range}`, `bank-holidays/catalog ${range}`];
}

/** Polls the period the grid shows until `condition` holds of it, and returns it. */
async function untilPeriod(condition, what, timeout = 5_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const period = await shownPeriod();
    if (condition(period)) return period;
    if (Date.now() > deadline) throw new Error(`timed out after ${timeout} ms waiting for ${what}: ${JSON.stringify(period)}`);
    await settle(50);
  }
}

// The period follows the scroll (docs/decisions/0045): as the days in view come within two
// months of an end, the next quarter that way is added, reading only it, with the days in
// view where they were. On the right that moves nothing on screen and is done at once; on the
// left it moves the scroll position, which may cut a gesture short, so it waits for the scroll
// to rest (change spec 0020's measurement). It grows to 36 months, then shifts.
test(
  "[UI-30] [UI-21] [UI-22] near an end the period grows a quarter, on the left at rest, reading only it, keeping the view and the rows, to 36 months, then shifts; a quarter come back to is read again only from over a year away; a hold goes past the end",
  flow(async () => {
    const created = await addFillers(60, "follow");
    try {
      await openCalendar();
      const grid = `document.querySelector("[role=grid]")`;
      // The people paint from the cache first, which holds no one added since it was written:
      // scrolled down before they are drawn, the grid would be too short to scroll.
      await page.waitFor(`Number(${grid}.getAttribute("aria-rowcount")) > 60`, { what: "the people added" });
      // Every quarter of the period confirmed by the network once the page has read it, a
      // growth reads only the quarter it adds (UI-22).
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      await page.evaluate(`${grid}.scrollTop = 600`);
      await page.frames(2);
      const top = await page.evaluate(`${grid}.scrollTop`);
      assert.ok(top > 0, "the grid did not scroll down");
      const opened = await shownPeriod();
      assert.equal(opened.months, 16, "the months of the period opened on");
      const day = await page.evaluate(`${grid}.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
      let reads = await page.evaluate(periodReads);

      // Right: the view's last day put 40 days from the period's last, within two months of
      // it, by a scroll the app did not make. The next three months are added at once.
      await page.evaluate(`${grid}.scrollLeft = ${grid}.scrollWidth - ${grid}.clientWidth - ${70 * day}`);
      await page.frames(3);
      await settle(100);
      assert.deepEqual(await shownPeriod(), opened, "the period with the view 70 days from its end");
      let grown;
      let written;
      const rightReads = await periodReadsDuring(async () => {
        written = await page.evaluate(`${grid}.scrollLeft = ${grid}.scrollWidth - ${grid}.clientWidth - ${40 * day}`);
        grown = await untilPeriod((p) => p.months !== 16, "the period grown on the right");
        reads += 2;
        await page.waitFor(`${periodReads} >= ${reads}`, { what: "the quarter added on the right read" });
      });
      assert.equal(grown.from, opened.from, "the period's first day after it grew on the right");
      assert.equal(grown.months, 19, "the months of the period grown on the right");
      assert.deepEqual(rightReads, quarterRead(grown.to), "what the growth on the right read");
      const right = Math.floor(written / day + 1e-6);
      assert.deepEqual(
        await viewStart(),
        {
          day: isoOf(new Date(opened.start.getFullYear(), opened.start.getMonth(), opened.start.getDate() + right, 12)),
          into: Math.round(written - right * day),
        },
        "where the days in view were after the growth on the right",
      );
      const afterRight = grown;
      assert.equal(await page.evaluate(`${grid}.scrollTop`), top, "the grid's vertical position after the growth on the right");

      // Left: from 75 days after the period's first day, a wheel gesture that runs 40 days to
      // the left, into the first two months. Nothing is added while it runs, and it runs its
      // whole length; once it rests the three months before are added, the days in view kept
      // where they came to rest, and rendered once: no day header drawn for the new period
      // is taken away again.
      await page.evaluate(`${grid}.scrollLeft = ${75 * day}`);
      await gridScrollSettled();
      await settle(100);
      const box = await page.evaluate(`(() => {
        const r = ${grid}.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), left: ${grid}.scrollLeft };
      })()`);
      await page.evaluate(`(() => {
        const g = ${grid};
        window.e2eDuring = new Set();
        window.e2eRest = null;
        window.e2eLast = null;
        g.addEventListener("scroll", () => {
          if (window.e2eRest !== null) return;
          window.e2eDuring.add(g.getAttribute("aria-colcount"));
          window.e2eLast = g.scrollLeft;
        });
        // Where the gesture came to rest is where its last scroll left the view: by the time
        // a listener added here sees scrollend, the app's own may have moved it.
        g.addEventListener("scrollend", () => { window.e2eRest ??= window.e2eLast; });
        window.e2eHeadersAdded = [];
        window.e2eHeaders = new MutationObserver((records) => {
          if (window.e2eRest === null) return;
          for (const r of records) window.e2eHeadersAdded.push(...[...r.addedNodes].filter((n) => n.nodeType === 1 && n.getAttribute("role") === "columnheader"));
        });
        window.e2eHeaders.observe(g.querySelector("[role=row]"), { childList: true });
      })()`);
      const leftReads = await periodReadsDuring(async () => {
        // A positive distance scrolls left.
        await page.send("Input.synthesizeScrollGesture", { x: box.x, y: box.y, xDistance: 40 * day, yDistance: 0, speed: 1500, gestureSourceType: "mouse" });
        await page.waitFor(`window.e2eRest !== null`, { what: "the gesture at rest" });
        grown = await untilPeriod((p) => p.months !== 19, "the period grown on the left");
        reads += 2;
        await page.waitFor(`${periodReads} >= ${reads}`, { what: "the quarter added on the left read" });
      });
      const gesture = await page.evaluate(`(() => {
        window.e2eHeaders.disconnect();
        const added = window.e2eHeadersAdded;
        return { during: [...window.e2eDuring], rest: window.e2eRest, removed: added.filter((n) => !n.isConnected).length, added: added.length };
      })()`);
      assert.deepEqual(gesture.during, [String(afterRight.days + 1)], "the period's columns while the gesture ran");
      assert.ok(Math.abs(box.left - gesture.rest - 40 * day) < 2, `the gesture ran ${box.left - gesture.rest} px of ${40 * day}`);
      assert.equal(gesture.removed, 0, `day headers the growth on the left rendered and took away again, of ${gesture.added}`);
      assert.equal(grown.to, afterRight.to, "the period's last day after it grew on the left");
      assert.equal(grown.months, 22, "the months of the period grown on the left");
      const afterLeft = grown;
      assert.equal(monthsBetween(grown.from, opened.from), 3, "the months added before the period's first day");
      assert.deepEqual(leftReads, quarterRead(grown.from), "what the growth on the left read");
      const restDay = isoOf(new Date(opened.start.getFullYear(), opened.start.getMonth(), opened.start.getDate() + Math.floor(gesture.rest / day + 1e-6), 12));
      assert.equal((await viewStart()).day, restDay, "the day at the left of the view after the growth on the left");
      assert.equal(await page.evaluate(`${grid}.scrollTop`), top, "the grid's vertical position after the growth on the left");

      // Held, the right arrow scrolls on past where the period ended, growing it as it goes,
      // until let go; letting go pages nothing.
      await page.evaluate(`${grid}.scrollLeft = ${grid}.scrollWidth - ${grid}.clientWidth - ${64 * day}`);
      await gridScrollSettled();
      const ended = await page.evaluate(`${grid}.scrollWidth - ${grid}.clientWidth`);
      const { x, y } = await sideButton("right");
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await page.waitFor(`${grid}.scrollLeft > ${ended + 2 * day}`, { what: "the hold past where the period ended", timeout: 10_000 });
      await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      const released = await page.evaluate(`${grid}.scrollLeft`);
      const afterHold = await gridScrollSettled();
      assert.ok(afterHold.left - released < day, `letting go of the hold scrolled on ${afterHold.left - released} px`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
      grown = await shownPeriod();
      assert.equal(grown.months, 25, "the months of the period the hold grew");
      reads += 2;
      await page.waitFor(`${periodReads} >= ${reads}`, { what: "the quarter the hold added read" });

      // To the right end again and again: a quarter at a time to 36 months, then a quarter on
      // at the end drops one at the start, the length staying 36 months once at rest. Only the
      // quarter added is read, and the days in view stay where they are. Five shifts, so the
      // first quarter dropped ends more than a year before the period's first day.
      const lengths = [];
      for (let i = 0; i < 8; i++) {
        const before = grown;
        // The day the view's end puts at its left, before the scroll there grows anything.
        const kept = await page.evaluate(`Math.floor((${grid}.scrollWidth - ${grid}.clientWidth) / ${day} + 1e-6)`)
          .then((index) => isoOf(new Date(before.start.getFullYear(), before.start.getMonth(), before.start.getDate() + index, 12)));
        const stepReads = await periodReadsDuring(async () => {
          await page.evaluate(`${grid}.scrollLeft = ${grid}.scrollWidth`);
          grown = await untilPeriod((p) => p.to > before.to && p.months <= 36, `growth ${i + 1} at rest`);
          reads += 2;
          await page.waitFor(`${periodReads} >= ${reads}`, { what: `the quarter growth ${i + 1} added read` });
        });
        await gridScrollSettled();
        lengths.push(grown.months);
        assert.equal(monthsBetween(before.to, grown.to), 3, `the months growth ${i + 1} added at the end`);
        assert.deepEqual(stepReads, quarterRead(grown.to), `what growth ${i + 1} read`);
        assert.equal((await viewStart()).day, kept, `the day at the left of the view after growth ${i + 1}`);
        assert.equal(await page.evaluate(`${grid}.scrollTop`), top, `the grid's vertical position after growth ${i + 1}`);
      }
      assert.deepEqual(lengths, [28, 31, 34, 36, 36, 36, 36, 36], "the months of the period as it grew");

      // Back to the start, a quarter at a time: a quarter dropped by a shift is still known
      // while it is within a year of the period, so coming back to it reads nothing; one that
      // ended more than a year before the period's first day was let go, and is read again
      // (docs/decisions/0047). The cache holds the period's quarters again, and only them.
      const shifted = grown;
      const [sy, sm] = shifted.from.split("-").map(Number);
      const yearBefore = isoOf(new Date(sy - 1, sm - 1, 1, 12));
      const cameBack = [];
      const letGo = [];
      while (grown.from > afterLeft.from) {
        const before = grown;
        const backReads = await periodReadsDuring(async () => {
          await page.evaluate(`${grid}.scrollLeft = 0`);
          grown = await untilPeriod((p) => p.from < before.from, `the period grown back on the left from ${before.from}`);
          await settle(NOTHING_HAPPENED_MS);
        });
        assert.equal(grown.months, 36, `the months of the period grown back to ${grown.from}`);
        const [quarter] = quartersOfPeriod(grown);
        assert.ok(!quartersOfPeriod(before).includes(quarter), `the quarter come back to, ${quarter}, was not dropped`);
        const [qy, qm] = grown.from.split("-").map(Number);
        const quarterEnd = isoOf(new Date(qy, qm - 1 - ((qm - 1) % 3) + 3, 0, 12));
        if (quarterEnd < yearBefore) letGo.push(quarter);
        cameBack.push({ quarter, reads: backReads });
        if (backReads.length > 0) {
          reads += 2;
          await page.waitFor(`${periodReads} >= ${reads}`, { what: `the quarter ${quarter} read again` });
        }
      }
      assert.ok(letGo.length > 0 && letGo.length < cameBack.length, `the quarters come back to, ${cameBack.map((c) => c.quarter)}, of which more than a year away: ${letGo}`);
      assert.deepEqual(
        cameBack,
        cameBack.map(({ quarter }) => ({ quarter, reads: letGo.includes(quarter) ? quarterRead(`${quarter.slice(0, 4)}-${String((Number(quarter.at(-1)) - 1) * 3 + 1).padStart(2, "0")}-01`) : [] })),
        "what coming back to the quarters dropped read",
      );
      const absencesKeys = `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}absences:`)})).sort()`;
      await page.waitFor(`${absencesKeys}.length === ${quartersOfPeriod(grown).length}`, { what: "the period's quarters cached" });
      assert.deepEqual(
        await page.evaluate(absencesKeys),
        quartersOfPeriod(grown).map((q) => `${STORAGE_PREFIX}absences:${q}.v4`).sort(),
        "the absences cached at 36 months",
      );
      assert.equal(await page.evaluate(`${grid}.scrollTop`), top, "the grid's vertical position after coming back");
    } finally {
      for (const id of created) await api(APP_URL, `api/admin/people/${id}`, { method: "DELETE" });
    }
  }),
);

// Held, the left arrow scrolls on past where the period started (UI-26), the period growing at
// its start between the hold's frames, which the grid writes itself (UI-30). Chrome says the
// scroll is at rest after each of those writes, which would grow it as well; the hold is also
// made with those events stopped, so the start moves for the hold itself.
test(
  "[UI-26] [UI-30] held, the left arrow scrolls on past where the period started, growing it between its frames, also with no rest in between",
  flow(async () => {
    const grid = `document.querySelector("[role=grid]")`;
    for (const rest of [true, false]) {
      const how = rest ? "" : ", never at rest";
      await openCalendar();
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      const day = await page.evaluate(`${grid}.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
      // Just past the two months within which the period grows on the left.
      await page.evaluate(`${grid}.scrollLeft = ${64 * day}`);
      await gridScrollSettled();
      await settle(100);
      const opened = await shownPeriod();
      assert.equal(opened.months, 16, "the months of the period opened on");
      const { x, y } = await sideButton("left");
      const hold = async () => {
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        try {
          // A week before the period's first day: it can only be in view once the period grew.
          const deadline = Date.now() + 10_000;
          while ((await viewFrom(opened.start)) > -7 * day) {
            if (Date.now() > deadline) throw new Error(`the hold${how} stopped at ${(await viewStart()).day}, in ${JSON.stringify(await shownPeriod())}`);
            await settle(50);
          }
        } finally {
          await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
        }
        await gridScrollSettled();
      };
      await (rest ? hold() : withoutRest(hold));
      const held = await shownPeriod();
      assert.equal(held.to, opened.to, `the period's last day after the hold${how}`);
      assert.equal(monthsBetween(held.from, opened.from), 3, `the months the hold${how} added before ${opened.from}: from ${held.from}`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    }
  }),
);

// Where the browser has no scrollend, a frame with no scroll in it stands for the event: the
// period still grows on the left only once a gesture has come to rest (UI-30).
test(
  "[UI-30] where the browser has no scrollend, the period grows on the left once a gesture comes to rest, not while it runs",
  flow(async () => {
    // Before the app loads: no onscrollend for it to find, and no scrollend event to reach it.
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `for (const o of [window, Window.prototype, Document.prototype, HTMLElement.prototype, Element.prototype]) delete o.onscrollend;
        window.addEventListener("scrollend", (e) => e.stopImmediatePropagation(), true);`,
    });
    try {
      await openCalendar();
      assert.equal(await page.evaluate(`"onscrollend" in window`), false, "scrollend still offered");
      const grid = `document.querySelector("[role=grid]")`;
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      const day = await page.evaluate(`${grid}.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
      await page.evaluate(`${grid}.scrollLeft = ${75 * day}`);
      await gridScrollSettled();
      await settle(100);
      const opened = await shownPeriod();
      assert.equal(opened.months, 16, "the months of the period opened on, 75 days into it");
      const from = await viewFrom(opened.start);
      const box = await page.evaluate(`(() => {
        const r = ${grid}.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);
      // A wheel gesture 40 days to the left, into the first two months. Where its scrolls had
      // taken the view while the period was the one opened on: the whole of the gesture.
      const left = await page.evaluate(`${grid}.scrollLeft`);
      await page.evaluate(`(() => {
        const g = ${grid};
        window.e2eLeast = g.scrollLeft;
        g.addEventListener("scroll", () => {
          if (g.getAttribute("aria-colcount") === "${opened.days + 1}") window.e2eLeast = Math.min(window.e2eLeast, g.scrollLeft);
        });
      })()`);
      await page.send("Input.synthesizeScrollGesture", { x: box.x, y: box.y, xDistance: 40 * day, yDistance: 0, speed: 1500, gestureSourceType: "mouse" });
      const grown = await untilPeriod((p) => p.months !== 16, "the period grown on the left at rest");
      const ran = left - (await page.evaluate(`window.e2eLeast`));
      assert.ok(Math.abs(ran - 40 * day) < 2, `the gesture ran ${ran} px of ${40 * day} before the period grew`);
      assert.equal(grown.months, 19, "the months of the period grown on the left");
      assert.equal(grown.to, opened.to, "the period's last day after it grew on the left");
      const moved = from - (await viewFrom(opened.start));
      assert.ok(Math.abs(moved - 40 * day) < 2, `the gesture moved the view ${moved} px of ${40 * day}, the growth kept out`);
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  }),
);

/** How many months from the month of `from` to that of `to`. */
function monthsBetween(from, to) {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + tm - fm;
}

/** Where the left edge of the view is, in pixels from the day `origin` (a date at midday),
 * whatever period holds the days in view: what a scroll moved them, the days a change of
 * period added or dropped at its start taken out. */
async function viewFrom(origin) {
  const { day, into } = await viewStart();
  const width = await page.evaluate(`document.querySelector("[role=grid]").querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d, 12) - origin) / 86_400_000) * width + into;
}

// A drag with the middle button is a scroll the grid makes itself, as a hold is
// (docs/decisions/0047): it writes the scroll position at once, so the period may grow on the
// left while it runs, and the days under the pointer stay there as it does. Chrome says the
// scroll is at rest after each of the drag's writes; the drag is also made with those events
// stopped, so the start moves for the drag itself.
test(
  "[UI-30] a drag with the middle button into the period's first months grows it on the left as it goes, the days staying under the pointer, and reaches as far back as it is dragged",
  flow(async () => {
    const grid = `document.querySelector("[role=grid]")`;
    for (const rest of [true, false]) {
      const how = rest ? "" : ", never at rest";
      await openCalendar();
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      const day = await page.evaluate(`${grid}.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
      // 75 days in, past the two months within which the period grows on the left.
      await page.evaluate(`${grid}.scrollLeft = ${75 * day}`);
      await gridScrollSettled();
      await settle(100);
      const opened = await shownPeriod();
      assert.equal(opened.months, 16, "the months of the period opened on");
      const from = await viewFrom(opened.start);
      const box = await page.evaluate(`(() => {
        const r = ${grid}.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 4), y: Math.round(r.top + r.height / 2) };
      })()`);

      // 3,000 px to the right, a move a frame: the days move right under the pointer, so the
      // view goes 107 days back, past where the period opened.
      const steps = 100;
      const stride = 30;
      const drag = async () => {
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...box });
        await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...box, button: "middle", buttons: 4, clickCount: 1 });
        try {
          for (let i = 1; i <= steps; i++) {
            await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + i * stride, y: box.y, button: "middle", buttons: 4 });
            await page.frames(1);
          }
          await page.frames(3);
          const held = await shownPeriod();
          const dragged = from - (await viewFrom(opened.start));
          assert.ok(Math.abs(dragged - steps * stride) < 2, `a drag of ${steps * stride} px${how} moved the view ${dragged} px, to ${(await viewStart()).day}`);
          // Grown twice on the left, as the view went into its first two months each time.
          assert.equal(held.to, opened.to, `the period's last day after the drag${how}`);
          assert.equal(monthsBetween(held.from, opened.from), 6, `the months the drag${how} added before ${opened.from}: from ${held.from}`);
        } finally {
          await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x + steps * stride, y: box.y, button: "middle", buttons: 0, clickCount: 1 });
        }
        await gridScrollSettled();
      };
      await (rest ? drag() : withoutRest(drag));
      await settle(NOTHING_HAPPENED_MS);
      const released = from - (await viewFrom(opened.start));
      assert.ok(Math.abs(released - steps * stride) < 2, `once let go, the view had moved ${released} px of a drag of ${steps * stride}${how}`);
      assert.equal((await shownPeriod()).months, 22, `the months of the period once the drag${how} was let go`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    }
  }),
);

// The arrow beside the grid is the one button at its side wherever the view is: the focus
// stays on it as it pages, so a keyboard can page on into the days the period adds as the
// view nears its end (docs/decisions/0040, docs/decisions/0045).
test(
  "[UI-26] [UI-30] from the keyboard, the focus stays on the arrow, named as it is everywhere, as it pages to where the period ended and on past it",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    // The focused element, if it is a button beside the grid on that side.
    const focusedAt = (side) => page.evaluate(`(() => {
      const e = document.activeElement;
      const g = ${grid}.getBoundingClientRect();
      const r = e.getBoundingClientRect();
      const beside = ${side === "right" ? "r.left >= g.right" : "r.right <= g.left"};
      return e.tagName === "BUTTON" && beside ? e.getAttribute("aria-label") : null;
    })()`);

    for (const [side, arrow] of [
      ["right", "Scroll right"],
      ["left", "Scroll left"],
    ]) {
      // Pressed until the view has gone past where the period ended when the presses began.
      const opened = await shownPeriod();
      await page.evaluate(`${grid}.scrollLeft = ${side === "right" ? `${grid}.scrollWidth - ${grid}.clientWidth - 100` : 100}`);
      await gridScrollSettled();
      await focusOn(`button[aria-label="${arrow}"]`);
      for (let i = 0; i < 3; i++) {
        await press("Enter");
        await gridScrollSettled();
        assert.equal(await focusedAt(side), arrow, `the focus after press ${i + 1} to the ${side}`);
      }
      // Grown that way, not moved: under 36 months the other end stays.
      const view = await viewStart();
      const grown = await shownPeriod();
      if (side === "right") {
        assert.ok(view.day > opened.to, `the view at ${view.day}, not past the period's last day, ${opened.to}`);
        assert.equal(grown.from, opened.from, "the period's first day after paging past its last");
      } else {
        assert.ok(view.day < opened.from, `the view at ${view.day}, not before the period's first day, ${opened.from}`);
        assert.equal(grown.to, opened.to, "the period's last day after paging past its first");
      }
    }
  }),
);

/** Waits until the grid's horizontal scroll has held still for a few frames: a smooth scroll
 * has run to its end. Returns where it came to rest, and the positions it was at on each frame
 * till then: called as a scroll starts, a smooth one passes through positions between where
 * it started and where it came to rest, and an instant one is there at once. */
function gridScrollSettled() {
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

/** Whether a scroll that came to rest at `rest` (gridScrollSettled) passed through a position
 * strictly between `from` and there, as a smooth scroll does: a pixel off either, so the
 * positions it starts and ends on do not count. */
function scrolledSmoothly(rest, from) {
  const [low, high] = from < rest.left ? [from, rest.left] : [rest.left, from];
  return rest.path.some((left) => left > low + 1 && left < high - 1);
}

/** A double click at viewport coordinates, as a mouse makes one: the second press and release
 * count two clicks, so the second click event's detail is 2. */
async function doubleClickAt({ x, y }) {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  for (const clickCount of [1, 2]) {
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount });
  }
}

/** The centre of the arrow beside the grid on `side`. */
function sideButton(side) {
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

/** Both arrows beside the grid as a member meets them: each one's name, tooltip and the
 * outline its icon draws. */
const arrowsAsRead = `(() => {
  const g = document.querySelector("[role=grid]").getBoundingClientRect();
  const read = (right) => {
    const button = [...document.querySelectorAll("main button")].find((b) => {
      const r = b.getBoundingClientRect();
      return (right ? r.left >= g.right : r.right <= g.left) && r.top < g.bottom && r.bottom > g.top;
    });
    return {
      name: button.getAttribute("aria-label"),
      tooltip: button.dataset.tooltip ?? null,
      icon: [...button.querySelectorAll("svg path")].map((p) => p.getAttribute("d")).join(" "),
    };
  };
  return { left: read(false), right: read(true) };
})()`;

// The arrows beside the grid only scroll (docs/decisions/0045): a click pages, every click,
// so a double click pages twice, and each arrow keeps one chevron and one name wherever the
// view is. A click after a hold is a page too (docs/decisions/0043).
test(
  "[UI-26] a click of an arrow pages, from the keyboard too and right after a hold, a double click pages twice, and each arrow keeps one name and one chevron, and no tooltip, at the start, in the middle and at the end of the period",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    const colCount = () => page.evaluate(`${grid}.getAttribute("aria-colcount")`);
    await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
    const middle = () => scrollGridTo(`(${grid}.scrollWidth - ${grid}.clientWidth) / 2`);

    // One chevron each, the same one, and one name, wherever the view is.
    await middle();
    const inMiddle = await page.evaluate(arrowsAsRead);
    assert.deepEqual(
      [inMiddle.left.name, inMiddle.left.tooltip, inMiddle.right.name, inMiddle.right.tooltip],
      ["Scroll left", null, "Scroll right", null],
      "the arrows in the middle of the period",
    );
    for (const side of ["left", "right"])
      assert.equal(inMiddle[side].icon.match(/M/g)?.length, 1, `the ${side} arrow's icon in the middle: ${inMiddle[side].icon}`);
    for (const [where, left] of [["at the start", 0], ["at the end", 1e7]]) {
      await scrollGridTo(left);
      assert.deepEqual(await page.evaluate(arrowsAsRead), inMiddle, `the arrows ${where} of the period`);
    }

    // A click pages: nearly the width of the view.
    const from = await middle();
    const width = await page.evaluate(`${grid}.clientWidth`);
    const arrow = await sideButton("right");
    await page.clickAt(arrow.x, arrow.y);
    const paged = await gridScrollSettled();
    assert.ok(Math.abs(paged.left - from.left - width * 0.9) < 2, `a click scrolled from ${from.left} to ${paged.left}, in a view ${width} px wide`);

    // From the keyboard too, which counts no clicks.
    const fromKeys = await middle();
    await focusOn('button[aria-label="Scroll right"]');
    await press("Enter");
    const pagedByKeys = await gridScrollSettled();
    assert.ok(
      Math.abs(pagedByKeys.left - fromKeys.left - width * 0.9) < 2,
      `a click from the keyboard scrolled from ${fromKeys.left} to ${pagedByKeys.left}, in a view ${width} px wide`,
    );

    // A click right after a hold, which the browser counts as the second of a double click,
    // pages as any click does.
    const beforeHold = await middle();
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...arrow });
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...arrow, button: "left", clickCount: 1 });
    await page.waitFor(`${grid}.scrollLeft > ${beforeHold.left + 100}`, { what: "the hold scrolling" });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...arrow, button: "left", clickCount: 1 });
    const held = await gridScrollSettled();
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...arrow, button: "left", clickCount: 2 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...arrow, button: "left", clickCount: 2 });
    const afterHold = await gridScrollSettled();
    assert.ok(
      Math.abs(afterHold.left - held.left - width * 0.9) < 2,
      `a click after a hold scrolled from ${held.left} to ${afterHold.left}${afterHold.end ? ", the end" : ""}, in a view ${width} px wide`,
    );

    // A double click is two clicks, each a page, the second from where the first is going,
    // smoothly, either way: never to the end, and reading nothing.
    for (const [side, direction] of [["right", 1], ["left", -1]]) {
      const before = await middle();
      // The period as the scrolls to either end above grew it (UI-30).
      const period = await colCount();
      const reads = await periodReadsDuring(async () => {
        await doubleClickAt(await sideButton(side));
        const rest = await gridScrollSettled();
        const pages = (rest.left - before.left) / (direction * width * 0.9);
        assert.ok(Math.abs(pages - 2) * width * 0.9 < 2, `a double click on the ${side} arrow scrolled ${pages} pages, from ${before.left} to ${rest.left}`);
        assert.ok(scrolledSmoothly(rest, before.left), `a double click on the ${side} arrow did not scroll smoothly: ${rest.path}`);
      });
      assert.deepEqual(reads, [], `what a double click on the ${side} arrow read`);
      assert.equal(await colCount(), period, `the period after a double click on the ${side} arrow`);
    }
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
  }),
);

// Near an end the period grows as an arrow's page goes (UI-30), before the page, so a page
// is not clamped where the period ended; at the start that moves the scroll position, which
// stops a smooth scroll in Chrome and is followed by a scrollend, and at 36 months so does a
// growth at the end, which drops a quarter at the start. A page still goes a page, and a
// double click two, the second from where the first was going (docs/decisions/0047).
test(
  "[UI-26] [UI-30] near either end, a click of an arrow pages a whole page and a double click two, whether the first page or the second takes the period on, at the start and at the end of 36 months",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
    const day = await page.evaluate(`${grid}.querySelectorAll("[role=columnheader]")[1].getBoundingClientRect().width`);
    const pageWidth = (await page.evaluate(`${grid}.clientWidth`)) * 0.9;
    const origin = (await shownPeriod()).start;
    const wrong = [];
    // The width of the two months at the period's end on `side`, within which it grows that way.
    const leadOf = async (side) => {
      const { from, to } = await shownPeriod();
      const [y, m] = (side === "left" ? from : to).split("-").map(Number);
      const [start, end] = side === "left" ? [new Date(y, m - 1, 1, 12), new Date(y, m + 1, 1, 12)] : [new Date(y, m - 2, 1, 12), new Date(y, m, 1, 12)];
      return Math.round((end - start) / 86_400_000) * day;
    };
    // The view put `distance` px from the end on `side`, the scroll's rest kept from the app, so
    // the period does not take it on before the click.
    const place = (side, distance) =>
      withoutRest(async () => {
        await page.evaluate(`${grid}.scrollLeft = ${side === "left" ? distance : `${grid}.scrollWidth - ${grid}.clientWidth - ${distance}`}`);
        await gridScrollSettled();
      });

    for (const side of ["left", "right"]) {
      if (side === "right") {
        // Grown to 36 months, where a growth at the end drops a quarter at the start.
        for (let i = 0; i < 8 && (await shownPeriod()).months < 36; i++) {
          await page.evaluate(`${grid}.scrollLeft = ${grid}.scrollWidth`);
          await gridScrollSettled();
          await settle(200);
        }
        await untilPeriod((p) => p.months === 36, "the period grown to 36 months");
      }
      const direction = side === "right" ? 1 : -1;
      const { x, y } = await sideButton(side);
      for (const [what, distance, clicks, gap] of [
        ["a click whose page would end past the period's end", () => 0.6 * pageWidth, 1, 0],
        ["a double click whose first page nears the end", async () => (await leadOf(side)) + 0.3 * pageWidth, 2, 0],
        ["a double click 150 ms apart whose first page nears the end", async () => (await leadOf(side)) + 0.3 * pageWidth, 2, 150],
        ["a double click whose second page nears the end", async () => (await leadOf(side)) + 1.5 * pageWidth, 2, 0],
      ]) {
        const months = (await shownPeriod()).months;
        await place(side, await distance());
        const before = await viewFrom(origin);
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        for (let clickCount = 1; clickCount <= clicks; clickCount++) {
          if (clickCount > 1 && gap > 0) await settle(gap);
          await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount });
          await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount });
        }
        await gridScrollSettled();
        await settle(200);
        await gridScrollSettled();
        const after = await shownPeriod();
        const pages = ((await viewFrom(origin)) - before) / (direction * pageWidth);
        const where = `on the ${side} arrow, at ${months} months, to ${after.from}..${after.to}`;
        if (Math.abs(pages - clicks) * pageWidth >= 2) wrong.push(`${what} ${where} scrolled ${pages.toFixed(3)} pages, not ${clicks}`);
      }
    }
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    assert.deepEqual(wrong, [], "the pages near either end");
  }),
);

// A period's read answered after the period has changed again is dropped: drawn, it would
// show the absences of a period no longer on screen (docs/decisions/0039).
test(
  "[UI-21] [UI-25] a year's read answered after Find today changes nothing of today's period",
  flow(async () => {
    // In today's period, months after the period found ends: the one around 1 January two
    // years before, which ends that January. A week from today, in the months rendered where
    // the calendar opens and where Find today goes, as a row's runs are (UI-1).
    const today = new Date();
    const date = isoOf(weekdayFrom(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7, 12), 1));
    const id = await addOwnAbsence({ startDate: date, endDate: date, type: "Other" });
    const grid = `document.querySelector("[role=grid]")`;
    const drawn = `(() => {
      const mine = document.querySelector(".calendar-mine")?.getBoundingClientRect();
      return !!mine && [...document.querySelectorAll(".calendar-row")].some((row) =>
        Math.abs(row.getBoundingClientRect().top - mine.top) < 1 && row.querySelector(".absence-other"));
    })()`;
    let year;
    let held = null;
    // The first read of that period: from 1 October before its January.
    const firstRead = () => `from=${year - 3}-10-01`;
    const hold = ({ requestId, request }) => {
      if (held === null && request.url.includes(firstRead())) held = requestId;
      else page.send("Fetch.continueRequest", { requestId }).catch(() => {});
    };
    try {
      await openCalendar();
      await page.waitFor(drawn, { what: `your absence on ${date}` });
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      year = Number((await page.evaluate(yearsShown)).year);

      // A year typed in Find date, its absences held in the network until today's period is
      // back.
      page.on("Fetch.requestPaused", hold);
      await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/absences*" }] });
      await findDate(String(year - 2), `${year - 2}-01-01`, "left", { loaded: false });
      await until(() => held !== null, "the year's read held");
      await page.click("main button", { text: "Find today" });
      await page.waitFor(`${grid}.getAttribute("aria-colcount") === "${periodDays() + 1}" && ${drawn}`, {
        what: "today's period back, with your absence",
      });

      await page.send("Fetch.continueRequest", { requestId: held });
      await page.waitFor(
        `performance.getEntriesByType("resource").some((e) => e.name.includes("${firstRead()}"))`,
        { what: "the year's read answered" },
      );
      await settle(NOTHING_HAPPENED_MS);
      assert.ok(await page.evaluate(drawn), `your absence on ${date} is gone once the year's read answered`);
      assert.equal(await page.evaluate(`${grid}.getAttribute("aria-colcount")`), String(periodDays() + 1), "the period");
    } finally {
      page.off("Fetch.requestPaused", hold);
      await page.send("Fetch.disable");
      await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

// A read that fails leaves its quarters unconfirmed, and is read again once the scroll next
// comes to rest, rather than left empty until the period changes (docs/decisions/0047).
test(
  "[UI-30] [UI-22] a read that failed is read again once the scroll next comes to rest, and only it, and what it holds is drawn",
  flow(async () => {
    // A week from today, in view where the calendar opens.
    const today = new Date();
    const date = isoOf(weekdayFrom(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7, 12), 1));
    const id = await addOwnAbsence({ startDate: date, endDate: date, type: "Other" });
    const grid = `document.querySelector("[role=grid]")`;
    const drawn = `!!document.querySelector(".calendar-mine") && !!${dayHeader(date)} && !!${runOn(date)}?.classList.contains("absence-other")`;
    const cached = `Object.keys(localStorage).filter((k) => /^${STORAGE_PREFIX}(absences|holidays):/.test(k))`;
    // The first read of absences that holds the day is held, to fail once the page has opened;
    // every other read goes through.
    let failed = null;
    const failFirst = ({ requestId, request }) => {
      const url = new URL(request.url);
      const holds = url.searchParams.get("from") <= date && date <= url.searchParams.get("to");
      if (failed === null && url.pathname.endsWith("/api/absences") && holds)
        failed = { requestId, from: url.searchParams.get("from"), to: url.searchParams.get("to") };
      else page.send("Fetch.continueRequest", { requestId }).catch(() => {});
    };
    try {
      // Nothing cached, so the period is read from the network alone: removed once the reads
      // of the page before have been answered and written to the cache.
      await openCalendar();
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      await settle(NOTHING_HAPPENED_MS);
      await page.evaluate(`${cached}.forEach((k) => localStorage.removeItem(k))`);
      page.on("Fetch.requestPaused", failFirst);
      await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/absences*" }] });
      await page.navigate(APP_URL.href);
      await until(() => failed !== null, `the read of ${date}`);
      // Failed once the grid has opened and put its view in place, which is a scroll that
      // comes to rest.
      await page.waitFor(`document.querySelector("[role=grid]")`, { what: "the grid" });
      await settle(NOTHING_HAPPENED_MS);
      await page.send("Fetch.failRequest", { requestId: failed.requestId, errorReason: "Failed" });
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });
      await page.waitFor(`!document.querySelector("[role=grid] .animate-pulse")`, { what: "the load over" });
      await settle(NOTHING_HAPPENED_MS);
      assert.equal(await page.evaluate(drawn), false, `your absence on ${date}, whose read failed, is drawn`);

      // A scroll that comes to rest, nearing neither end: only the read that failed is made
      // again, and the absence is drawn.
      const range = `${failed.from} ${failed.to}`;
      const reads = await periodReadsDuring(async () => {
        await page.evaluate(`${grid}.scrollLeft += 100`);
        await page.waitFor(drawn, { what: `your absence on ${date} once the scroll came to rest` });
        await settle(NOTHING_HAPPENED_MS);
      });
      assert.deepEqual(reads, [`absences ${range}`, `bank-holidays/catalog ${range}`], "what the scroll's rest read again");
    } finally {
      page.off("Fetch.requestPaused", failFirst);
      await page.send("Fetch.disable");
      await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

// Only the months in view, and one either side, have their day headers and columns rendered,
// so the period's length costs the DOM nothing (docs/decisions/0039).
test(
  "[UI-1] scrolled across the months, the rendered day headers cover the view, carry their column indexes, and do not grow in number with the distance scrolled",
  flow(async () => {
    await openCalendar();
    const grid = `document.querySelector("[role=grid]")`;
    const days = periodDays();
    assert.equal(
      await page.evaluate(`${grid}.getAttribute("aria-colcount")`),
      String(days + 1),
      "the grid's column count: the names, then every day",
    );
    assert.equal(
      await page.evaluate(`${grid}.querySelector("[role=columnheader]").getAttribute("aria-colindex")`),
      "1",
      "the names column's header index",
    );
    const start = periodStart();
    const seen = `(() => {
      const g = ${grid};
      const [corner, ...headers] = g.querySelectorAll("[role=columnheader]");
      const cornerRight = corner.getBoundingClientRect().right;
      return {
        cornerRight,
        right: g.getBoundingClientRect().left + g.clientLeft + g.clientWidth,
        // Where the period's first day would be: the day area scrolls under the names.
        dayZero: cornerRight - g.scrollLeft,
        width: headers[0].getBoundingClientRect().width,
        scrollLeft: g.scrollLeft,
        maxScroll: g.scrollWidth - g.clientWidth,
        days: Number(g.getAttribute("aria-colcount")) - 1,
        headers: headers.map((h) => ({
          col: Number(h.getAttribute("aria-colindex")),
          day: h.firstElementChild.textContent.trim(),
          left: h.getBoundingClientRect().left,
          right: h.getBoundingClientRect().right,
        })).sort((a, b) => a.col - b.col),
      };
    })()`;
    const counts = [];
    let view;
    // From the period's first day to its last, about seven weeks a step, the scroll never at
    // rest, so the period does not grow on the left and its days keep their columns; on the
    // right it grows as the view nears the end (UI-30).
    await withoutRest(async () => {
      for (let at = 0; ; at += 1400) {
        await page.evaluate(`${grid}.scrollLeft = ${at}`);
        await page.frames(3);
        view = await page.evaluate(seen);
        const where = `scrolled to ${view.scrollLeft}`;
        const { headers, width } = view;
        counts.push(headers.length);
        assert.ok(headers.length > 0, `no day header ${where}`);
        headers.forEach((h, i) => {
          assert.equal(h.col, headers[0].col + i, `the column indexes run on ${where}`);
          const index = h.col - 2;
          assert.ok(Math.abs(h.left - (view.dayZero + index * width)) < 1, `column ${h.col} is not where its index puts it ${where}`);
          const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12);
          assert.equal(h.day, String(date.getDate()), `column ${h.col} is not ${isoOf(date)} ${where}`);
        });
        assert.ok(headers[0].left <= view.cornerRight, `the first day in view has no header ${where}`);
        const last = headers.at(-1);
        assert.ok(last.right >= view.right || last.col === view.days + 1, `the last day in view has no header ${where}`);
        // A month beyond either edge of the view as well, so a scroll lands on days already
        // there: from the 1st of the month before the first day in view to the last day of the
        // month after the last, as far as the period goes.
        const dateAt = (index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12);
        const firstInView = dateAt(Math.floor(view.scrollLeft / width));
        const lastIndex = Math.min(view.days - 1, Math.floor((view.scrollLeft + view.right - view.cornerRight - 1) / width));
        const lastInView = dateAt(lastIndex);
        const from = Math.max(0, dayIndexOf(isoOf(new Date(firstInView.getFullYear(), firstInView.getMonth() - 1, 1, 12))));
        const to = Math.min(view.days - 1, dayIndexOf(isoOf(new Date(lastInView.getFullYear(), lastInView.getMonth() + 2, 0, 12))));
        assert.ok(headers[0].col - 2 <= from, `the month before the view is not rendered ${where}: from column ${headers[0].col}`);
        assert.ok(last.col - 2 >= to, `the month after the view is not rendered ${where}: to column ${last.col}`);
        // Once the last day of the period opened on is in view.
        if (lastIndex >= days - 1 || view.scrollLeft >= view.maxScroll - 1) break;
      }
    });
    assert.ok(counts.length >= 4, `only ${counts.length} positions across the period`);
    // The months in view and one either side: never more than that, wherever the view is.
    const inView = Math.ceil((view.right - view.cornerRight) / view.width);
    const most = (Math.ceil(inView / 28) + 3) * 31;
    assert.ok(Math.max(...counts) <= most, `day headers at each position: ${counts}, more than ${most}`);
  }),
);

// A row's runs are windowed by month as the days are: it holds those of the months rendered,
// not of the whole period, so the DOM stays within its budget as the period grows to 36
// months (change spec 0020's measurement, docs/decisions/0045).
test(
  "[UI-1] a row holds the runs of the months in view and one either side, not every run of the period, and draws each one as the view reaches it",
  flow(async () => {
    const start = periodStart();
    // A one-day absence on a weekday in each month of the period from its fourth, away from
    // its start, where the view at rest would grow it (UI-30).
    const dates = [];
    for (let month = 3; month < 16; month++)
      dates.push(isoOf(weekdayFrom(new Date(start.getFullYear(), start.getMonth() + month, 10, 12), 1)));
    const seeded = [];
    try {
      for (const date of dates) seeded.push(await addOwnAbsence({ startDate: date, endDate: date, type: "Other" }));
      await openCalendar();
      // The runs drawn in your own row, and the months rendered.
      const held = `(() => {
        const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
        const row = [...document.querySelectorAll(".calendar-row")].find((r) => Math.abs(r.getBoundingClientRect().top - mine.top) < 1);
        return { runs: row ? row.querySelectorAll("[role=gridcell].absence-other").length : 0, months: ${monthLabels}.length };
      })()`;
      for (const date of dates) {
        const { run } = await drawnOn(date);
        assert.ok(run?.classes.includes("absence-other"), `the run on ${date} not drawn once in view`);
        const { runs, months } = await page.evaluate(held);
        assert.ok(runs >= 1 && runs <= months, `your row holds ${runs} runs with ${months} months rendered, shown ${date}`);
      }
    } finally {
      for (const id of seeded) await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

/** The grid's month labels rendered now, each with the index of the day its left edge
 * stands on, its text and its tooltip. */
const monthLabels = `(() => {
  const g = document.querySelector("[role=grid]");
  const [corner, day] = g.querySelectorAll("[role=columnheader]");
  const width = day.getBoundingClientRect().width;
  const dayZero = corner.getBoundingClientRect().right - g.scrollLeft;
  return [...g.querySelectorAll("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")].map((label) => {
    const index = Math.round((label.getBoundingClientRect().left - dayZero) / width);
    return { index, text: label.textContent.trim(), tooltip: label.dataset.tooltip ?? null };
  });
})()`;

/** Runs `fn` with the grid's scroll never at rest as far as the app can tell: its scrollend
 * events are stopped on their way down, so the period does not grow or shift on the left
 * (UI-30) while a flow reads the days of the period opened on by their columns. */
async function withoutRest(fn) {
  await page.evaluate(`window.e2eNoRest = (e) => e.stopPropagation(); window.addEventListener("scrollend", window.e2eNoRest, true)`);
  try {
    return await fn();
  } finally {
    await page.evaluate(`window.removeEventListener("scrollend", window.e2eNoRest, true)`);
  }
}

/** Scrolls the grid to `left`, and back the position it reached. */
async function scrollGridTo(left) {
  await page.evaluate(`document.querySelector("[role=grid]").scrollLeft = ${left}`);
  await page.frames(3);
  return page.evaluate(`(() => {
    const g = document.querySelector("[role=grid]");
    return { left: g.scrollLeft, end: g.scrollLeft >= g.scrollWidth - g.clientWidth - 1 };
  })()`);
}

// The grid opens on the period around today, every visit, and caches it per calendar
// quarter, the quarters of that period alone (docs/decisions/0039).
test(
  "[UI-22] [UI-8] the grid opens on the period around today, from the first day of the month three months back to the last of the twelfth month ahead, and caches its quarters alone",
  flow(async () => {
    const absencesKeys = `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}absences:`)})).sort()`;
    const holidaysKeys = `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}holidays:`)})).sort()`;
    // A year's cache as the calendar kept it before, and no copy of the period's, so the
    // period is read from the network and written.
    await openCalendar();
    await page.evaluate(`[...${absencesKeys}, ...${holidaysKeys}].forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(${JSON.stringify(`${STORAGE_PREFIX}absences:${new Date().getFullYear()}.v3`)}, "[]")`);
    await openCalendar();

    assert.equal(
      await page.evaluate(`document.querySelector("[role=grid]").getAttribute("aria-colcount")`),
      String(periodDays() + 1),
      "the grid's column count: the names, then every day of the period",
    );
    // Each quarter of the period, and nothing else: the older year's key is swept. Read
    // before the view goes near an end, where the period would grow (UI-30).
    const expected = periodQuarters();
    await page.waitFor(`${absencesKeys}.length === ${expected.length}`, { what: "the period's quarters cached" });
    assert.deepEqual(
      await page.evaluate(absencesKeys),
      expected.map((q) => `${STORAGE_PREFIX}absences:${q}.v4`).sort(),
      "the absences cached",
    );
    assert.deepEqual(
      await page.evaluate(holidaysKeys),
      expected.map((q) => `${STORAGE_PREFIX}holidays:${q}.v2`).sort(),
      "the holidays cached",
    );

    // Its first day, by a scroll that never rests, so the period does not grow there first;
    // and its last, which the period grows past at once.
    const first = await withoutRest(async () => {
      await scrollGridTo(0);
      return page.evaluate(`(() => {
        const h = document.querySelector('[role=columnheader][aria-colindex="2"]');
        return h && { day: h.firstElementChild.textContent.trim(), weekday: h.lastElementChild.textContent.trim() };
      })()`);
    });
    const start = periodStart();
    const weekday = await page.evaluate(`new Intl.DateTimeFormat(navigator.language, { weekday: "short" }).format(new Date(${start.getFullYear()}, ${start.getMonth()}, 1, 12))`);
    assert.deepEqual(first, { day: "1", weekday }, "the period's first day");
    await scrollGridTo(`${periodDays() * 28}`);
    const last = await page.evaluate(`(() => {
      const h = document.querySelector('[role=columnheader][aria-colindex="${periodDays() + 1}"]');
      return h && h.firstElementChild.textContent.trim();
    })()`);
    const lastDay = new Date(periodEnd().getFullYear(), periodEnd().getMonth(), 0, 12);
    assert.equal(last, String(lastDay.getDate()), `the period's last day, ${isoOf(lastDay)}`);
  }),
);

/** A weekday on or before (`step` -1) or on or after (`step` 1) the date. */
function weekdayFrom(date, step) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + step);
  return d;
}

/** A script for the next document that moves its clock to `start` (ms since the epoch), from
 * where it runs on as the real one does, before the app's own scripts run. Date alone: the
 * timers still count real time, as they do on a page left open across midnight.
 * `__e2eClock(ms)` moves it again, as time passing while a page is hidden would. */
function shiftedClock(start) {
  return `(() => {
    const Real = Date;
    let offset = ${start} - Real.now();
    function Shifted(...args) {
      if (!new.target) return new Real(Real.now() + offset).toString();
      return args.length === 0 ? new Real(Real.now() + offset) : new Real(...args);
    }
    Shifted.prototype = Real.prototype;
    Shifted.now = () => Real.now() + offset;
    Shifted.parse = Real.parse;
    Shifted.UTC = Real.UTC;
    globalThis.Date = Shifted;
    globalThis.__e2eClock = (ms) => { offset = ms - Real.now(); };
  })();`;
}

// What the page shows of today follows the day while it stays open: at midnight, by a timer,
// and when the page is shown again, since a hidden tab's timers are throttled and a sleeping
// laptop's stop. The period is the one opened, around the day it was opened on (UI-22).
test(
  "[UI-29] with the page open across midnight, today's outline and Off today first move to the new day, at midnight and when the page is shown again, and the period stays",
  flow(async () => {
    // A Tuesday, so the day after it and the one after that are weekdays, which an absence
    // can be on (ABS-13).
    const day = new Date();
    while (day.getDay() !== 2) day.setDate(day.getDate() + 1);
    const at = (offset, hours, minutes = 0, seconds = 0) =>
      new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, hours, minutes, seconds).getTime();
    const iso = (offset) => isoOf(new Date(at(offset, 12)));
    const { start } = periodAroundDay(iso(0));
    const outlined = (offset) => `(() => {
      const g = document.querySelector("[role=grid]");
      const h = g.querySelector('[role=columnheader][aria-colindex="${colIn(iso(offset), start)}"]');
      const halves = [...g.querySelectorAll(".border-today")].filter((e) => !e.closest(".calendar-names"));
      return !!h && halves.length === 2 && h.firstElementChild.classList.contains("text-today") &&
        halves.every((e) => Math.abs(e.getBoundingClientRect().left - h.getBoundingClientRect().left) < 1);
    })()`;
    const mineFirst = `[...[...document.querySelectorAll(".calendar-name")]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0].children]
      .some((e) => e.textContent.trim() === "You")`;
    const showAgain = (ms) => page.evaluate(`__e2eClock(${ms}); document.dispatchEvent(new Event("visibilitychange"))`);

    // Two people who sort before your row by name, and an absence of yours on the day after:
    // Off today first puts your row first on that day alone.
    const created = await addFillers(2, "midnight");
    const absence = await addOwnAbsence({ startDate: iso(1), endDate: iso(1), type: "Other" });
    const sortKey = JSON.stringify(`${STORAGE_PREFIX}teamSortMode`);
    const sortBefore = await page.evaluate(`localStorage.getItem(${sortKey})`);
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: shiftedClock(at(0, 12)) });
    try {
      await page.evaluate(`localStorage.setItem(${sortKey}, '"absentToday"')`);
      await openCalendar();
      await page.waitFor(`document.querySelectorAll(".calendar-name").length >= 3 && ${outlined(0)}`, {
        what: `today's outline on ${iso(0)}`,
      });
      assert.equal(await page.evaluate(mineFirst), false, `your row first on ${iso(0)}`);
      const opened = await page.evaluate(gridAt);

      // Shown again two seconds before midnight, still the same day; then midnight passes
      // with the page open.
      await showAgain(at(0, 23, 59, 58));
      await page.frames(2);
      assert.ok(await page.evaluate(outlined(0)), `today's outline moved from ${iso(0)} before midnight`);
      await page.waitFor(outlined(1), { what: `today's outline on ${iso(1)} after midnight` });
      await page.waitFor(mineFirst, { what: `your row first on ${iso(1)}, the day you are off` });
      assert.deepEqual(await page.evaluate(gridAt), opened, "the grid's period or place after midnight");

      // A day later, the page shown again before the timer of the next midnight is due.
      await showAgain(at(2, 12));
      await page.waitFor(outlined(2), { what: `today's outline on ${iso(2)} once the page is shown again` });
      await page.waitFor(`!(${mineFirst})`, { what: `your row back in its place by name on ${iso(2)}` });
      assert.deepEqual(await page.evaluate(gridAt), opened, "the grid's period or place once the page is shown again");
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      await page.evaluate(sortBefore === null
        ? `localStorage.removeItem(${sortKey})`
        : `localStorage.setItem(${sortKey}, ${JSON.stringify(sortBefore)})`);
      // Back to the real clock for the flows after this one.
      await page.navigate(APP_URL.href);
      await api(APP_URL, `api/absences/${absence}`, { method: "DELETE" });
      for (const id of created) await api(APP_URL, `api/admin/people/${id}`, { method: "DELETE" });
    }
  }),
);

// An absence is clamped to the period, not to a year: across 31 December it is one run, and
// where the period's edge cuts it, it fades toward that edge (docs/decisions/0039). The view
// meets an edge only while the scroll runs, before the period grows past it (UI-30): at the
// start, which waits for the scroll to rest, and at the end once the period is three months
// over 36, as far as it grows before a rest.
test(
  "[UI-2] [UI-3] [UI-13] an absence across 31 December is one run, and one the period's edge cuts fades toward that edge only, says so in its name and tooltip, and does not fade under forced colors",
  flow(async () => {
    const start = periodStart();
    // The day after the period grown as far as it goes with the scroll never at rest: three
    // months at a time from 16, to 37.
    const end = new Date(start.getFullYear(), start.getMonth() + 37, 1, 12);
    const day = (base, offset) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, 12);
    // The period's first 31 December, whatever its weekday: a period starts on the 1st of a
    // month and runs sixteen months, so it always holds one and the 1 January after it.
    const newYearsEve = new Date(start.getFullYear(), 11, 31, 12);
    assert.ok(day(newYearsEve, 1) < end, `no 1 January after ${isoOf(newYearsEve)} in the period`);
    const acrossTheYear = {
      startDate: isoOf(weekdayFrom(day(newYearsEve, -2), -1)),
      endDate: isoOf(weekdayFrom(day(newYearsEve, 3), 1)),
      type: "Other",
    };
    const absences = [
      // Cut by the period's first day, and by its last.
      { startDate: isoOf(weekdayFrom(day(start, -5), -1)), endDate: isoOf(weekdayFrom(day(start, 10), 1)), type: "Vacation" },
      { startDate: isoOf(weekdayFrom(day(end, -12), -1)), endDate: isoOf(weekdayFrom(day(end, 4), 1)), type: "Vacation" },
      acrossTheYear,
    ];
    const seeded = [];
    try {
      for (const absence of absences) seeded.push(await addOwnAbsence(absence));
      await openCalendar();
      // Read, though drawn only once their months are rendered (UI-1).
      await page.waitFor(`${periodReads} >= 4`, { what: "the period read" });
      await withoutRest(async () => {
        const grid = `document.querySelector("[role=grid]")`;
        for (let columns = null; ; ) {
          const now = await page.evaluate(`${grid}.getAttribute("aria-colcount")`);
          if (now === columns) break;
          columns = now;
          await scrollGridTo(1e7);
        }
        assert.equal(
          await page.evaluate(`${grid}.getAttribute("aria-colcount")`),
          String(Math.round((end - start) / 86_400_000) + 1),
          "the period grown with the scroll never at rest",
        );
        // The period's first read, in two ranges, and one for each quarter it grew by.
        await page.waitFor(`${periodReads} >= ${2 * (2 + 7)}`, { what: "the quarters the period grew by read" });
        // The period's first weekday and its last: the runs there are the ones cut.
        const fade = "rgba(0, 0, 0, 0.2)";
        const fades = (mask) => mask.split(fade).length - 1;
        const first = (await drawnOn(isoOf(weekdayFrom(start, 1)))).run;
        assert.ok(first, "nothing drawn on the period's first weekday");
        assert.match(first.mask, /^linear-gradient\((to right|90deg),/, "the run cut by the period's start");
        assert.equal(fades(first.mask), 1, `the run cut by the period's start fades at one end: ${first.mask}`);
        const last = (await drawnOn(isoOf(weekdayFrom(day(end, -1), -1)))).run;
        assert.ok(last, "nothing drawn on the period's last weekday");
        assert.match(last.mask, /^linear-gradient\((to left|270deg),/, "the run cut by the period's end");
        assert.equal(fades(last.mask), 1, `the run cut by the period's end fades at one end: ${last.mask}`);
        // The run after the cut one, still the same absence, does not fade.
        const inside = (await drawnOn(isoOf(weekdayFrom(day(start, 10), 1)))).run;
        assert.equal(inside?.mask, "none", "a run of the cut absence away from the edge");

        // What the fade says, said in words too: in a cut run's accessible name and tooltip.
        const continues = (where) => `(continues ${where} the period shown)`;
        const firstWeekday = isoOf(weekdayFrom(start, 1));
        const lastWeekday = isoOf(weekdayFrom(day(end, -1), -1));
        assert.ok(first.label.includes(continues("before")), `the cut run's accessible name: ${first.label}`);
        assert.ok(!first.label.includes(continues("after")), `the cut run's accessible name: ${first.label}`);
        assert.ok(last.label.includes(continues("after")), `the cut run's accessible name: ${last.label}`);
        assert.ok(!inside.label.includes("continues"), `a run away from the edge: ${inside.label}`);
        await showDay(firstWeekday);
        const [read] = await accessibility(`[${runOn(firstWeekday)}]`);
        assert.ok(read.name.includes(continues("before")), `the cut run as read: ${read.name}`);
        for (const [iso, where] of [[firstWeekday, "before"], [lastWeekday, "after"]])
          assert.ok((await tooltipOn(iso)).includes(continues(where)), `the tooltip on ${iso} does not say it continues ${where}`);

        // Under forced colors no fade: the run is drawn whole in its system color.
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
        try {
          for (const iso of [firstWeekday, lastWeekday])
            assert.equal((await drawnOn(iso)).run?.mask, "none", `the cut run on ${iso} under forced colors`);
        } finally {
          await page.send("Emulation.setEmulatedMedia", { features: [] });
        }

        // Across 31 December, one run per stretch of weekdays or of weekend, as anywhere else,
        // none faded: the year's end cuts nothing.
        await showDay(isoOf(newYearsEve));
        const indexes = [];
        for (let i = dayIndexOf(acrossTheYear.startDate); i <= dayIndexOf(acrossTheYear.endDate); i++) indexes.push(i);
        const weekend = (index) => [0, 6].includes(day(start, index).getDay());
        const stretches = indexes.filter((i, k) => k === 0 || weekend(i) !== weekend(indexes[k - 1])).length;
        const runs = await page.evaluate(`(() => {
          const g = document.querySelector("[role=grid]");
          const [corner, header] = g.querySelectorAll("[role=columnheader]");
          const width = header.getBoundingClientRect().width;
          const dayZero = corner.getBoundingClientRect().right - g.scrollLeft;
          const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
          const y = mine.top + mine.height / 2;
          const cells = [...document.querySelectorAll(".calendar-row [role=gridcell]")];
          const found = ${JSON.stringify(indexes)}.map((i) => {
            const x = dayZero + (i + 0.5) * width;
            return cells.find((e) => {
              const b = e.getBoundingClientRect();
              return b.left <= x && x <= b.right && b.top <= y && y <= b.bottom;
            });
          });
          const distinct = [...new Set(found)];
          return {
            missing: found.filter((e) => !e).length,
            count: distinct.length,
            masks: distinct.filter(Boolean).map((e) => getComputedStyle(e).maskImage),
          };
        })()`);
        assert.equal(runs.missing, 0, `days from ${acrossTheYear.startDate} to ${acrossTheYear.endDate} with nothing drawn`);
        assert.equal(runs.count, stretches, `the absence across 31 December is not one run per stretch of days: ${runs.count}, not ${stretches}`);
        assert.deepEqual(runs.masks, Array(stretches).fill("none"), "a run of the absence across 31 December fades");
      });
    } finally {
      for (const id of seeded) await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

// The year is said in the month labels, where it changes and where the period starts, rather
// than in a header row of its own (docs/decisions/0039), and every label says its month and
// year in its tooltip (docs/decisions/0042). Months and weekdays are named in English, as the
// rest of the app is, whatever the browser's language (docs/decisions/0044).
test(
  "[UI-24] [UI-25] only January's and the first month's labels name their year, every tooltip its month and year, in English in a Spanish browser as the weekdays are, and Find date takes them",
  flow(async () => {
    // The browser's language as a page reads it, navigator.language, and the one Intl formats
    // in by default.
    const { userAgent, languages } = await page.evaluate(`({ userAgent: navigator.userAgent, languages: navigator.languages.join(",") })`);
    await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "es-ES" });
    await page.send("Emulation.setLocaleOverride", { locale: "es-ES" });
    try {
      await openCalendar();
      assert.equal(await page.evaluate("navigator.language"), "es-ES", "the browser's language");
      const start = periodStart();
      const seen = new Map();
      const weekdays = new Set();
      // Across the period opened on, to its last day, the scroll never at rest, so the period
      // does not grow on the left and its days keep their columns (UI-30). The months it grows
      // by on the right are not counted.
      const lastShown = `(() => {
        const h = document.querySelector('[role=columnheader][aria-colindex="${periodDays() + 1}"]');
        const g = document.querySelector("[role=grid]");
        return !!h && h.getBoundingClientRect().right <= g.getBoundingClientRect().left + g.clientLeft + g.clientWidth + 0.5;
      })()`;
      await withoutRest(async () => {
        for (let at = 0; ; at += 1400) {
          const view = await scrollGridTo(at);
          for (const label of await page.evaluate(monthLabels)) if (label.index < periodDays()) seen.set(label.index, label);
          for (const weekday of await page.evaluate(`[...document.querySelectorAll("[role=grid] [role=columnheader][aria-colindex]")]
            .filter((h) => h.getAttribute("aria-colindex") !== "1").map((h) => h.lastElementChild.textContent.trim())`))
            weekdays.add(weekday);
          if (view.end || (await page.evaluate(lastShown))) break;
        }
      });
      const months = [];
      for (const d = new Date(start); d < periodEnd(); d.setMonth(d.getMonth() + 1)) months.push(new Date(d));
      assert.deepEqual(
        [...seen.keys()].sort((a, b) => a - b),
        months.map((m) => dayIndexOf(isoOf(m))),
        "a label at the start of every month of the period",
      );
      const expected = months.map((m, i) => ({
        text: i === 0 || m.getMonth() === 0 ? `${MONTH_NAMES[m.getMonth()]} ${m.getFullYear()}` : MONTH_NAMES[m.getMonth()],
        tooltip: `${MONTH_NAMES[m.getMonth()]} ${m.getFullYear()}`,
      }));
      assert.deepEqual(
        months.map((m) => seen.get(dayIndexOf(isoOf(m))).text),
        expected.map((e) => e.text),
        "the month labels",
      );
      assert.deepEqual(
        months.map((m) => seen.get(dayIndexOf(isoOf(m))).tooltip),
        expected.map((e) => e.tooltip),
        "the month labels' tooltips",
      );
      assert.deepEqual([...weekdays].sort(), ["Fri", "Mon", "Sat", "Sun", "Thu", "Tue", "Wed"], "the day header's weekdays");

      // What a label names, Find date takes, there too.
      const named = expected.at(-1).tooltip;
      await typeDate(named);
      await page.frames(1);
      assert.deepEqual(await page.evaluate(findPreview), { shortcut: null, preview: `→ ${named}`, enter: true }, `the preview of "${named}"`);
      await press("Escape");
    } finally {
      await page.send("Emulation.setLocaleOverride", {});
      await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: languages });
    }

    // Shown on hover: the pointer moved along a label in view, across the days under it, as
    // the grid's own hover follows them.
    await scrollGridTo(0);
    const label = await page.evaluate(`(() => {
      const g = document.querySelector("[role=grid]");
      const [corner, day] = g.querySelectorAll("[role=columnheader]");
      const left = corner.getBoundingClientRect().right;
      const width = day.getBoundingClientRect().width;
      const inView = [...g.querySelectorAll("[role=row]:first-child > div.absolute:not([role]):not(.border-today)")]
        .find((l) => l.getBoundingClientRect().left >= left);
      const r = inView.getBoundingClientRect();
      return { x: r.left + width / 2, y: r.top + r.height / 2, width, tooltip: inView.dataset.tooltip ?? null };
    })()`);
    try {
      for (let step = 0; step < 4; step++) {
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: label.x + step * label.width, y: label.y });
        await page.frames(2);
      }
      const shown = await page.waitFor(
        `(() => { const tip = document.querySelector("#app-tooltip"); return tip.dataset.shown === "true" && tip.textContent.trim(); })()`,
        { what: "the tooltip of a month label hovered" },
      );
      assert.equal(shown, label.tooltip, "the tooltip shown on a month label");
    } finally {
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
      await page.waitFor(`document.querySelector("#app-tooltip").dataset.shown !== "true"`, { what: "the tooltip hidden" });
    }
  }),
);

// The own row has a bar down its name cell's left edge and a "You" tag after the name, in
// today's red (docs/decisions/0035).
test(
  "[UI-19] your own row's name cell has an ink bar at its left edge and a \"You\" tag in today's red, and no other row has either",
  flow(async () => {
    // Someone else, so there is a row that must have neither.
    const { status, body } = await api(APP_URL, "api/admin/people", {
      method: "POST",
      body: JSON.stringify({ username: "youcheck", displayName: "Aaa Someone Else" }),
    });
    assert.equal(status, 201, "creating someone else");
    try {
      await openCalendar();
      // The people paint from the cache first, which holds no one added since it was written.
      await page.waitFor(
        `[...document.querySelectorAll(".calendar-name")].some((c) => c.textContent.includes("Aaa Someone Else"))`,
        { what: "the row of the person added" },
      );
      const cells = await page.evaluate(`(() => {
        const mineTop = document.querySelector(".calendar-mine").getBoundingClientRect().top;
        // Today's outline, not the tag itself, which is in the names column.
      const marker = [...document.querySelectorAll("[role=grid] .border-today")]
        .find((e) => !e.closest(".calendar-names"));
      const today = getComputedStyle(marker).borderLeftColor;
        const ink = getComputedStyle(document.body).color;
        return [...document.querySelectorAll(".calendar-name")].map((cell) => {
          const tag = [...cell.children].find((e) => e.textContent.trim() === "You");
          const s = tag && getComputedStyle(tag);
          return {
            mine: cell.getBoundingClientRect().top === mineTop,
            // Tailwind draws a shadow as several layers, all but this one transparent.
            bar: getComputedStyle(cell).boxShadow.includes(ink + " 3px 0px 0px 0px inset"),
            tag: s ? { color: s.color === today, outline: s.borderColor === today && s.borderStyle === "solid", width: tag.getBoundingClientRect().width > 0 } : null,
          };
        });
      })()`);
      const mine = cells.filter((c) => c.mine);
      assert.equal(mine.length, 1, "your own row's name cell");
      assert.deepEqual(
        mine[0],
        { mine: true, bar: true, tag: { color: true, outline: true, width: true } },
        "your own name cell",
      );
      const others = cells.filter((c) => !c.mine);
      assert.ok(others.length > 0, "no other rows to compare with");
      assert.deepEqual(
        others.filter((c) => c.bar || c.tag !== null),
        [],
        "other rows with the bar or the tag",
      );
    } finally {
      await api(APP_URL, `api/admin/people/${body.id}`, { method: "DELETE" });
    }
  }),
);

/** The one Sort label too long for its button in the web font (docs/decisions/0034). Any
 * other label that is cut there fails. */
const SORT_CUT_IN_WEB_FONT = "Off today first, then name";

test(
  "[UI-13] [UI-25] the Sort and Filter buttons say what they are set to, Filter its regions alone; every label but Sort's longest fits in the web font, and Sort's is in its tooltip",
  flow(async () => {
    await openCalendar();
    const sortButton = `[data-perf="sort"] > button`;
    const sortLabel = `document.querySelector(${JSON.stringify(sortButton)}).textContent.trim()`;
    const sortTooltip = `document.querySelector('[data-perf="sort"]').dataset.tooltip`;
    const initial = await page.evaluate(sortLabel);

    // Each option in turn, so the longest of them is among the labels that have to fit.
    await page.click(sortButton);
    const options = await page.evaluate(`[...document.querySelectorAll('[data-perf^="sort-"]')]
      .map((b) => ({ hook: b.dataset.perf, label: b.lastChild.textContent.trim() }))`);
    await page.click(sortButton);
    assert.ok(options.length > 1, "the sort panel offered no options");
    // Named after the toolbar's Off today, and still stored as absentToday, the value a
    // member's saved sort holds (docs/decisions/0031).
    assert.equal(
      options.find((o) => o.hook === "sort-absentToday")?.label,
      "Off today first, then name",
      "the sort by who is off today",
    );
    for (const { hook, label } of options) {
      await page.click(sortButton);
      await page.click(`[data-perf="${hook}"]`);
      await page.waitFor(`${sortLabel} === ${JSON.stringify(`Sort: ${label}`)}`, {
        what: `the Sort button to say "Sort: ${label}"`,
      });
      // Sort is as wide as the search box and Filter (docs/decisions/0029), which its
      // longest option outruns in the web font since the button carries an icon
      // (docs/decisions/0034): it may be cut, and its tooltip is where it is read in full.
      // Nothing else may be. The fallback face is not asked (docs/decisions/0035).
      assert.equal(await page.evaluate(sortTooltip), `Sort: ${label}`, "the Sort button's tooltip");
      const { webFont } = await inBothFaces(() => page.evaluate(headerControls));
      assert.deepEqual(
        overflowing(webFont).filter((name) => name !== `Sort: ${SORT_CUT_IN_WEB_FONT}`),
        [],
        `with "Sort: ${label}", in the web font`,
      );
    }
    // Back to what it was, which the browser keeps for the flows after this one.
    await page.click(sortButton);
    await page.click(`[data-perf="${options.find((o) => initial === `Sort: ${o.label}`).hook}"]`);
    await page.waitFor(`${sortLabel} === ${JSON.stringify(initial)}`, { what: "the sort put back" });

    // Twelve regions, kept by the browser as a choice in the panel is. The panel holds the
    // regions alone, and a find moves the period without naming itself on Filter: Find date
    // is a place to go beside "Find today", not a filter (docs/decisions/0039,
    // docs/decisions/0042).
    const filterKey = `${STORAGE_PREFIX}teamRegionFilter`;
    const regions = Array.from({ length: 12 }, (_, i) => `R${i}`);
    await page.evaluate(`localStorage.setItem(${JSON.stringify(filterKey)}, ${JSON.stringify(JSON.stringify(regions))})`);
    try {
      await page.navigate(APP_URL.href);
      const filterButton = `[data-perf="filter"] > button`;
      const filterLabel = `document.querySelector(${JSON.stringify(filterButton)})?.textContent.trim()`;
      await page.waitFor(`${filterLabel} === "Filter: 12 regions"`, { what: "the region count on Filter" });
      await page.click(filterButton);
      await page.waitFor(`document.querySelector('[data-perf="region"]')`, { what: "the filter panel" });
      assert.equal(
        await page.evaluate(`document.querySelectorAll('[data-perf="find-date"]').length`),
        1,
        "Find date, outside the panel, and no other",
      );
      assert.equal(
        await page.evaluate(`!!document.querySelector('[data-perf="region"]').closest("body > div")?.querySelector('[data-perf="find-date"]')`),
        false,
        "Find date in the filter panel",
      );
      await press("Escape");
      const later = String(new Date().getFullYear() + 2);
      await findDate(later, `${later}-01-01`, "left");
      assert.equal(await page.evaluate(filterLabel), "Filter: 12 regions", "Filter in another period");
      const { webFont } = await inBothFaces(() => page.evaluate(headerControls));
      assert.deepEqual(overflowing(webFont), [], `with "Filter: 12 regions"`);
    } finally {
      await page.evaluate(`localStorage.removeItem(${JSON.stringify(filterKey)})`);
    }
  }),
);

/** A date as the API and the calendar write it, in this machine's time zone, which is the
 * browser's. */
function isoOf(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}

/** What a color token of theme.css comes to on screen now, as the browser reports a
 * computed color: light-dark() resolved for the mode in effect, and not replaced under
 * forced colors. Set through CSSOM, which the shell's style-src allows. */
function tokenColor(token) {
  return page.evaluate(`(() => {
    const probe = document.createElement("div");
    probe.style.forcedColorAdjust = "none";
    probe.style.color = "var(--color-${token})";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  })()`);
}

/** The colors of the date and the weekday in the day header of `iso`, a day the calendar
 * shows, scrolled into view. */
async function dayHeaderText(iso) {
  await showDay(iso);
  return page.evaluate(`(() => {
    const [date, weekday] = ${dayHeader(iso)}.children;
    return { date: getComputedStyle(date).color, weekday: getComputedStyle(weekday).color };
  })()`);
}

/** Sets the signed-in member's region, or clears it with null. */
async function setOwnRegion(homeCity) {
  const { status } = await api(APP_URL, "api/people/me", {
    method: "PUT",
    body: JSON.stringify({ displayName: "E2E Member", homeCity }),
  });
  assert.equal(status, 200, `setting your region to ${homeCity}`);
}

test(
  "[UI-13] a bank holiday's day header is written in ink, today's included, and today keeps its outline",
  flow(async () => {
    const today = new Date();
    // Another day of the period, months after today, so a holiday that is not today is
    // looked at too: away from either end, which the period would grow from (UI-30) and move
    // the day's column with it.
    const other = new Date(today.getFullYear(), today.getMonth() + 4, 2, 12);
    const created = [];
    // A holiday can be added only in a region someone in the team is in.
    await setOwnRegion("FR");
    try {
      for (const date of [today, other]) {
        const { status, body } = await api(APP_URL, "api/bank-holidays", {
          method: "POST",
          body: JSON.stringify({ region: "FR", date: isoOf(date), name: "E2E Holiday" }),
        });
        assert.equal(status, 201, `adding the holiday on ${isoOf(date)}`);
        created.push(body.id);
      }
      await openCalendar();
      // Today's header is in view; the other day's is scrolled to by dayHeaderText.
      await page.waitFor(`${dayHeader(isoOf(today))}?.classList.contains("bg-holiday")`, {
        what: "today's holiday in its day header",
      });
      const ink = await tokenColor("ink");
      for (const date of [today, other])
        assert.deepEqual(await dayHeaderText(isoOf(date)), { date: ink, weekday: ink }, isoOf(date));
      assert.ok(
        // The own row's "You" tag is outlined in today's red too (docs/decisions/0035): it is
        // in the names column, and not counted.
        await page.evaluate(`[...document.querySelectorAll(".border-today")]
          .filter((e) => !e.closest(".calendar-names")).length === 2`),
        "today's outline, header and body, is not there",
      );
    } finally {
      for (const id of created) await api(APP_URL, `api/bank-holidays/${id}`, { method: "DELETE" });
      await setOwnRegion(null);
    }
  }),
);

/** Adds an absence of the signed-in member's and returns its id. */
async function addOwnAbsence(absence) {
  const { status, body } = await api(APP_URL, "api/absences", {
    method: "POST",
    body: JSON.stringify(absence),
  });
  assert.equal(status, 201, `adding ${JSON.stringify(absence)}`);
  return body.id;
}

/** `count` weekdays from the period's fourth month, two days apart or more and none of them
 * today: dates for seeded absences that each come out as a run of its own. Away from the
 * period's start, which shown at rest would grow the period (UI-30) and move their columns. */
function spacedWeekdays(count) {
  const today = isoOf(new Date());
  const found = [];
  const start = periodStart();
  for (const d = new Date(start.getFullYear(), start.getMonth() + 3, 1, 12); found.length < count; d.setDate(d.getDate() + 2))
    if (d.getDay() !== 0 && d.getDay() !== 6 && isoOf(d) !== today) found.push(isoOf(d));
  return found;
}

/** How the day `iso` is drawn, scrolled into view: the run in your own row there and the
 * column under it, each as its computed style says, and your own row's overlay. Found by
 * position, since the grid places everything by its geometry: the day's header gives the
 * column, your row's overlay the row. */
async function drawnOn(iso) {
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

/** An expression for the run drawn in your own row on the day `iso`, a day in view. */
const runOn = (iso) => `(() => {
  const header = ${dayHeader(iso)}.getBoundingClientRect();
  const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
  const x = header.left + header.width / 2;
  const y = mine.top + mine.height / 2;
  return [...document.querySelectorAll(".calendar-row [role=gridcell]")].find((e) => {
    const r = e.getBoundingClientRect();
    return r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
  });
})()`;

/** The tooltip the pointer gets over your own row on the day `iso`, scrolled into view. */
async function tooltipOn(iso) {
  await showDay(iso);
  const { x, y } = await page.evaluate(`(() => {
    const header = ${dayHeader(iso)}.getBoundingClientRect();
    const mine = document.querySelector(".calendar-mine").getBoundingClientRect();
    return { x: header.left + header.width / 2, y: mine.top + mine.height / 2 };
  })()`);
  try {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    return await page.waitFor(
      `(() => { const tip = document.querySelector("#app-tooltip"); return tip.dataset.shown === "true" && tip.textContent.trim(); })()`,
      { what: `the tooltip on ${iso}` },
    );
  } finally {
    // Hidden before anything else is hovered, so the next read cannot catch this text.
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    await page.waitFor(`document.querySelector("#app-tooltip").dataset.shown !== "true"`, { what: "the tooltip hidden" });
  }
}

test(
  "[UI-13] under forced colors, fills, the hatch, holiday columns and your own row stay visible",
  flow(async () => {
    const [solid, hatched, holiday] = spacedWeekdays(3);
    const seeded = [];
    let holidayId;
    await setOwnRegion("FR");
    try {
      seeded.push(await addOwnAbsence({ startDate: solid, endDate: solid, type: "Vacation" }));
      seeded.push(
        await addOwnAbsence({
          startDate: hatched,
          endDate: hatched,
          type: "PartOfDay",
          startTime: "09:00:00",
          endTime: "10:00:00",
        }),
      );
      // In a region that is not yours, so your run would stay painted through it.
      const { status, body } = await api(APP_URL, "api/bank-holidays", {
        method: "POST",
        body: JSON.stringify({ region: "FR", date: holiday, name: "E2E Holiday" }),
      });
      assert.equal(status, 201, "adding the holiday");
      holidayId = body.id;

      await openCalendar();
      await page.waitFor(`document.querySelectorAll(".calendar-row .absence-vacation").length > 0`, {
        what: "the seeded absences drawn",
      });
      await page.send("Emulation.setEmulatedMedia", {
        features: [{ name: "forced-colors", value: "active" }],
      });
      try {
        assert.equal(await page.evaluate(`matchMedia("(forced-colors: active)").matches`), true);
        const [vacation, partOfDay, holidayTint] = [
          await tokenColor("absence-vacation"),
          await tokenColor("absence-part-of-day"),
          await tokenColor("holiday"),
        ];

        const run = (await drawnOn(solid)).run;
        assert.equal(run?.backgroundColor, vacation, "a whole-day run lost its color");
        assert.ok(run.outline >= 1, "a whole-day run has no outline");

        const part = (await drawnOn(hatched)).run;
        assert.ok(part?.backgroundImage.includes(partOfDay), "a hatched run lost its hatch");
        assert.ok(part.outline >= 1, "a hatched run has no outline");

        const { column, mine } = await drawnOn(holiday);
        assert.equal(column?.backgroundColor, holidayTint, "a holiday column lost its color");
        assert.ok(column.outline >= 1, "a holiday column has no outline");
        assert.ok(mine.outline >= 1, "your own row has no outline");
        assert.notEqual(mine.outlineColor, "rgba(0, 0, 0, 0)", "your own row's outline is transparent");

        // The legend's swatches, drawn by the same classes as the runs.
        const swatches = await page.evaluate(`[...document.querySelectorAll(
          ":is(.absence-vacation, .absence-other, .absence-part-of-day, .absence-hatch, .bg-holiday):not(.calendar-row *, .calendar-body > *, [role=columnheader])"
        )].map((e) => ({ classes: e.className, outline: getComputedStyle(e).outlineStyle,
          adjust: getComputedStyle(e).forcedColorAdjust }))`);
        assert.ok(swatches.length >= 4, "the legend's swatches are not there");
        for (const { classes, outline, adjust } of swatches)
          assert.deepEqual({ outline, adjust }, { outline: "solid", adjust: "none" }, classes);
      } finally {
        await page.send("Emulation.setEmulatedMedia", { features: [] });
      }
    } finally {
      for (const id of seeded) await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
      if (holidayId) await api(APP_URL, `api/bank-holidays/${holidayId}`, { method: "DELETE" });
      await setOwnRegion(null);
    }
  }),
);

// The section's scroll region runs to the window's right edge and from the header to the
// footer, so its scroll bar is where the window's own would be, while its content stays
// inside the page's padding: 24 px, and above 1920 px also the margin that holds the page to
// 1920 px (docs/decisions/0035).
test(
  "[UI-20] an admin section scrolls in one region whose scroll bar is at the window's right edge, from the header to the footer, with its content inside the page's padding",
  flow(async () => {
    await page.navigate(new URL("admin/people", APP_URL).href);
    await page.waitFor(`document.querySelector("main .list-table")`, { what: "the people table" });
    const [width, height] = await page.evaluate(`[innerWidth, innerHeight]`);
    try {
      for (const at of [1920, 2400]) {
        await page.send("Emulation.setDeviceMetricsOverride", { width: at, height, deviceScaleFactor: 1, mobile: false });
        await page.frames(2);
        const edges = await page.evaluate(`(() => {
          let region = document.querySelector("#peopleSearch");
          while (region && getComputedStyle(region).overflowY !== "auto") region = region.parentElement;
          const r = region.getBoundingClientRect();
          return {
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            content: document.querySelector("main .list-table").getBoundingClientRect().right,
          };
        })()`);
        const header = await page.evaluate(`document.querySelector("header").getBoundingClientRect().bottom`);
        const footer = await page.evaluate(`document.querySelector("footer").getBoundingClientRect().top`);
        const margin = Math.max(0, (at - 1920) / 2) + 24;
        assert.deepEqual(
          edges,
          { right: at, top: header, bottom: footer, content: at - margin },
          `the scroll region and the table's right edge at ${at} px`,
        );
      }
    } finally {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    }
  }),
);

// No requirement names the source list's current item yet: this holds what the review of
// change spec 0009 found broken, until one does.
test(
  "under forced colors, the admin source list still marks the current section",
  flow(async () => {
    await page.navigate(new URL("admin/people", APP_URL).href);
    const links = `[...document.querySelectorAll("main nav a")]`;
    await page.waitFor(
      `${links}.length > 1 && ${links}.some((a) => a.getAttribute("aria-current") === "page")`,
      { what: "the source list, with the current section" },
    );
    await page.send("Emulation.setEmulatedMedia", {
      features: [{ name: "forced-colors", value: "active" }],
    });
    try {
      // How each item reads: its text's color and weight, on whatever is drawn behind it,
      // its own background or the first one under it that is not transparent. Forced
      // colors keep a transparent background's alpha but not its color.
      const items = await page.evaluate(`${links}.map((a) => {
        let behind = a;
        while (behind.parentElement && /, 0\\)$/.test(getComputedStyle(behind).backgroundColor))
          behind = behind.parentElement;
        const s = getComputedStyle(a);
        return {
          current: a.getAttribute("aria-current") === "page",
          look: [s.color, s.fontWeight, getComputedStyle(behind).backgroundColor].join(" / "),
        };
      })`);
      const current = items.find((i) => i.current);
      for (const other of items.filter((i) => !i.current))
        assert.notEqual(current.look, other.look, "the current section reads like the others");
    } finally {
      await page.send("Emulation.setEmulatedMedia", { features: [] });
    }
  }),
);

/** The three kinds of absence the calendar tells apart, each on a date of `dates`: the words
 * that name its type, the color token it is drawn in, whether it is drawn hatched, and the
 * absence to add. */
function threeKinds(dates) {
  const hours = { startTime: "09:00:00", endTime: "10:30:00" };
  return [
    {
      type: "Vacation",
      label: "Vacation",
      token: "absence-vacation",
      hatched: false,
      absence: { type: "Vacation" },
    },
    { type: "Other", label: "Other", token: "absence-other", hatched: false, absence: { type: "Other" } },
    {
      type: "PartOfDay",
      label: "Part of the day",
      token: "absence-part-of-day",
      hatched: true,
      absence: { type: "PartOfDay", ...hours },
    },
  ].map((kind, i) => ({
    ...kind,
    date: dates[i],
    absence: { ...kind.absence, startDate: dates[i], endDate: dates[i] },
  }));
}

/** What is wrong with how `drawn` (a computed style, as drawnOn gives it) shows a kind of
 * absence whose type has the color `color`: nothing, solid in that color, or hatched in it
 * inside a frame of it with the row showing through. */
function fillProblems(drawn, color, hatched) {
  if (!drawn) return ["nothing is drawn"];
  const problems = [];
  const gradient = drawn.backgroundImage.startsWith("repeating-linear-gradient(");
  if (hatched) {
    if (!gradient || !drawn.backgroundImage.includes(color)) problems.push(`not hatched in ${color}`);
    if (drawn.backgroundColor !== "rgba(0, 0, 0, 0)") problems.push("the hatch's gaps are filled");
    if (drawn.borderStyle !== "solid" || drawn.borderColor !== color) problems.push(`no frame in ${color}`);
  } else {
    if (gradient) problems.push("hatched");
    if (drawn.backgroundColor !== color) problems.push(`filled ${drawn.backgroundColor}, not ${color}`);
  }
  return problems;
}

test(
  "[UI-2] each run is filled in its type's color, solid for a whole day, hatched for part of one",
  flow(async () => {
    const kinds = threeKinds(spacedWeekdays(3));
    const seeded = [];
    try {
      for (const kind of kinds) seeded.push(await addOwnAbsence(kind.absence));
      await openCalendar();
      await page.waitFor(`document.querySelectorAll(".calendar-row [role=gridcell][class]").length >= 3`, {
        what: "the seeded absences drawn",
      });
      for (const kind of kinds) {
        const { run } = await drawnOn(kind.date);
        const color = await tokenColor(kind.token);
        const what = `${kind.hatched ? "part-day" : "whole-day"} ${kind.type} on ${kind.date}`;
        assert.deepEqual(fillProblems(run, color, kind.hatched), [], what);
        assert.match(run.label, new RegExp(`\\b${kind.label}\\b`), `${what}: the type is not in its name`);
      }
    } finally {
      for (const id of seeded) await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
    }
  }),
);

/** The swatch beside each entry of "Off today", opened from the toolbar, as drawnOn gives a
 * computed style. The dialog is named "Off today", as its button is. */
async function whosOffSwatches() {
  await openCalendar();
  await page.click("header button", { text: "Off today" });
  await page.waitFor(modalOpen, { what: "the Off today dialog" });
  const { name } = await openDialogAsRead();
  assert.equal(name, "Off today", "the dialog's name");
  return page.waitFor(
    `(() => {
      const items = [...document.querySelectorAll("[aria-modal=true] li")];
      if (items.length === 0) return null;
      return items.map((li) => {
        const s = getComputedStyle(li.querySelector("span"));
        return {
          backgroundColor: s.backgroundColor,
          backgroundImage: s.backgroundImage,
          borderColor: s.borderTopColor,
          borderStyle: s.borderTopStyle,
        };
      });
    })()`,
    { what: "the entries of Off today" },
  );
}

test(
  "[UI-5] [UI-2] Off today shows each reason with the calendar's swatch for it",
  flow(async (t) => {
    const today = isoOf(new Date());
    // No absence starts or ends on a weekend (ABS-13). On one, a whole day is covered by an
    // absence from the Friday before to the Monday after, and a part of the day cannot be
    // had at all, so that kind is left to a weekday's run.
    const weekend = [0, 6].includes(new Date().getDay());
    const nearest = (weekday, step) => {
      const d = new Date();
      while (d.getDay() !== weekday) d.setDate(d.getDate() + step);
      return isoOf(d);
    };
    // One kind at a time: the list has each person once, and there is one of us.
    for (const kind of threeKinds([today, today, today])) {
      if (weekend && kind.type === "PartOfDay") {
        t.diagnostic("Part of the day is not checked on a weekend, where it cannot be");
        continue;
      }
      if (weekend) Object.assign(kind.absence, { startDate: nearest(5, -1), endDate: nearest(1, 1) });
      const id = await addOwnAbsence(kind.absence);
      try {
        const swatches = await whosOffSwatches();
        assert.equal(swatches.length, 1, "entries in Off today");
        const color = await tokenColor(kind.token);
        const what = `${kind.hatched ? "part-day" : "whole-day"} ${kind.type}`;
        assert.deepEqual(fillProblems(swatches[0], color, kind.hatched), [], what);
      } finally {
        await api(APP_URL, `api/absences/${id}`, { method: "DELETE" });
      }
    }

    // A bank holiday of your own region today.
    await setOwnRegion("FR");
    let holidayId;
    try {
      const { status, body } = await api(APP_URL, "api/bank-holidays", {
        method: "POST",
        body: JSON.stringify({ region: "FR", date: today, name: "E2E Holiday" }),
      });
      assert.equal(status, 201, "adding the holiday");
      holidayId = body.id;
      const swatches = await whosOffSwatches();
      assert.equal(swatches.length, 1, "entries in Off today");
      assert.equal(swatches[0].backgroundColor, await tokenColor("holiday"), "the holiday's swatch");
      assert.equal(swatches[0].backgroundImage, "none", "the holiday's swatch is hatched");
    } finally {
      if (holidayId) await api(APP_URL, `api/bank-holidays/${holidayId}`, { method: "DELETE" });
      await setOwnRegion(null);
    }
  }),
);

test(
  "[AUTH-8] [UI-9] signing out leaves nothing under the app's storage prefix",
  flow(async () => {
    // A choice of light or dark is among what signing out removes (UI-12).
    await openProfile();
    await page.click(themeButton, { text: "Dark" });
    await page.waitFor(`document.documentElement.dataset.theme === "dark"`, { what: "dark applied" });
    await openCalendar();
    // The calendar has cached what it loaded, so there is something to remove; and
    // another app on the same origin has keys of its own, which must stay.
    await page.waitFor(
      `Object.keys(localStorage).some((k) => k.startsWith(${JSON.stringify(STORAGE_PREFIX)}))`,
      { what: "the app's cache in localStorage" },
    );
    await page.evaluate(`localStorage.setItem("other-app:kept", "1"),
      sessionStorage.setItem("other-app:kept", "1")`);

    // Read by the next document before any of its own scripts run: what signing out left
    // behind, before the reloaded app stores anything again.
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.__storageAtLoad = {
        local: Object.keys(localStorage),
        session: Object.keys(sessionStorage),
      };`,
    });
    try {
      await page.click("header button", { text: "Sign out" });
      const left = await page.waitFor(`window.__storageAtLoad`, { what: "the page after signing out" });

      const ours = [...left.local, ...left.session].filter((k) => k.startsWith(STORAGE_PREFIX));
      assert.deepEqual(ours, []);
      assert.equal(
        await page.evaluate(`document.documentElement.hasAttribute("data-theme")`),
        false,
        "the theme chosen before signing out is still applied",
      );
      assert.ok(left.local.includes("other-app:kept"), "another app's localStorage key was removed");
      assert.ok(left.session.includes("other-app:kept"), "another app's sessionStorage key was removed");
    } finally {
      await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      await page.evaluate(`localStorage.removeItem("other-app:kept"),
        sessionStorage.removeItem("other-app:kept")`);
    }
  }),
);

// Its policy refuses eval, which Scalar's bundle probes for on every load and then does
// without: that one violation is expected, and any other fails the flow.
test(
  "[SEC-4] the API reference loads under its own policy",
  flow(
    async () => {
      await page.navigate(new URL("scalar/", APP_URL).href);
      // Rendered from the OpenAPI document, which it fetched itself.
      await page.waitFor(`document.body.innerText.includes("/api/config/bootstrap")`, {
        what: "the API reference listing the routes",
        timeout: 20_000,
      });
      // Anything it would fetch late, such as icons, has had its chance to be refused.
      await settle(500);
    },
    { expected: [scalarEvalProbe] },
  ),
);

test(
  "[SEC-1] the shell refuses an injected inline script, and its source file is not served",
  flow(async () => {
    await openCalendar();
    // What an injection would amount to: a script element carrying inline code, inserted
    // into the live page. The policy allows the bootstrap script by its hash and nothing
    // else inline.
    await page.evaluate(`(() => {
      const script = document.createElement("script");
      script.textContent = "window.__injected = true";
      document.head.append(script);
    })()`);
    // The report arrives as an event after the refusal, not with it.
    await until(() => page.violations.some(inlineScriptRefused), "the refusal to be reported");
    assert.equal(await page.evaluate(`window.__injected === true`), false, "the inline script ran");

    // Served off disk it would have no policy at all; it is a missing file instead.
    await page.navigate(new URL("index.html", APP_URL).href);
    assert.equal(await page.evaluate(`typeof window.__bootstrap`), "undefined", "the SPA booted");
    assert.match(await page.evaluate(`document.body.innerText`), /404/);
  }, { expected: [inlineScriptRefused] }),
);

// ---- Signing in through an OIDC provider ------------------------------------------------
//
// These run against instances with a real bearer handler, signing in through the stub
// provider, which is on another origin than the app as any provider is. The stub's origin
// is http, which Auth:Authority accepts only in Development (CFG-2), so the instances run
// in Development with Auth:Provider=Oidc set: the dev identity is off, tokens are validated
// as in production, and only the scheme rule and RequireHttpsMetadata are Development's.

/** Records the app's API requests while `fn` runs: the URL, its Authorization header, and
 * the status it was answered with. */
async function apiRequestsDuring(fn) {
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

/** Opens the app, which sends the browser through the stub's sign-in and back, and waits
 * for it to land signed in: the profile setup offered, or the calendar with your row. */
async function signIn(app) {
  await page.navigate(app.href);
  await page.waitFor(
    `location.origin === ${JSON.stringify(app.origin)} && !location.pathname.endsWith("/callback")
      && (document.querySelector(".calendar-mine") || [...document.querySelectorAll("header button")]
        .some((b) => b.textContent.trim() === "Set up profile"))`,
    { what: `signed in at ${app.origin}`, timeout: 20_000 },
  );
}

/** Calls the API as the stub's member, with a token minted as the stub's /token would. */
function apiAsMember(base, route, init = {}) {
  return api(base, route, {
    ...init,
    headers: { Authorization: `Bearer ${stub.accessToken()}`, ...init.headers },
  });
}

/** Whether a violation is the browser refusing a fetch to the stub's second origin. */
function tokenOriginRefused(v) {
  const origin = `http://localhost:${OIDC_STUB_TOKEN_PORT}`;
  if ("report" in v) return v.report.includes(origin) && /Refused to connect|connect-src/.test(v.report);
  return v.directive === "connect-src" && v.blockedURI.startsWith(origin);
}

test(
  "[AUTH-1] [SEC-1] [SEC-3] signing in through the provider, every API call carries its token",
  flow(async () => {
    // A rerun against the same database starts from no profile too.
    await apiAsMember(OIDC_URL, "api/people/me", { method: "DELETE" });
    const callsBefore = stub.calls.length;

    const requests = await apiRequestsDuring(async () => {
      await signIn(OIDC_URL);
      await page.click("header button", { text: "Set up profile" });
      await page.waitFor(modalOpen, { what: "the onboarding dialog" });
      await setValue("#displayName", "E2E Provider Member");
      await page.click("[aria-modal=true] button", { text: "Get started" });
      await page.waitFor(modalClosed, { what: "the onboarding dialog to close" });
      await page.waitFor(`document.querySelector(".calendar-mine")`, { what: "your own row" });
    });

    // Through the provider: its authorize endpoint, then its token endpoint, on its origin.
    const paths = stub.calls.slice(callsBefore).map((c) => c.path);
    assert.ok(paths.includes("/authorize"), `the provider's endpoints called: ${paths}`);
    assert.ok(paths.includes("/token"), `the provider's endpoints called: ${paths}`);

    // Everything but the anonymous bootstrap went with the provider's token, and the API
    // accepted it: the profile was created and the calendar loaded.
    const authenticated = requests.filter((r) => !r.url.includes("/api/config/bootstrap"));
    assert.ok(authenticated.length > 0, "the app made no API call");
    for (const r of authenticated) {
      assert.match(r.authorization ?? "", /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/, `${r.url} carried no token`);
      assert.ok(r.status < 400 || r.status === 404, `${r.url} was answered ${r.status}`);
    }
    const me = await apiAsMember(OIDC_URL, "api/people/me");
    assert.equal(me.body?.displayName, "E2E Provider Member");
  }),
);

test(
  "[AUTH-8] [SEC-3] signing out ends the session at the provider's end-session endpoint",
  flow(async () => {
    await signIn(OIDC_URL);
    const idToken = await page.evaluate(`(() => {
      const key = Object.keys(sessionStorage).find((k) => k.startsWith(${JSON.stringify(`${STORAGE_PREFIX}oidc.user:`)}));
      return key && JSON.parse(sessionStorage.getItem(key)).id_token;
    })()`);
    assert.ok(idToken, "no session stored after signing in");
    const callsBefore = stub.calls.length;

    await page.click("header button", { text: "Sign out" });
    await until(
      () => stub.calls.slice(callsBefore).some((c) => c.path === "/end-session"),
      "the end-session endpoint to be called",
      10_000,
    );

    const endSession = stub.calls.slice(callsBefore).find((c) => c.path === "/end-session");
    assert.equal(endSession.query.id_token_hint, idToken);
    assert.equal(endSession.query.post_logout_redirect_uri, OIDC_URL.href);
    // Back at the app, which the stub, holding no session, signs straight in again.
    await page.waitFor(`location.origin === ${JSON.stringify(OIDC_URL.origin)}`, {
      what: "the browser back at the app",
    });
  }),
);

test(
  "[SEC-1] a token endpoint on another origin is refused unless Auth:ExtraOrigins names it",
  flow(
    async () => {
      const callsBefore = stub.calls.length;
      await page.navigate(OIDC_SPLIT_URL.href);
      // The authorize step is a navigation, which the policy does not govern; exchanging
      // the code is a fetch to the second origin, which it refuses.
      await until(() => page.violations.some(tokenOriginRefused), "the token request to be refused", 20_000);
      await page.waitFor(`location.pathname.endsWith("/500")`, { what: "the sign-in to fail" });
      const reached = stub.calls.slice(callsBefore);
      assert.ok(reached.some((c) => c.path === "/split/authorize"), "the sign-in never started");
      assert.ok(!reached.some((c) => c.path === "/split/token"), "the token request got through");
    },
    { expected: [tokenOriginRefused] },
  ),
);

test(
  "[SEC-1] [SEC-3] with the token endpoint's origin in Auth:ExtraOrigins, signing in passes",
  flow(async () => {
    const callsBefore = stub.calls.length;

    const requests = await apiRequestsDuring(() => signIn(OIDC_SPLIT_EXTRA_URL));

    const tokenCall = stub.calls
      .slice(callsBefore)
      .find((c) => c.path === "/split/token" && c.origin === `http://localhost:${OIDC_STUB_TOKEN_PORT}`);
    assert.ok(tokenCall, "the code was not exchanged at the second origin");
    const authenticated = requests.filter((r) => !r.url.includes("/api/config/bootstrap"));
    assert.ok(authenticated.length > 0, "the app made no API call");
    for (const r of authenticated)
      assert.ok(r.status !== 401 && r.authorization, `${r.url} was not authenticated`);
  }),
);

// Every flow above already fails on a violation it did not expect. This is the summary for
// SEC-3, and it holds only when every one of them ran and passed: run on its own, or with
// any flow skipped, filtered out or failing, it fails rather than passing on nothing.
test("[SEC-3] every flow ran without a Content-Security-Policy violation it did not expect", () => {
  assert.equal(flowsPassed, flowCount, "flows that did not run, or did not pass");
});

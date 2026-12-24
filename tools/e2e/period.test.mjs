// The period's flows in a real browser: the period the calendar opens on, growing and
// shifting as the view nears an end, by a scroll, a drag or a find, reading only what it
// adds and again what failed, and staying across midnight; and the days and runs it renders
// as the view moves (UI-1, UI-22, UI-29, UI-30). Apart from flows.test.mjs so that node
// --test runs the two at once, against an instance of its own (APP_URL_PERIOD), since these
// flows add people and absences, with the profile set up before the first.
// `node --test --test-timeout=120000 tools/e2e/period.test.mjs`. See README.md.
//
// As in flows.test.mjs, each test's name carries the requirement IDs it verifies, and every
// flow runs in flow() (support.mjs), which fails it on any Content-Security-Policy violation
// it does not name as expected and on any uncaught exception.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { settle } from "../browser/driver.mjs";
import {
  accessibility,
  addFillers,
  addOwnAbsence,
  api,
  APP_URL,
  assertEveryFlowPassed,
  closeBrowser,
  colIn,
  createProfile,
  dayHeader,
  dayIndexOf,
  drawnOn,
  findDate,
  findPulse,
  flow,
  gridAt,
  gridScrollSettled,
  isoOf,
  launchBrowser,
  monthLabels,
  monthsBetween,
  NOTHING_HAPPENED_MS,
  openCalendar,
  page,
  periodAroundDay,
  periodDays,
  periodEnd,
  periodQuarters,
  periodReads,
  periodReadsDuring,
  periodStart,
  pulsedAt,
  scrollGridTo,
  showDay,
  shownPeriod,
  sideButton,
  STORAGE_PREFIX,
  until,
  untilPeriod,
  useApp,
  viewFrom,
  viewStart,
  withoutRest,
  yearsShown,
} from "./support.mjs";

useApp("APP_URL_PERIOD", "http://localhost:8085/");

before(async () => {
  await launchBrowser();
  await createProfile();
});

after(closeBrowser);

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

/** The calendar quarters a period touches, as the cache names them (lib/period.ts). */
function quartersOfPeriod({ from, to }) {
  const keys = [];
  const [y, m] = from.split("-").map(Number);
  for (const d = new Date(y, m - 1 - ((m - 1) % 3), 1, 12); isoOf(d) <= to; d.setMonth(d.getMonth() + 3))
    keys.push(`${d.getFullYear()}-Q${d.getMonth() / 3 + 1}`);
  return keys;
}

/** periodReadsDuring's account of reading the calendar quarter holding the day `iso`, and
 * nothing else. */
function quarterRead(iso) {
  const [y, m] = iso.split("-").map(Number);
  const from = new Date(y, m - 1 - ((m - 1) % 3), 1, 12);
  const range = `${isoOf(from)} ${isoOf(new Date(from.getFullYear(), from.getMonth() + 3, 0, 12))}`;
  return [`absences ${range}`, `bank-holidays/catalog ${range}`];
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
    // A month's last day, this month's or a later one, whose next day, the 1st, is a weekday,
    // which an absence can be on (ABS-13). The period around that last day starts a month
    // before the one around the 1st, so a period started again at midnight shows whatever
    // day the flow runs on.
    let day;
    for (let months = 1; ; months++) {
      const now = new Date();
      day = new Date(now.getFullYear(), now.getMonth() + months, 0, 12);
      if (day.getDay() !== 5 && day.getDay() !== 6) break;
    }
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
      const openedPeriod = await shownPeriod();

      // Shown again two seconds before midnight, still the same day; then midnight passes
      // with the page open.
      await showAgain(at(0, 23, 59, 58));
      await page.frames(2);
      assert.ok(await page.evaluate(outlined(0)), `today's outline moved from ${iso(0)} before midnight`);
      // The sort first, which does not depend on the period: a period started again around the
      // new day would move today's column away from where the outline is looked for.
      await page.waitFor(mineFirst, { what: `your row first on ${iso(1)}, the day you are off` });
      assert.equal((await shownPeriod()).from, openedPeriod.from, "the period's first day after midnight");
      assert.deepEqual(await page.evaluate(gridAt), opened, "the grid's period or place after midnight");
      await page.waitFor(outlined(1), { what: `today's outline on ${iso(1)} after midnight` });

      // A day later, the page shown again before the timer of the next midnight is due.
      await showAgain(at(2, 12));
      await page.waitFor(`!(${mineFirst})`, { what: `your row back in its place by name on ${iso(2)}` });
      assert.equal((await shownPeriod()).from, openedPeriod.from, "the period's first day once the page is shown again");
      assert.deepEqual(await page.evaluate(gridAt), opened, "the grid's period or place once the page is shown again");
      await page.waitFor(outlined(2), { what: `today's outline on ${iso(2)} once the page is shown again` });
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

// Every flow above already fails on a violation it did not expect. This is the summary for
// SEC-3, and it holds only when every one of them ran and passed: run on its own, or with
// any flow skipped, filtered out or failing, it fails rather than passing on nothing.
test("[SEC-3] every flow ran without a Content-Security-Policy violation it did not expect", () => {
  assertEveryFlowPassed();
});

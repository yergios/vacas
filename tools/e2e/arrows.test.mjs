// The arrows beside the grid in a real browser: a click, a double click, a hold and the
// keyboard paging the view, near either end of the period and on past where it ended as it
// grows (UI-26, UI-30). Apart from flows.test.mjs so that node --test runs the two at once,
// against an instance of its own (APP_URL_ARROWS), since a file that shares one could change
// the profile or the rows under these flows; the profile is set up before the first.
// `node --test --test-timeout=120000 tools/e2e/arrows.test.mjs`. See README.md.
//
// As in flows.test.mjs, each test's name carries the requirement IDs it verifies, and every
// flow runs in flow() (support.mjs), which fails it on any Content-Security-Policy violation
// it does not name as expected and on any uncaught exception.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { settle } from "../browser/driver.mjs";
import {
  assertEveryFlowPassed,
  closeBrowser,
  createProfile,
  flow,
  focusOn,
  gridScrollSettled,
  launchBrowser,
  monthsBetween,
  openCalendar,
  page,
  periodReads,
  periodReadsDuring,
  press,
  scrollGridTo,
  shownPeriod,
  sideButton,
  untilPeriod,
  useApp,
  viewFrom,
  viewStart,
  withoutRest,
} from "./support.mjs";

useApp("APP_URL_ARROWS", "http://localhost:8086/");

before(async () => {
  await launchBrowser();
  await createProfile();
});

after(closeBrowser);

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

// Every flow above already fails on a violation it did not expect. This is the summary for
// SEC-3, and it holds only when every one of them ran and passed: run on its own, or with
// any flow skipped, filtered out or failing, it fails rather than passing on nothing.
test("[SEC-3] every flow ran without a Content-Security-Policy violation it did not expect", () => {
  assertEveryFlowPassed();
});

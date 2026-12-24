import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EffectScope, effectScope } from "vue";

import { useToday } from "./useToday";

/** Node has no document: an event target that says whether the page is shown is all
 * useToday reads of it. */
function stubDocument() {
  const stub = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", stub);
  return stub;
}

/** Shows the page again, or hides it. */
function setVisible(stub: ReturnType<typeof stubDocument>, visible: boolean) {
  stub.visibilityState = visible ? "visible" : "hidden";
  stub.dispatchEvent(new Event("visibilitychange"));
}

describe("useToday", () => {
  let page: ReturnType<typeof stubDocument>;
  // Stopped after each test too, so one that fails part way leaves no reader behind for the
  // next: the readers are counted across the module.
  let scopes: EffectScope[] = [];

  /** A reader of today in a scope of its own, as a component is. */
  function read() {
    const scope = effectScope();
    scopes.push(scope);
    return { today: scope.run(useToday)!, stop: () => scope.stop() };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    page = stubDocument();
  });

  afterEach(() => {
    for (const scope of scopes) scope.stop();
    scopes = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("[UI-29] moves to the next day at local midnight, and at each midnight after", () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
    const { today } = read();
    expect(today.value).toBe("2026-12-31");

    vi.advanceTimersByTime(999);
    expect(today.value).toBe("2026-12-31");
    vi.advanceTimersByTime(1);
    expect(today.value).toBe("2027-01-01");

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(today.value).toBe("2027-01-02");
  });

  it("[UI-29] reads the day again when the page is shown, since a hidden page's timers lag", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 10));
    const { today } = read();

    setVisible(page, false);
    // The clock moves on two days with no timer run, as in a sleeping laptop.
    vi.setSystemTime(new Date(2026, 11, 26, 9));
    expect(today.value).toBe("2026-12-24");
    setVisible(page, true);
    expect(today.value).toBe("2026-12-26");

    // The next midnight is the one after the day read, not the one the late timer was for.
    vi.advanceTimersByTime(15 * 60 * 60 * 1000 - 1);
    expect(today.value).toBe("2026-12-26");
    vi.advanceTimersByTime(1);
    expect(today.value).toBe("2026-12-27");
  });

  it("[UI-29] reads the day within a minute of a laptop waking with the page shown", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 10));
    const { today } = read();

    // Asleep from 10:00 to 09:00 two days later, the page never hidden: no timer ran, and the
    // midnight one still waits out the 14 hours it had left.
    vi.setSystemTime(new Date(2026, 11, 26, 9));
    expect(today.value).toBe("2026-12-24");
    vi.advanceTimersByTime(60 * 1000);
    expect(today.value).toBe("2026-12-26");
  });

  it("[UI-29] a timer that runs before midnight by the clock waits for it rather than skipping a day", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 23, 0));
    const { today } = read();
    // The clock set back an hour: the timer is due at what is now 23:00.
    vi.setSystemTime(new Date(2026, 11, 24, 22, 0));
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(today.value).toBe("2026-12-24");
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(today.value).toBe("2026-12-25");
  });

  it("[UI-29] shares one timer among its readers, and stops it and listening with the last", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 10));
    const { today: a, stop: stopFirst } = read();
    const { today: b, stop: stopSecond } = read();
    expect(vi.getTimerCount()).toBe(1);

    stopFirst();
    expect(vi.getTimerCount()).toBe(1);
    vi.setSystemTime(new Date(2026, 11, 25, 9));
    setVisible(page, true);
    expect(b.value).toBe("2026-12-25");
    expect(a.value).toBe("2026-12-25");

    stopSecond();
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 27, 9));
    setVisible(page, true);
    expect(b.value).toBe("2026-12-25");
  });
});

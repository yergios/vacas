import { type Ref, onScopeDispose, readonly, ref } from "vue";

import { toIso } from "@/lib/dates";

// One today for every reader, so the grid's outline and the sort move to the next day in the
// same tick, on one timer.
const current = ref(toIso(new Date()));
let readers = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

// A sleeping laptop's timers stop counting, so after a wake one due at midnight still waits
// out what it had left, hours past the day it was for, with nothing hidden or shown to say so.
// No wait is longer than this, so the day is read within it of a wake; reading the clock a
// minute is nothing, and a day that has not changed triggers no reader.
const MAX_WAIT_MS = 60 * 1000;

// Re-armed from the clock each time rather than every 24 hours: a day is 23 or 25 hours long
// across a DST change, and a timer may run a little before the clock says midnight, when this
// reads the same day and waits for the rest of it.
function update() {
  const now = new Date();
  current.value = toIso(now);
  clearTimeout(timer);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(update, Math.min(midnight.getTime() - now.getTime(), MAX_WAIT_MS));
}

// A hidden tab's timers are throttled, so even the minute's timer can run late there: the day
// is read again whenever the page is shown.
function onVisibilityChange() {
  if (document.visibilityState === "visible") update();
}

/**
 * Today's date, "yyyy-MM-dd" in the browser's local time zone, moving to the next day at local
 * midnight while the page is open (UI-29). For what a computed or a render keeps; a press, or a
 * dialog as it opens, reads `today()` from lib/dates.ts at that moment instead.
 */
export function useToday(): Readonly<Ref<string>> {
  if (readers++ === 0) {
    update();
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  onScopeDispose(() => {
    if (--readers > 0) return;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });
  return readonly(current);
}

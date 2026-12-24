import { type Ref, onScopeDispose, readonly, ref } from "vue";

import { toIso } from "@/lib/dates";

// One today for every reader, so the grid's outline and the sort move to the next day in the
// same tick, on one timer.
const current = ref(toIso(new Date()));
let readers = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

// Re-armed from the clock each time rather than every 24 hours: a day is 23 or 25 hours long
// across a DST change, and a timer may run a little before the clock says midnight, when this
// reads the same day and waits for the rest of it.
function update() {
  const now = new Date();
  current.value = toIso(now);
  clearTimeout(timer);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(update, midnight.getTime() - now.getTime());
}

// A hidden tab's timers are throttled, and a sleeping laptop's stop, so the midnight timer can
// run hours late or not at all: the day is read again whenever the page is shown.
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

<template>
  <!-- The search box's look (SearchField): the hover easing the field to surface and its icon
       to ink, a little larger, the icon and the hints laid over the input's own padding so the
       input stays one element. A fixed width, set by the caller, holds the placeholder and
       the shortcut in Source Sans 3 and in DejaVu Sans, so the web font's arrival moves
       nothing in the row (docs/decisions/0035). -->
  <div class="group relative">
    <!-- type="text", not "search": no clear button of the browser's own over the preview.
         The tooltip is on the input itself, so that it is what the tooltip describes; the
         tooltip adds itself to the field's own description, why Enter refused its text. -->
    <input
      :id="id"
      ref="input"
      v-model="text"
      type="text"
      aria-label="Find date"
      :aria-invalid="refusal ? 'true' : undefined"
      :aria-describedby="`${id}-refusal`"
      placeholder="yyyy/mm/dd or month"
      enterkeyhint="go"
      autocomplete="off"
      spellcheck="false"
      :data-tooltip="TOOLTIP"
      data-perf="find-date"
      class="field w-full pl-9 transition-[background-color] duration-150 group-hover:bg-surface"
      :style="{ paddingRight: `${hintWidth + HINT_GAP_PX}px` }"
      @input="refusal = ''"
      @focus="inputRef?.select()"
      @mousedown="pressStarted"
      @mouseup="selectOnClick"
      @keydown.enter="find"
      @keydown.escape="clearOnEscape"
    />
    <svg
      class="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none transition-[color,scale] duration-150 group-hover:text-ink group-hover:scale-110 motion-reduce:group-hover:scale-100"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
    <!-- Its shortcut while empty, as the search box shows its own; then what Enter would find,
         or why it would not, muted. Measured, so the typed text stops short of it. -->
    <kbd
      v-if="!text"
      ref="hint"
      class="absolute right-2 top-1/2 -translate-y-1/2 rounded-control border border-border px-1.5 py-0.5 font-sans text-xs text-secondary pointer-events-none"
    >
      {{ SHORTCUT }}
    </kbd>
    <span
      v-else
      ref="hint"
      class="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 whitespace-nowrap text-sm text-secondary pointer-events-none"
    >
      {{ preview }}
      <kbd
        v-if="found"
        class="rounded-control border border-border px-1.5 py-0.5 font-sans text-xs leading-none"
        >↵</kbd
      >
    </span>
    <!-- Why Enter refused the text, until it is edited: the field's description, and said
         as Enter is refused, since the field marked invalid alone does not say why. Keyed by
         each refusal, so that a second Enter on the same text is said again. The preview is
         not said while typing, which would speak on every key (docs/decisions/0044). -->
    <span :id="`${id}-refusal`" class="sr-only" aria-live="polite">
      <span v-if="refusal" :key="refusals">{{ refusal }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";

import { type FoundDate, REFUSAL_TEXT, describeDate, readDate } from "@/lib/findDate";
import { isPageShortcut, shortcutLabel } from "@/lib/shortcut";

/**
 * "Find date" (docs/decisions/0042, docs/decisions/0044): a day, a month or a year typed year
 * first, or a month by its English name, found on Enter. The calendar's row under the grid,
 * beside "Find me" and "Find today", which is the way to today, as Enter with nothing typed
 * is (UI-25); Ctrl+G reaches it from anywhere on the page.
 */
const props = defineProps<{
  id: string;
  /** The year a month typed without one is in: the year in view (UI-28). */
  yearInView: number;
}>();
const emit = defineEmits<{
  /** Enter on a text that reads as a date. */
  find: [found: FoundDate];
  /** Enter with nothing typed, or white space alone: the page does what its "Find today"
   * button does. */
  today: [];
  /** Ctrl+G was taken, just before the field takes the focus: the page closes whatever
   * floating panel it has open, which would otherwise be stranded with its focus gone. */
  shortcut: [];
}>();

const SHORTCUT = shortcutLabel("g");
// What the field takes, said once, where the placeholder has no room for it.
const TOOLTIP = [
  `Find date (${SHORTCUT})`,
  "A day: yyyy/mm/dd",
  "A month: yyyy/mm, or its name, with or without a year",
  "A year: yyyy",
].join("\n");
// Between the typed text and the hint at the field's right.
const HINT_GAP_PX = 12;

const text = ref("");
// Why an Enter refused the text, cleared by any edit, and how many times one has: each is
// said again.
const refusal = ref("");
const refusals = ref(0);

const inputRef = useTemplateRef<HTMLInputElement>("input");
const hintRef = useTemplateRef<HTMLElement>("hint");

// Read on every keystroke, which is cheap: a regular expression and a lookup.
const read = computed(() => readDate(text.value, props.yearInView));
const found = computed(() => (read.value && read.value.kind !== "refused" ? read.value : null));
const preview = computed(() => {
  const value = read.value;
  if (value === null) return "";
  if (value.kind === "refused") return REFUSAL_TEXT[value.reason];
  return `→ ${describeDate(value)}`;
});

// Enter and Escape while an input method composes are the composition's, confirming or
// cancelling it, as in AppModal: the text is not the one being typed yet.
function find(event: KeyboardEvent) {
  if (event.isComposing) return;
  const value = read.value;
  // Nothing to find and nothing wrong: the way to today from the keyboard, as the field is
  // where Ctrl+G lands.
  if (value === null) {
    emit("today");
    return;
  }
  if (value.kind === "refused") {
    refusals.value++;
    refusal.value = REFUSAL_TEXT[value.reason];
    return;
  }
  emit("find", value);
}

/** Empties the field, its refusal with it. The page calls it on "Find today" (UI-21), after
 * which a text kept from an earlier find no longer says what is shown. */
function clear() {
  text.value = "";
  refusal.value = "";
}

function clearOnEscape(event: KeyboardEvent) {
  if (event.isComposing) return;
  clear();
}

// The text kept after a find is selected when the field is focused again, so typing replaces
// it. A press of the mouse places the caret after the focus has selected, so the click that
// focused the field selects again as it ends; a click in a field already focused places the
// caret, as anywhere else.
let selectOnMouseUp = false;
function pressStarted() {
  selectOnMouseUp = document.activeElement !== inputRef.value;
}
function selectOnClick(event: MouseEvent) {
  if (!selectOnMouseUp) return;
  selectOnMouseUp = false;
  event.preventDefault();
  inputRef.value?.select();
}

// The hint's width, the shortcut's or the preview's, as the input's right padding: the
// preview's length changes with what is typed, and the text must not run under it. Observed
// rather than read after each keystroke, so no layout is forced.
const hintWidth = ref(0);
const hintObserver = new ResizeObserver(([entry]) => {
  if (entry) hintWidth.value = entry.borderBoxSize[0]?.inlineSize ?? 0;
});
watch(hintRef, (hint, previous) => {
  if (previous) hintObserver.unobserve(previous);
  if (hint) hintObserver.observe(hint);
});

// Bound on the window, as Ctrl+K is, to reach the field without clicking it first.
// preventDefault because the browser's own Ctrl+G, find next, would otherwise run; inside the
// browser's find bar the page sees no keys, so it still does there (docs/decisions/0042).
function onShortcut(event: KeyboardEvent) {
  if (!isPageShortcut(event, "g")) return;
  event.preventDefault();
  emit("shortcut");
  inputRef.value?.focus();
  inputRef.value?.select();
}

defineExpose({ clear });

onMounted(() => window.addEventListener("keydown", onShortcut));
onUnmounted(() => {
  window.removeEventListener("keydown", onShortcut);
  hintObserver.disconnect();
});
</script>

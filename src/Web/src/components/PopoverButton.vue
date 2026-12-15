<template>
  <div ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      class="btn w-full justify-between"
      :class="open ? 'bg-surface' : undefined"
      :aria-expanded="open"
      @click="togglePanel"
    >
      <!-- The control behind this button is out of sight while the panel is closed, so the
           label is where a setting away from its default has to show. The caller writes
           it: this button says what it is and what it is set to, in words.

           The button is as wide as the caller makes this component, never as its label:
           a label sized by its text would change width when the web font replaces the
           fallback, and move whatever comes after it (UI-13, docs/decisions/0025). A label
           longer than the caller's width, in either face, is cut with an ellipsis rather
           than spilling out, and the caller then gives it in full as the tooltip
           (docs/decisions/0029). -->
      <!-- The caller's icon, if any, is drawn before the label and never shrinks, so a long
           label is what gets cut. It is decoration: the label alone names the button. -->
      <span class="flex items-center gap-2 min-w-0">
        <span v-if="$slots.icon" class="flex shrink-0 text-secondary" aria-hidden="true">
          <slot name="icon" />
        </span>
        <span class="truncate">{{ label }}</span>
      </span>
      <svg
        class="w-4 h-4 text-secondary shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </button>

    <!-- Teleported for the same reason as RegionFilterSelect's own panel: an absolutely
         positioned one would be clipped by any ancestor that scrolls its own content. -->
    <Teleport to="body">
      <div
        v-if="open"
        ref="panel"
        :style="panelStyle"
        class="fixed z-[60] overflow-y-auto bg-background border border-border-strong rounded-panel shadow-overlay py-1"
      >
        <slot />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onUnmounted, ref } from "vue";

import { useFloatingPanel } from "@/composables/useFloatingPanel";

/**
 * A plain button, labelled in words, that drops a floating panel of whatever you put in
 * its default slot. The open/close plumbing is the same as RegionFilterSelect's, which is
 * why it lives in one place now that the calendar's toolbar needs two of these.
 */
const props = withDefaults(defineProps<{ label: string; minWidth?: number }>(), {
  minWidth: 240,
});

const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const open = ref(false);

// The panel is as wide as the button unless that is too narrow for what it holds.
const {
  style: panelStyle,
  track: trackPanel,
  untrack: untrackPanel,
} = useFloatingPanel(root, {
  flipThreshold: 240,
  maxHeight: 360,
  minWidth: props.minWidth,
});

const FOCUSABLE =
  'button, [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';

async function togglePanel() {
  if (open.value) {
    close();
    return;
  }
  open.value = true;
  trackPanel();
  document.addEventListener("mousedown", onPointerDown);
  document.addEventListener("keydown", onKeydown);

  // The panel is teleported to the end of <body>, so tabbing out of the trigger goes to
  // the next thing in the header, not into what was just opened. Moving focus in is what
  // the native <select> this replaced did for free.
  await nextTick();
  panel.value?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
}

function close() {
  if (!open.value) return;
  // Only take focus back when it's still inside the panel. Closing because the user
  // clicked somewhere else on the page shouldn't drag focus onto this button.
  const focusWasInside = panel.value?.contains(document.activeElement) === true;

  open.value = false;
  untrackPanel();
  document.removeEventListener("mousedown", onPointerDown);
  document.removeEventListener("keydown", onKeydown);

  if (focusWasInside) trigger.value?.focus();
}

defineExpose({ close });

onUnmounted(close);

function onPointerDown(event: MouseEvent) {
  const target = event.target as Node;
  if (root.value?.contains(target) || panel.value?.contains(target)) return;
  close();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") close();
}
</script>

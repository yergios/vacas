<template>
  <!-- On hover the field eases to surface and its magnifier to ink, a little larger. Only
       the background and the icon's color and scale are transitioned: .field transitions
       nothing so that focus, drawn with border-color and box-shadow, stays instant, and a
       transition on either would animate it too. The icon does not grow under reduced
       motion; its color still changes, which is not motion.

       The caller sets the width on this wrapper, and the input fills it. A caller may make it
       as narrow as a control is tall (docs/decisions/0035): this wrapper is a container, and
       below 6rem the magnifier is centered and the shortcut hint goes. The input's padding
       then fills it all but its border, which leaves its text no room: no placeholder is
       drawn, and its own padding no longer holds it wider than the box. The calendar never
       shrinks a box holding a query, so no typed text is lost to it. -->
  <div
    class="group relative @container"
    :data-tooltip="tooltip ? `${label} (${SHORTCUT})` : undefined"
  >
    <!-- The icon and the shortcut hint are absolutely positioned over the input's own
         padding, so neither costs any layout and the input stays one element. -->
    <input
      :id="id"
      ref="input"
      v-model="query"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
      class="field w-full pl-9 pr-12 @max-[6rem]:pr-0 @max-[6rem]:pl-[calc(var(--control-h)-2px)] transition-[background-color] duration-150 group-hover:bg-surface"
      @keydown.escape="query = ''"
    />
    <svg
      class="absolute left-2.5 top-1/2 -translate-y-1/2 @max-[6rem]:left-1/2 @max-[6rem]:-translate-x-1/2 w-4 h-4 text-secondary pointer-events-none transition-[color,scale] duration-150 group-hover:text-ink group-hover:scale-110 motion-reduce:group-hover:scale-100"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
    <!-- The shortcut sits here rather than inside the placeholder, which had to spell it out
         in parentheses and lost it the moment you typed a character. Hidden once there's
         text, where the browser puts type=search's own clear button. -->
    <kbd
      v-if="!query"
      class="absolute right-2 top-1/2 -translate-y-1/2 @max-[6rem]:hidden rounded-control border border-border px-1.5 py-0.5 font-sans text-xs text-secondary pointer-events-none"
    >
      {{ SHORTCUT }}
    </kbd>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from "vue";

/**
 * The search box of every page that has one (docs/decisions/0034): the magnifier, the hover,
 * Escape to clear, and Ctrl+K (UI-16) from anywhere on the page.
 */
defineProps<{
  id: string;
  label: string;
  placeholder: string;
  /** Says the box's name and shortcut in a tooltip, for a page that may shrink the box to
   * its icon, where neither shows. */
  tooltip?: boolean;
}>();
const emit = defineEmits<{
  /** Ctrl+K was taken, just before the box takes the focus: the page closes whatever
   * floating panel it has open, which would otherwise be stranded with its focus gone. */
  shortcut: [];
}>();
const query = defineModel<string>({ required: true });

const inputRef = useTemplateRef<HTMLInputElement>("input");

// Named for the key the reader's own machine wants: the handler takes either modifier, but
// telling a Mac user to press Ctrl would just be wrong, and Ctrl+K is a different habit on
// a Mac entirely.
const SHORTCUT = navigator.userAgent.includes("Mac") ? "⌘K" : "Ctrl K";

// Bound on the window rather than the input, since the point is to reach the box without
// clicking it first, and preventDefault because the browser's own Ctrl+K would otherwise
// take the focus to the address bar.
function onShortcut(event: KeyboardEvent) {
  // Lower-cased because Caps Lock (or Shift) makes this "K", and bailing on that would
  // leave the browser's own Ctrl+K to take the focus to the address bar instead.
  if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  // A dialog owns the keyboard while it's up. Yanking the focus out of a half-filled form,
  // to a search box the user can't even see behind it, is worse than the shortcut simply
  // not firing. Asked of the page rather than of a prop, so a dialog a page adds later
  // cannot be forgotten here: every dialog is an AppModal, which marks itself this way.
  if (document.querySelector('[aria-modal="true"]')) return;
  event.preventDefault();
  emit("shortcut");
  inputRef.value?.focus();
  inputRef.value?.select();
}

onMounted(() => window.addEventListener("keydown", onShortcut));
onUnmounted(() => window.removeEventListener("keydown", onShortcut));
</script>

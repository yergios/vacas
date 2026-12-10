<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
      @click.self="$emit('close')"
    >
      <!-- A window. This component alone decides a dialog's outer size and position, and
           keeps the title band, the scrolling body and the button band apart, so making
           every dialog full screen on a phone is a change here and nowhere else
           (docs/decisions/0027). -->
      <div
        ref="dialog"
        class="bg-background border border-border rounded-panel shadow-overlay flex flex-col w-full max-h-[80dvh] overflow-hidden"
        :class="size === 'md' ? 'max-w-md' : 'max-w-xl'"
        :role="role"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="describedBy"
      >
        <!-- The empty first column is as wide as the x, so the title is centered on the
             window and not on what is left of the band. -->
        <div
          class="grid grid-cols-[var(--control-h)_minmax(0,1fr)_var(--control-h)] items-center gap-2 px-1.5 py-1 bg-chrome border-b border-border shrink-0"
        >
          <h5 :id="titleId" class="col-start-2 text-center text-sm font-bold text-ink truncate">
            {{ title }}
          </h5>
          <button
            type="button"
            class="w-(--control-h) h-(--control-h) flex items-center justify-center rounded-control text-secondary hover:text-ink hover:bg-surface transition-colors"
            aria-label="Close"
            @click="$emit('close')"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="overflow-y-auto flex-1 px-6 py-5">
          <slot />
        </div>
        <div v-if="$slots.footer" class="px-6 pb-5 shrink-0">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from "vue";

withDefaults(
  defineProps<{
    title: string;
    size?: "md" | "lg";
    role?: "dialog" | "alertdialog";
    /** The id of what a screen reader reads after the title, such as a confirmation's
     * question. */
    describedBy?: string;
  }>(),
  { size: "lg", role: "dialog", describedBy: undefined },
);
const emit = defineEmits<{ close: [] }>();

// A dialog is named by its title, which is what anyone looking at it reads first. One id
// per dialog, since a confirmation can open over another.
const titleId = useId();

const dialogRef = useTemplateRef<HTMLElement>("dialog");

// Escape closes, for every modal in the app at once - until now the only ways out were the
// X and the backdrop. Same keydown pattern as PopoverButton's. Not when a field inside has
// already taken the key, as the region picker does to close its open list.
function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && !event.defaultPrevented) emit("close");
  else if (event.key === "Enter") pressDefaultButton(event);
}

// Return in one of the dialog's fields presses its default button, as on a Mac
// (docs/decisions/0028), here once rather than in every dialog. Not in a textarea, where
// Return is a new line; not while an input method is composing, where it confirms the
// composition; not when the field has already taken the key, as the region picker does to
// pick an option; and not on a button, which answers Return itself. A disabled default
// button means the form is not ready, so Return then does nothing. A confirmation's
// destructive action is never a default button, so Return there presses only what has
// the focus, which starts as Cancel.
function pressDefaultButton(event: KeyboardEvent) {
  const field = event.target;
  if (event.defaultPrevented || event.isComposing) return;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
  if (!dialogRef.value?.contains(field)) return;
  const button = dialogRef.value.querySelector<HTMLButtonElement>("button.btn-default");
  if (!button || button.disabled) return;
  event.preventDefault();
  button.click();
}

onMounted(() => document.addEventListener("keydown", handleKeydown));
onBeforeUnmount(() => document.removeEventListener("keydown", handleKeydown));
</script>

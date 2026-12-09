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
        class="bg-background border border-border rounded-panel shadow-overlay flex flex-col w-full max-h-[80dvh] overflow-hidden"
        :class="size === 'md' ? 'max-w-md' : 'max-w-xl'"
        :role="role"
        aria-modal="true"
      >
        <!-- The empty first column is as wide as the x, so the title is centered on the
             window and not on what is left of the band. -->
        <div
          class="grid grid-cols-[var(--control-h)_minmax(0,1fr)_var(--control-h)] items-center gap-2 px-1.5 py-1 bg-chrome border-b border-border shrink-0"
        >
          <h5 class="col-start-2 text-center text-sm font-bold text-ink truncate">{{ title }}</h5>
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
import { onBeforeUnmount, onMounted } from "vue";

withDefaults(
  defineProps<{ title: string; size?: "md" | "lg"; role?: "dialog" | "alertdialog" }>(),
  { size: "lg", role: "dialog" },
);
const emit = defineEmits<{ close: [] }>();

// Escape closes, for every modal in the app at once - until now the only ways out were the
// X and the backdrop. Same keydown pattern as PopoverButton's.
function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close");
}

onMounted(() => document.addEventListener("keydown", handleKeydown));
onBeforeUnmount(() => document.removeEventListener("keydown", handleKeydown));
</script>

<template>
  <!-- Named by the heading of the section it is placed in, which its caller passes as
       aria-labelledby: a name of its own would say the same thing twice. -->
  <div role="group" class="flex h-(--control-h) w-fit border border-border-strong rounded-control">
    <button
      v-for="option in THEME_OPTIONS"
      :key="option.value"
      type="button"
      class="w-20 text-sm font-semibold px-2.5 text-center transition-colors not-first:border-l not-first:border-border-strong first:rounded-l-control last:rounded-r-control"
      :class="
        theme === option.value
          ? 'bg-ink text-background'
          : 'bg-background text-ink hover:bg-surface'
      "
      :aria-pressed="theme === option.value"
      @click="chooseTheme(option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

import { type ThemeChoice, setTheme, storedTheme } from "@/lib/theme";

// One width for the three, as wide as "System" needs in DejaVu Sans bold with its padding,
// the widest fallback the checks meet (docs/decisions/0029).
const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

// Read once: this picker is the only thing that changes the choice, and sign-out, which
// removes it, ends by leaving the page.
const theme = ref(storedTheme());

function chooseTheme(choice: ThemeChoice) {
  setTheme(choice);
  theme.value = choice;
}
</script>

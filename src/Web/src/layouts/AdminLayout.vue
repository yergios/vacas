<template>
  <div class="h-full min-h-0 flex gap-8 px-6">
    <!-- A source list, as on a Mac: the current section is inverted, never a pill. Forced
         colors replace the inversion with the system's own, which would leave the current
         section looking like the others, so there it takes the system's colors for a
         selection instead. -->
    <nav
      class="w-44 shrink-0 flex flex-col gap-px p-1.5 bg-sidebar border border-border rounded-panel"
    >
      <RouterLink
        v-for="item in navItems"
        :key="item.path"
        :to="`/admin/${item.path}`"
        class="text-sm px-2.5 py-1 rounded-control transition-colors flex items-center justify-between gap-2"
        :class="
          isActive(item.path)
            ? 'bg-ink text-background forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]'
            : 'text-ink hover:bg-ink/8'
        "
      >
        {{ item.label }}
      </RouterLink>
    </nav>

    <!-- Its own scroll region, not the page as a whole: the app shell is a fixed
         viewport height (see AppLayout), so a section taller than the screen needs
         somewhere to scroll rather than just getting clipped. -->
    <div class="admin-scroll flex-1 min-w-0 min-h-0 overflow-y-auto">
      <RouterView />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import { useAuthStore } from "@/auth";
import { ADMIN_SECTIONS } from "@/router/adminSections";

const authStore = useAuthStore();
const route = useRoute();

// Same permission check the router itself enforces per section (see adminSections.ts
// and the router guard), so the sidebar never offers a link that would just bounce back
// to /403.
const navItems = computed(() =>
  ADMIN_SECTIONS.filter((section) => section.permissions.some((p) => authStore.can(p))),
);

function isActive(path: string): boolean {
  return route.path === `/admin/${path}`;
}
</script>

<style scoped>
/* The region reaches past the page's padding, out to the window's right edge and up and down
   to the header and the footer, so its scroll bar is where the window's own would be and
   never sits on the section's content (docs/decisions/0035). Its padding takes the same
   room back, so the content stays where the page put it. The lengths are AppLayout's: its
   1920 px limit and its 2rem above and below, and this layout's own 1.5rem at the side. As
   a stretched flex item, the region grows by its negative block margins. */
.admin-scroll {
  --to-window-edge: calc(1.5rem + max(0px, (100vw - 1920px) / 2));
  margin-block: -2rem;
  margin-right: calc(-1 * var(--to-window-edge));
  padding-block: 2rem;
  padding-right: var(--to-window-edge);
}
</style>

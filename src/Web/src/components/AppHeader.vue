<template>
  <header class="bg-chrome border-b border-border px-6 py-3">
    <div class="max-w-[1920px] mx-auto flex items-center justify-between gap-6">
      <RouterLink to="/" class="font-bold text-2xl text-ink shrink-0">
        {{ orgName }}
      </RouterLink>

      <div class="flex items-center gap-3">
        <!-- Text links. The current page is told by weight and a rule under it, never by a
             fill: every link carries the 2 px border, transparent on the others, so none
             of them moves when the page changes. -->
        <nav v-if="personStore.person" class="flex items-center gap-5">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="text-sm py-1 border-b-2 transition-colors"
            :class="
              isActive(item.to)
                ? 'border-ink text-ink font-bold'
                : 'border-transparent text-secondary hover:text-ink'
            "
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <button
          v-else
          type="button"
          class="bg-background border border-border-strong text-ink rounded-control px-3 py-1.5 text-sm font-semibold hover:bg-surface transition-colors shrink-0"
          @click="personStore.ensurePerson()"
        >
          Set up profile
        </button>

        <!-- Outside the profile check, like signing out: light or dark is a choice about
             this screen, not about a profile. -->
        <div
          role="group"
          aria-label="Theme"
          class="flex shrink-0 border border-border-strong rounded-control"
        >
          <button
            v-for="option in THEME_OPTIONS"
            :key="option.value"
            type="button"
            class="text-sm font-semibold px-2.5 py-1 transition-colors not-first:border-l not-first:border-border-strong first:rounded-l-control last:rounded-r-control"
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

        <!-- Outside the profile check: someone who never set one up can still sign out. -->
        <button
          type="button"
          class="text-sm font-normal py-1 border-b-2 border-transparent text-secondary hover:text-ink transition-colors shrink-0"
          @click="onSignOut"
        >
          Sign out
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";

import { signOut, useAuthStore } from "@/auth";
import { bootstrapConfig } from "@/lib/bootstrapConfig";
import { PRODUCT_NAME } from "@/lib/productInfo";
import { type ThemeChoice, setTheme, storedTheme } from "@/lib/theme";
import { usePersonStore } from "@/stores/person";

const personStore = usePersonStore();
const authStore = useAuthStore();
const route = useRoute();
// The header is the deployment's own: a team that has set Team:OrgName sees itself
// here. The product's attribution lives in the footer instead, where it isn't something
// a deployment can configure away.
const orgName = bootstrapConfig().orgName || PRODUCT_NAME;

const navItems = computed(() => {
  const items = [
    { to: "/", label: "Home" },
    { to: "/profile", label: "Profile" },
  ];
  if (authStore.canAnything) items.push({ to: "/admin", label: "Admin" });
  return items;
});

// Prefix match, not just equality: /admin now redirects straight into one of its
// sections (see router/index.ts), so the nav item has to stay lit for /admin/people and
// the rest, not just for the bare /admin path nobody actually lands on.
function isActive(to: string): boolean {
  return route.path === to || route.path.startsWith(`${to}/`);
}

const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

// Read once: this header is the only thing that changes the choice, and sign-out, which
// removes it, ends by leaving the page.
const theme = ref(storedTheme());

function chooseTheme(choice: ThemeChoice) {
  setTheme(choice);
  theme.value = choice;
}

function onSignOut() {
  signOut().catch((error: unknown) => {
    console.error("ERROR => Failed to sign out:", error);
  });
}

onMounted(() => {
  personStore.checkOnce().catch((error: unknown) => {
    console.error("ERROR => Failed to check for an existing profile:", error);
  });
});
</script>

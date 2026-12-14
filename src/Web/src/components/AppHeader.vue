<template>
  <header class="bg-chrome border-b border-border py-3">
    <!-- The side padding inside the 1920 px limit, as the toolbar's, the calendar's and the
         pages' are, so that on a wider window their edges still agree (docs/decisions/0030). -->
    <div class="max-w-[1920px] mx-auto px-6 flex items-center justify-between gap-6">
      <!-- The icon is sized here, not by the drawing, so the name beside it is where it will
           stay before the file arrives, and whichever face the name is in (UI-13). Empty
           alt: the name that follows says it all. -->
      <RouterLink to="/" class="flex items-center gap-2 font-bold text-2xl text-ink shrink-0">
        <img :src="iconUrl" alt="" class="w-7 h-7 shrink-0" />
        {{ orgName }}
      </RouterLink>

      <!-- Everything right of the deployment's name stays in this one container: on a phone it
           is what folds into a single menu button (docs/decisions/0027). -->
      <div class="flex items-center gap-3">
        <!-- Every control on this side has a fixed width, wide enough for its label in
             Source Sans 3 and in DejaVu Sans, the widest fallback the checks meet, bold
             included: as wide as its text, each would change width when the web font
             replaces the fallback and move everything to its left (UI-13,
             docs/decisions/0025).

             Text links. The current page is told by weight and a rule under it, never by a
             fill: every link carries the 2 px border, transparent on the others, so none
             of them moves when the page changes. The rule is on the text, not the link,
             so it stays as long as the word.

             Outside the profile check, like signing out: the profile page is where light
             and dark are chosen, which someone who never set one up needs as well
             (docs/decisions/0030). -->
        <nav class="flex items-center">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="w-15 flex justify-center text-sm transition-colors"
            :class="isActive(item.to) ? 'text-ink font-bold' : 'text-secondary hover:text-ink'"
          >
            <span
              class="py-1 border-b-2"
              :class="isActive(item.to) ? 'border-ink' : 'border-transparent'"
            >
              {{ item.label }}
            </span>
          </RouterLink>
        </nav>

        <button
          v-if="!personStore.person"
          type="button"
          class="btn w-36 shrink-0"
          @click="personStore.ensurePerson()"
        >
          Set up profile
        </button>

        <!-- Outside the profile check: someone who never set one up can still sign out. -->
        <button
          type="button"
          class="w-17 text-right text-sm font-normal py-1 border-b-2 border-transparent text-secondary hover:text-ink transition-colors shrink-0"
          @click="onSignOut"
        >
          Sign out
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useRoute } from "vue-router";

import { signOut, useAuthStore } from "@/auth";
import { appUrl } from "@/lib/appUrl";
import { bootstrapConfig } from "@/lib/bootstrapConfig";
import { PRODUCT_NAME } from "@/lib/productInfo";
import { usePersonStore } from "@/stores/person";

const personStore = usePersonStore();
const authStore = useAuthStore();
const route = useRoute();
// The header names the deployment: a team that has set Team:OrgName sees itself here. The
// product's icon beside it says which app this is (docs/decisions/0031), and the product's
// attribution stays in the footer, where it isn't something a deployment can configure away.
const orgName = bootstrapConfig().orgName || PRODUCT_NAME;
// The full-color drawing the favicon is. appUrl(), not a bare "/favicon.svg": a deployment
// behind ReverseProxy:PathBase serves its static files under that sub-path too.
const iconUrl = appUrl("/favicon.svg");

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

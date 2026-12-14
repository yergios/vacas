<template>
  <footer class="sticky bottom-0 border-t border-border py-4 bg-background">
    <!-- The side padding inside the 1920 px limit, as the header's is (docs/decisions/0030). -->
    <div class="max-w-[1920px] mx-auto px-6 flex items-center justify-between flex-wrap gap-y-2">
      <!-- The product's own attribution, not the deployment's. Nothing in configuration
           reaches these values: the name, the mark and the copyright holder are constants
           (lib/productInfo.ts), and a deployment that wants to show its own name does that
           in the header via Team:OrgName. See TRADEMARK.md. -->
      <span class="flex items-center gap-1.5 text-xs text-secondary">
        <BrandMark class="w-3.5 h-3.5" />
        {{ PRODUCT_NAME }} · © {{ year }} {{ PRODUCT_COPYRIGHT_HOLDER }}
      </span>
      <!-- What a member of a hosted app needs, and no more: help, this deployment's notices,
           its operator, and the version to quote when reporting a problem. The install guide
           and the source are for whoever deploys it; the repository is a click from Help.
           The license needs no link from a hosted app; it is still served at /LICENSE.txt
           (docs/decisions/0031). -->
      <div class="flex items-center gap-4 flex-wrap">
        <a :class="linkClass" :href="helpUrl" target="_blank" rel="noopener">Help</a>
        <RouterLink v-for="link in legalLinks" :key="link.label" :class="linkClass" :to="link.to">
          {{ link.label }}
        </RouterLink>
        <a v-if="supportUrl" :class="linkClass" :href="supportUrl" target="_blank" rel="noopener">
          Contact
        </a>
        <a :class="linkClass" :href="changelogUrl" target="_blank" rel="noopener">
          v{{ version }}
        </a>
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
import BrandMark from "@/components/BrandMark.vue";
import { bootstrapConfig } from "@/lib/bootstrapConfig";
import { PRODUCT_COPYRIGHT_HOLDER, PRODUCT_NAME, REPOSITORY_URL } from "@/lib/productInfo";

// Shared by every footer link, RouterLink or plain <a>, so a link added later can't
// drift from the rest by a missed class.
const linkClass = "text-xs text-secondary hover:underline";

// The documentation lives in the repository (ADR 0019); only the notices this deployment
// fills in with its own operator are served by the app.
const helpUrl = `${REPOSITORY_URL}/blob/master/docs/user-guide.md`;
const changelogUrl = `${REPOSITORY_URL}/blob/master/CHANGELOG.md`;
const legalLinks = [
  { label: "Privacy", to: "/privacy" },
  { label: "Terms", to: "/terms" },
];

const { supportUrl } = bootstrapConfig();
const version = __APP_VERSION__;
const year = new Date().getFullYear();
</script>

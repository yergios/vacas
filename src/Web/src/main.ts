import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "@fontsource/source-sans-3/700.css";
import { createPinia } from "pinia";
import { createApp } from "vue";

import { initAuth } from "@/auth";
import { loadBootstrapConfig } from "@/lib/bootstrapConfig";
import { applyTheme, storedTheme } from "@/lib/theme";
import router from "@/router";

import App from "./App.vue";
import "./styles/index.css";

// Before anything else. Behind the API this repeats what the shell's inline script did
// before the first paint (SpaShell.BootstrapScript). Under the Vite dev server there is no
// such shell, and this is all that applies the member's choice of light or dark.
applyTheme(storedTheme());

// Nothing can render before the app knows how to sign in. That normally costs nothing:
// the API inlines the answer into the shell, so this resolves without touching the
// network (see lib/bootstrapConfig.ts). The title is already correct in the HTML, since
// the product's name is a constant rather than something a deployment configures.
async function bootstrap() {
  const config = await loadBootstrapConfig();

  initAuth(config.auth);

  const app = createApp(App);
  const pinia = createPinia();
  // Pinia first: installing the router starts the first navigation, and a redirect that
  // reads a store (the bare /admin route's) would otherwise run before there is one.
  app.use(pinia).use(router);
  app.mount("#app");
}

bootstrap().catch((error: unknown) => {
  console.error("ERROR => Failed to load app configuration:", error);

  // Vue never mounted, so this can't be a component. The stylesheet is already loaded,
  // which is enough to render the same shape as ErrorLayout.vue by hand.
  const root = document.getElementById("app");
  if (root) {
    root.innerHTML = `
      <div class="min-h-screen flex flex-col items-center justify-center gap-4">
        <span class="font-bold text-6xl text-ink opacity-20">500</span>
        <p class="text-secondary text-sm">The application could not load its configuration.</p>
      </div>`;
  }
});

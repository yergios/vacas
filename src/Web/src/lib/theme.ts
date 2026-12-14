import { clearCache, readCache, writeCache } from "@/lib/browserCache";

/** Light or dark as the member chose it on the profile page, or as the operating system has
 * it (docs/decisions/0024, 0029). */
export type ThemeChoice = "system" | "light" | "dark";

// Spelled a second time, with the prefix, in the script the API inlines into the shell
// (SpaShell.BootstrapScript in src/Api/Infrastructure/SpaShell.cs): that one applies the
// choice before the first paint, where this module has not loaded yet. Rename both or
// neither.
const THEME_KEY = "theme";

/** The one thing applying a choice needs of the root element. A parameter wherever it is
 * used, because the unit tests run in Node, where there is no document to default to. */
type ThemeRoot = Pick<HTMLElement, "setAttribute" | "removeAttribute">;

/** The stored choice. Only "light" and "dark" are ever stored, so anything else there,
 * nothing included, means following the system. */
export function storedTheme(): ThemeChoice {
  const stored = readCache<unknown>(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

/** Puts a choice into effect: theme.css picks the mode from data-theme, and follows the
 * system when the attribute is absent. */
export function applyTheme(choice: ThemeChoice, root: ThemeRoot = document.documentElement): void {
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

/** Keeps a choice and puts it into effect. "system" is kept as no key at all, so there is
 * nothing stored for whoever never chose, and nothing for sign-out to leave behind. */
export function setTheme(choice: ThemeChoice, root: ThemeRoot = document.documentElement): void {
  if (choice === "system") clearCache(THEME_KEY);
  else writeCache(THEME_KEY, choice);
  applyTheme(choice, root);
}

import { beforeEach, describe, expect, it } from "vitest";

import { stubLocalStorage } from "./localStorageStub";
import { applyTheme, setTheme, storedTheme } from "./theme";

// The key as the shell's inline script spells it (SpaShell.BootstrapScript), written out
// here so that renaming it on this side alone fails.
const KEY = "vacas:theme";

/** A stand-in for the root element: Node has no document. */
function fakeRoot(initial: Record<string, string> = {}) {
  const attributes = new Map(Object.entries(initial));
  return {
    attributes,
    setAttribute: (name: string, value: string) => void attributes.set(name, value),
    removeAttribute: (name: string) => void attributes.delete(name),
  };
}

describe("theme", () => {
  beforeEach(stubLocalStorage);

  it.each(["dark", "light"] as const)("[UI-12] a stored %s is applied", (choice) => {
    localStorage.setItem(KEY, JSON.stringify(choice));
    const root = fakeRoot();

    applyTheme(storedTheme(), root);

    expect(storedTheme()).toBe(choice);
    expect(root.attributes.get("data-theme")).toBe(choice);
  });

  it.each([
    ["missing", null],
    ["unparseable", "dark"],
    ["unknown", JSON.stringify("sepia")],
    ["not a string", JSON.stringify({ theme: "dark" })],
    ["system, which is never stored", JSON.stringify("system")],
  ])("[UI-12] a %s value follows the system and leaves no attribute", (_, raw) => {
    if (raw !== null) localStorage.setItem(KEY, raw);
    // An attribute left by an earlier choice goes too.
    const root = fakeRoot({ "data-theme": "dark" });

    applyTheme(storedTheme(), root);

    expect(storedTheme()).toBe("system");
    expect(root.attributes.has("data-theme")).toBe(false);
  });

  it.each(["dark", "light"] as const)(
    "[UI-12] [UI-9] choosing %s stores it as JSON under vacas:theme and applies it",
    (choice) => {
      const root = fakeRoot();

      setTheme(choice, root);

      expect(localStorage.length).toBe(1);
      expect(localStorage.getItem(KEY)).toBe(JSON.stringify(choice));
      expect(root.attributes.get("data-theme")).toBe(choice);
    },
  );

  it("[UI-12] choosing system removes both the key and the attribute", () => {
    const root = fakeRoot();
    setTheme("dark", root);

    setTheme("system", root);

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(root.attributes.has("data-theme")).toBe(false);
    expect(storedTheme()).toBe("system");
  });
});

import { describe, expect, it } from "vitest";

import { cleanTagName, normalizeTagName, tagNameRefusal } from "./tagNames";

describe("tag names", () => {
  it("[UI-32] [TAG-1] trims a name and makes each run of whitespace one space", () => {
    expect(cleanTagName("  Back   end\t")).toBe("Back end");
    expect(cleanTagName("Back \nend")).toBe("Back end");
  });

  it("[UI-32] [TAG-1] folds case beyond ASCII, as the API does", () => {
    expect(normalizeTagName("équipe")).toBe(normalizeTagName("Équipe"));
    expect(normalizeTagName("Backend")).not.toBe(normalizeTagName("Back end"));
  });

  it("[UI-32] [TAG-1] refuses a name over 40 characters or with a control character, saying why", () => {
    expect(tagNameRefusal("a".repeat(40))).toBeNull();
    expect(tagNameRefusal("a".repeat(41))).toMatch(/at most 40 characters/);
    expect(tagNameRefusal("Back\u0007end")).toMatch(/control character/);
  });
});

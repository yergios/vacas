import { describe, expect, it } from "vitest";

import { reconcileList, shallowEqual } from "./reconcile";

describe("shallowEqual", () => {
  it("[UI-7] matches flat objects field by field", () => {
    expect(shallowEqual({ a: 1, b: null }, { a: 1, b: null })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(shallowEqual({ a: 1, b: 2 }, { a: 1 })).toBe(false);
  });

  it("[UI-7] matches a list of primitives element by element, not by identity", () => {
    expect(shallowEqual({ tagIds: [1, 2] }, { tagIds: [1, 2] })).toBe(true);
    expect(shallowEqual({ tagIds: [] }, { tagIds: [] })).toBe(true);
    expect(shallowEqual({ tagIds: [1, 2] }, { tagIds: [1, 3] })).toBe(false);
    expect(shallowEqual({ tagIds: [1, 2] }, { tagIds: [1] })).toBe(false);
    expect(shallowEqual({ tagIds: [1] }, { tagIds: null })).toBe(false);
  });
});

describe("reconcileList", () => {
  const a = { id: 1, name: "Ada" };
  const b = { id: 2, name: "Grace" };

  it("[UI-7] returns the previous array itself when a refetch changed nothing", () => {
    const previous = [a, b];
    const fresh = [{ ...a }, { ...b }];
    expect(reconcileList(previous, fresh)).toBe(previous);
  });

  it("[UI-7] keeps unchanged elements' identity when one element changed", () => {
    const previous = [a, b];
    const fresh = [{ ...a }, { ...b, name: "Grace H." }];
    const merged = reconcileList(previous, fresh);
    expect(merged).not.toBe(previous);
    expect(merged[0]).toBe(a);
    expect(merged[1]).not.toBe(b);
    expect(merged[1]!.name).toBe("Grace H.");
  });

  it("[UI-7] keeps element identity across a reorder but returns a new array", () => {
    const previous = [a, b];
    const fresh = [{ ...b }, { ...a }];
    const merged = reconcileList(previous, fresh);
    expect(merged).not.toBe(previous);
    expect(merged[0]).toBe(b);
    expect(merged[1]).toBe(a);
  });

  it("[UI-7] handles additions and removals", () => {
    const c = { id: 3, name: "Alan" };
    expect(reconcileList([a, b], [{ ...a }, { ...b }, c])).toEqual([a, b, c]);
    const removed = reconcileList([a, b], [{ ...b }]);
    expect(removed).toHaveLength(1);
    expect(removed[0]).toBe(b);
  });

  it("[UI-7] keeps a person whose tags did not change, and not one whose tags did", () => {
    const ada = { id: 1, name: "Ada", tagIds: [1, 2] };
    const grace = { id: 2, name: "Grace", tagIds: [2] };
    const merged = reconcileList(
      [ada, grace],
      [
        { ...ada, tagIds: [1, 2] },
        { ...grace, tagIds: [2, 3] },
      ],
    );
    expect(merged[0]).toBe(ada);
    expect(merged[1]).not.toBe(grace);
    expect(merged[1]!.tagIds).toEqual([2, 3]);
  });

  it("[UI-7] treats a same-id element with changed fields as new", () => {
    const merged = reconcileList([a], [{ id: 1, name: "Ada L." }]);
    expect(merged[0]).not.toBe(a);
    expect(merged[0]!.name).toBe("Ada L.");
  });
});

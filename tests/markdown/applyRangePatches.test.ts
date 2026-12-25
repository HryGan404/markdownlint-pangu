import { describe, expect, it } from "vitest";

import { applyRangePatches } from "../../src/markdown/applyRangePatches.js";

describe("applyRangePatches", () => {
  it("applies a large batch using original offsets, regardless of input order", () => {
    const count = 40_000;
    const original = "中文ABC\n".repeat(count);
    const patches = Array.from({ length: count }, (_, index) => {
      const start = index * 6 + 2;
      return { start, end: start, text: " " };
    }).reverse();

    expect(applyRangePatches(original, patches)).toBe("中文 ABC\n".repeat(count));
  });

  it("throws when a patch range is out of bounds", () => {
    expect(() => {
      applyRangePatches("abc", [{ start: -1, end: 1, text: "x" }]);
    }).toThrow("invalid patch range");
  });

  it("throws when patch ranges overlap", () => {
    expect(() => {
      applyRangePatches("abcdef", [
        { start: 1, end: 4, text: "x" },
        { start: 3, end: 5, text: "y" },
      ]);
    }).toThrow("overlapping patch ranges");
  });
});

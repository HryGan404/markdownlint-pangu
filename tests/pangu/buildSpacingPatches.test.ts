import { describe, expect, it } from "vitest";

import { applyRangePatches } from "../../src/markdown/applyRangePatches.js";
import { collectSpacingRanges } from "../../src/markdown/safeRanges.js";
import { buildSpacingPatches } from "../../src/pangu/buildSpacingPatches.js";

describe("buildSpacingPatches", () => {
  it("keeps unmatched emphasis-like punctuation subject to normal spacing", () => {
    const markdown = "这是a*b测试";

    const patches = buildSpacingPatches(markdown, collectSpacingRanges(markdown));
    const fixed = applyRangePatches(markdown, patches);

    expect(fixed).toBe("这是 a * b 测试");
  });

  it("keeps underscore punctuation subject to normal spacing", () => {
    const markdown = "这是a_b测试";

    const patches = buildSpacingPatches(markdown, collectSpacingRanges(markdown));
    const fixed = applyRangePatches(markdown, patches);

    expect(fixed).toBe("这是 a_b 测试");
  });

  it("keeps fullwidth paired punctuation untouched in Chinese text", () => {
    const markdown = ["前面《书名》后面", "前面（备注）后面", "前面【重点】后面"].join("\n");

    const fixed = applyRangePatches(
      markdown,
      buildSpacingPatches(markdown, collectSpacingRanges(markdown)),
    );

    expect(fixed).toBe(["前面《书名》后面", "前面（备注）后面", "前面【重点】后面"].join("\n"));
  });

  it("keeps additional fullwidth paired punctuation untouched in Chinese text", () => {
    const markdown = [
      "前面‘quoted’后面",
      "前面「quoted」后面",
      "前面『quoted』后面",
      "前面〈书名〉后面",
      "前面〔备注〕后面",
    ].join("\n");

    const fixed = applyRangePatches(
      markdown,
      buildSpacingPatches(markdown, collectSpacingRanges(markdown)),
    );

    expect(fixed).toBe(markdown);
  });

  it("keeps spacing fixes inside fullwidth paired punctuation", () => {
    const markdown = "前面（Test备注）后面";

    const fixed = applyRangePatches(
      markdown,
      buildSpacingPatches(markdown, collectSpacingRanges(markdown)),
    );

    expect(fixed).toBe("前面（Test 备注）后面");
  });

  it("keeps mixed nested fullwidth punctuation stable", () => {
    const markdown = "前面「a『b』c」后面";

    const fixed = applyRangePatches(
      markdown,
      buildSpacingPatches(markdown, collectSpacingRanges(markdown)),
    );

    expect(fixed).toBe("前面「a『b』c」后面");
  });

  it("still fixes regular CJK-Latin spacing outside fullwidth paired punctuation", () => {
    const markdown = "这是Test（备注）段落";

    const fixed = applyRangePatches(
      markdown,
      buildSpacingPatches(markdown, collectSpacingRanges(markdown)),
    );

    expect(fixed).toBe("这是 Test（备注）段落");
  });
});

describe("applyRangePatches", () => {
  it("applies many patches with near-linear growth", () => {
    const original = "中文ABC\n".repeat(10_000);
    const patches = Array.from({ length: 10_000 }, (_, index) => {
      const start = index * 6 + 2;
      return { start, end: start + 3, text: "ABC" };
    });
    const largerOriginal = "中文ABC\n".repeat(40_000);
    const largerPatches = Array.from({ length: 40_000 }, (_, index) => {
      const start = index * 6 + 2;
      return { start, end: start + 3, text: "ABC" };
    });

    const smallStarted = performance.now();
    expect(applyRangePatches(original, patches)).toBe(original);
    const smallElapsed = performance.now() - smallStarted;
    const largeStarted = performance.now();
    expect(applyRangePatches(largerOriginal, largerPatches)).toBe(largerOriginal);
    const largeElapsed = performance.now() - largeStarted;

    expect(largeElapsed).toBeLessThan(1_000);
    expect(largeElapsed).toBeLessThan(Math.max(10, smallElapsed * 8));
  });

  it("builds masked spacing patches for an inline link", async () => {
    const { buildMaskedSpacingPatchesWithDiagnostics } = await import(
      "../../src/pangu/buildSpacingPatches.js"
    );
    const markdown = "中文[English](https://example.com)测试";

    const patches = buildMaskedSpacingPatchesWithDiagnostics(markdown, [
      {
        start: 0,
        end: markdown.length,
        blocked: [
          { start: 2, end: 3, allowInsertionAtBoundary: true },
          { start: 10, end: 32, allowInsertionAtBoundary: true },
        ],
      },
    ]);

    expect(applyRangePatches(markdown, patches)).toBe(
      "中文 [English](https://example.com) 测试",
    );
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

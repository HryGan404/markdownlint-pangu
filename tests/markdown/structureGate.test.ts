import { describe, expect, it } from "vitest";

import { collectSpacingRanges } from "../../src/markdown/safeRanges.js";
import { gatePatchesByStructure } from "../../src/markdown/structureGate.js";
import { buildMaskedSpacingPatchesWithDiagnostics } from "../../src/pangu/buildSpacingPatches.js";

function patchesFor(content: string) {
  return buildMaskedSpacingPatchesWithDiagnostics(
    content,
    collectSpacingRanges(content),
  );
}

describe("gatePatchesByStructure", () => {
  it("keeps every patch when the whole document stays structurally equivalent", () => {
    const content = "中文One\n\n中文Two\n";
    const patches = patchesFor(content);

    const result = gatePatchesByStructure(content, patches);

    expect(patches.length).toBeGreaterThan(0);
    expect(result.kept).toHaveLength(patches.length);
    expect(result.skippedBlocks).toHaveLength(0);
  });

  it("keeps the healthy blocks and only drops the block that breaks structure", () => {
    const content = "中文One\n\n中文ABC\n-中\n\n中文Two\n";
    const patches = patchesFor(content);

    const result = gatePatchesByStructure(content, patches);

    // 第一段和第三段正常修复，第二段（列表续行）被整块跳过。
    expect(result.kept.length).toBeGreaterThan(0);
    expect(result.skippedBlocks).toHaveLength(1);
    expect(result.kept.length + result.skippedBlocks[0]!.length).toBe(patches.length);
  });

  it("returns nothing to do for an empty patch list", () => {
    expect(gatePatchesByStructure("中文One\n", [])).toEqual({ kept: [], skippedBlocks: [] });
  });
});

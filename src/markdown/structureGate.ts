import { applyRangePatches } from "./applyRangePatches.js";
import { hasEquivalentMarkdownStructure } from "./hasEquivalentMarkdownStructure.js";
import type { DiagnosableRangePatch } from "../pangu/buildSpacingPatches.js";

export interface StructureGateResult {
  /** 结构安全、可以落地的补丁。 */
  kept: DiagnosableRangePatch[];
  /** 会改变 Markdown 结构、被跳过的补丁，按块聚合。 */
  skippedBlocks: DiagnosableRangePatch[][];
}

/**
 * 逐块校验补丁是否会改变 Markdown 结构。
 *
 * 先整体试一次：多数文档整篇等价，直接放行，避免逐块重复解析。
 * 只有整体不等价时，才退回逐块判定 —— 这样一段有毒不会拖累其他段落。
 */
export function gatePatchesByStructure(
  content: string,
  patches: DiagnosableRangePatch[],
): StructureGateResult {
  if (patches.length === 0) {
    return { kept: [], skippedBlocks: [] };
  }

  if (
    hasEquivalentMarkdownStructure(
      content,
      applyRangePatches(content, patches),
    )
  ) {
    return { kept: patches, skippedBlocks: [] };
  }

  const kept: DiagnosableRangePatch[] = [];
  const skippedBlocks: DiagnosableRangePatch[][] = [];

  for (const block of groupPatchesByBlock(patches)) {
    const candidate = applyRangePatches(content, block);
    if (hasEquivalentMarkdownStructure(content, candidate)) {
      kept.push(...block);
    } else {
      skippedBlocks.push(block);
    }
  }

  return { kept, skippedBlocks };
}

/** 同一个 Markdown 块内的补丁共享起止偏移，用来聚合。 */
function groupPatchesByBlock(
  patches: DiagnosableRangePatch[],
): DiagnosableRangePatch[][] {
  const groups = new Map<string, DiagnosableRangePatch[]>();

  for (const patch of patches) {
    const key = `${patch.start}:${patch.end}`;
    const group = groups.get(key);
    if (group) {
      group.push(patch);
    } else {
      groups.set(key, [patch]);
    }
  }

  return [...groups.values()];
}
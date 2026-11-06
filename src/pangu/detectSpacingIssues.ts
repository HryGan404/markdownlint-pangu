import pangu from "pangu";

export interface SpacingIssue {
  original: string;
  fixed: string;
  start: number;
  end: number;
  diagnosticOffset: number;
  insertions?: number[];
}

interface PanguLike {
  spacingText(text: string): string;
}

export function detectSpacingIssue(text: string, start: number, end: number): SpacingIssue | null {
  const fixed = (pangu as unknown as PanguLike).spacingText(text);
  if (fixed === text) {
    return null;
  }
  const firstDiffIndex = findFirstDiffIndex(text, fixed);

  return {
    original: text,
    fixed,
    start,
    end,
    diagnosticOffset: start + firstDiffIndex,
    insertions: collectInsertionOffsets(text, fixed),
  };
}

function collectInsertionOffsets(original: string, fixed: string): number[] {
  const insertions: number[] = [];
  let originalIndex = 0;
  let fixedIndex = 0;

  while (fixedIndex < fixed.length) {
    if (originalIndex < original.length && fixed[fixedIndex] === original[originalIndex]) {
      originalIndex += 1;
      fixedIndex += 1;
      continue;
    }
    if (fixed[fixedIndex] !== " ") {
      return [];
    }
    insertions.push(originalIndex);
    fixedIndex += 1;
  }

  return originalIndex === original.length ? insertions : [];
}

function findFirstDiffIndex(original: string, fixed: string): number {
  const limit = Math.min(original.length, fixed.length);
  for (let index = 0; index < limit; index += 1) {
    if (original[index] !== fixed[index]) {
      return index;
    }
  }

  return limit;
}

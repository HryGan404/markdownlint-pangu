export interface TextRange {
  start: number;
  end: number;
}
export interface SpacingRange extends TextRange {
  blocked: BlockedRange[];
}

export interface BlockedRange extends TextRange {
  allowInsertionAtBoundary?: boolean;
}

export function collectSpacingRanges(markdown: string): SpacingRange[] {
  // 消融：不再按 Markdown 结构划分安全区域，整篇文档当作一个纯文本区间，
  // 与原生 pangu 的处理范围一致。
  if (markdown.length === 0) {
    return [];
  }

  return [{ start: 0, end: markdown.length, blocked: [] }];
}

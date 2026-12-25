import pangu from "pangu";
import { collectSpacingRanges, type ProseSpan } from "../markdown/safeRanges.js";
import type { DiagnosableRangePatch } from "../shared/types.js";

// Adjacent prose and labels share context. Markup between them is never
// passed to pangu, and a new space at a label edge goes outside the markup.
function formatRun(source: string, spans: ProseSpan[]): string {
  const first = spans[0]!;
  const last = spans.at(-1)!;
  const parts = spans.map(span => source.slice(span.start, span.end));
  const original = parts.join("");
  const fixed = pangu.spaceText(original);
  if (fixed === original) return source.slice(first.outerStart, last.outerEnd);
  if (spans.length === 1) {
    return source.slice(first.outerStart, first.start) + fixed + source.slice(first.end, first.outerEnd);
  }

  // If punctuation changes, label boundaries cannot be aligned by counting
  // spaces. Format each visible fragment independently in that case.
  if (fixed.replaceAll(" ", "") !== original.replaceAll(" ", "")) {
    return spans.map(span => formatRun(source, [span])).join("");
  }

  const pieces: string[] = [];
  let cursor = first.outerStart;
  let target = 0;
  for (const span of spans) {
    for (let pos = span.start; pos < span.end; pos++) {
      if (source[pos] === fixed[target]) {
        target++;
      } else if (source[pos] === " ") {
        pieces.push(source.slice(cursor, pos));
        cursor = pos + 1;
      } else {
        const insertion = pos === span.start ? span.outerStart : pos;
        pieces.push(source.slice(cursor, insertion));
        cursor = insertion;
        while (fixed[target] === " ") pieces.push(fixed[target++]);
        target++;
      }
    }
  }
  pieces.push(source.slice(cursor, last.outerEnd), fixed.slice(target));
  return pieces.join("");
}

export function buildSpacingPatches(markdown: string): DiagnosableRangePatch[] {
  const patches: DiagnosableRangePatch[] = [];
  for (const { start, end, spans } of collectSpacingRanges(markdown)) {
    const pieces: string[] = [];
    let cursor = start;
    for (let i = 0; i < spans.length;) {
      const first = i++;
      while (i < spans.length && spans[i - 1]!.outerEnd === spans[i]!.outerStart) i++;
      pieces.push(markdown.slice(cursor, spans[first]!.outerStart), formatRun(markdown, spans.slice(first, i)));
      cursor = spans[i - 1]!.outerEnd;
    }
    pieces.push(markdown.slice(cursor, end));
    const text = pieces.join("");
    if (text === markdown.slice(start, end)) continue;
    let offset = 0;
    while (offset < text.length && start + offset < end && text[offset] === markdown[start + offset]) offset++;
    patches.push({ start, end, text, diagnosticOffset: start + offset });
  }
  return patches;
}

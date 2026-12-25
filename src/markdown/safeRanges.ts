import type { Content, Image, ImageReference, Root } from "mdast";
import type { TextRange } from "../shared/types.js";
import { collectHtmlDeniedRanges } from "./htmlRanges.js";
import { parseMarkdown } from "./parseMarkdown.js";

// Outer offsets include link markup. Only adjacent outer spans share context.
export interface ProseSpan extends TextRange {
  outerStart: number;
  outerEnd: number;
}

export interface SpacingRange extends TextRange {
  spans: ProseSpan[];
}

const CONTAINERS = new Set(["paragraph", "heading", "tableCell"]);
const PROTECTED_INLINE_TYPES = new Set([
  "delete", "emphasis", "image", "imageReference", "inlineCode", "inlineMath",
  "link", "linkReference", "strong", "html", "footnoteReference",
]);

export function collectSpacingRanges(markdown: string): SpacingRange[] {
  // micromark strips the initial BOM before assigning offsets.
  const bom = markdown.startsWith("\uFEFF") ? 1 : 0;
  const source = markdown.slice(bom);
  const tree = parseMarkdown(source);
  const html = collectHtmlDeniedRanges(tree);
  const ranges: SpacingRange[] = [];
  let htmlIndex = 0;

  function visit(node: Root | Content): void {
    if (node.type === "footnoteDefinition" || !("children" in node)) return;
    if (!CONTAINERS.has(node.type)) {
      for (const child of node.children) visit(child);
      return;
    }
    const block = nodeSpan(node);
    if (!block) return;
    const spans: ProseSpan[] = [];

    function addText(text: TextRange, outer = text, blocked: TextRange[] = []): void {
      let cursor = text.start;
      function emit(end: number): void {
        if (end <= cursor) return;
        spans.push({
          start: cursor + bom, end: end + bom,
          outerStart: (cursor === text.start ? outer.start : cursor) + bom,
          outerEnd: (end === text.end ? outer.end : end) + bom,
        });
      }
      for (const mask of blocked.sort((a, b) => a.start - b.start)) {
        emit(mask.start);
        cursor = Math.max(cursor, mask.end);
      }
      emit(text.end);
    }

    function inline(child: Content): void {
      const span = nodeSpan(child);
      if (!span) return;
      while (html[htmlIndex] && html[htmlIndex]!.end <= span.start) htmlIndex++;
      const denied = html[htmlIndex];
      if (denied && denied.start <= span.start && span.end <= denied.end) return;
      switch (child.type) {
        case "text":
          addText(span);
          break;
        case "strong":
        case "emphasis":
        case "delete":
          child.children.forEach(inline);
          break;
        case "link":
        case "linkReference": {
          if (source[span.start] !== "[") return;
          if (child.type === "linkReference" && child.referenceType !== "full") return;
          const first = child.children[0];
          const last = child.children.at(-1);
          const start = first?.position?.start.offset;
          const end = last?.position?.end.offset;
          if (start == null || end == null) return;
          const blocked = child.children.flatMap(item => {
            const range = nodeSpan(item);
            return range && item.type !== "text" ? [range] : [];
          });
          if (denied && denied.start < end && denied.end > start) return;
          addText({ start, end }, span, blocked);
          break;
        }
        case "image":
        case "imageReference": {
          if (child.type === "imageReference" && child.referenceType !== "full") return;
          const alt = extractImageAltRange(source, child);
          if (!alt) return;
          addText(alt, span, collectProtectedInlineRangesInImageAlt(source, alt));
          break;
        }
      }
    }
    node.children.forEach(inline);
    if (spans.length) ranges.push({ start: block.start + bom, end: block.end + bom, spans });
  }

  visit(tree);
  return ranges;
}

function nodeSpan(node: Root | Content): TextRange | null {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start == null || end == null || start >= end ? null : { start, end };
}

function extractImageAltRange(markdown: string, node: Image | ImageReference): TextRange | null {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start == null || end == null) {
    return null;
  }

  const imageSource = markdown.slice(start, end);
  if (!imageSource.startsWith("![")) {
    return null;
  }

  const altStartOffset = 2;
  const altEndOffset = findImageAltEnd(imageSource, altStartOffset);
  if (altEndOffset <= altStartOffset) {
    return null;
  }

  return {
    start: start + altStartOffset,
    end: start + altEndOffset,
  };
}

function findImageAltEnd(source: string, from: number): number {
  let depth = 1;
  for (let index = from; index < source.length; index += 1) {
    const character = source[index];
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "[") {
      depth += 1;
      continue;
    }
    if (character === "]") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

function collectProtectedInlineRangesInImageAlt(
  markdown: string,
  altRange: TextRange,
): TextRange[] {
  const altSource = markdown.slice(altRange.start, altRange.end);
  return collectProtectedNodeRanges(parseMarkdown(altSource)).map((range) => ({
    start: altRange.start + range.start,
    end: altRange.start + range.end,
  }));
}

function collectProtectedNodeRanges(tree: Root): TextRange[] {
  const ranges = collectHtmlDeniedRanges(tree);

  function visit(node: Root | Content): void {
    const span = nodeSpan(node);
    if (span && PROTECTED_INLINE_TYPES.has(node.type)) {
      ranges.push(span);
      return;
    }

    if ("children" in node && Array.isArray(node.children)) {
      for (const child of node.children as Content[]) {
        visit(child);
      }
    }
  }

  visit(tree);
  return ranges;
}

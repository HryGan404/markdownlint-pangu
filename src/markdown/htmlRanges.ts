import type { Content, Root } from "mdast";
import type { TextRange } from "../shared/types.js";

const HTML_VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

type HtmlTagKind = "open" | "close" | "neutral";

interface HtmlTag {
  start: number;
  end: number;
  kind: HtmlTagKind;
}

export function collectHtmlDeniedRanges(tree: Root): TextRange[] {
  const tags: HtmlTag[] = [];
  collectHtmlTags(tree, tags);
  tags.sort((left, right) => left.start - right.start);

  const ranges: TextRange[] = [];
  let depth = 0;
  let openStart = 0;

  for (const tag of tags) {
    if (tag.kind === "open") {
      if (depth === 0) {
        openStart = tag.start;
      }
      depth += 1;
      continue;
    }

    if (tag.kind === "close" && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        ranges.push({ start: openStart, end: tag.end });
      }
    }
  }

  return ranges;
}

function collectHtmlTags(node: Root | Content, tags: HtmlTag[]): void {
  if (node.type === "html") {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start != null && end != null) {
      tags.push({ start, end, kind: classifyHtmlTag(node.value) });
    }
  }

  if (!("children" in node) || !Array.isArray(node.children)) {
    return;
  }

  for (const child of node.children as Content[]) {
    collectHtmlTags(child, tags);
  }
}

function classifyHtmlTag(value: string): HtmlTagKind {
  const trimmed = value.trim();

  if (
    trimmed.startsWith("<!--") ||
    trimmed.startsWith("<![CDATA[") ||
    trimmed.startsWith("<!") ||
    trimmed.startsWith("<?")
  ) {
    return "neutral";
  }

  if (trimmed.startsWith("</")) {
    return "close";
  }

  if (trimmed.endsWith("/>")) {
    return "neutral";
  }

  if (hasEmbeddedCloseTag(trimmed)) {
    return "neutral";
  }

  const name = readTagName(trimmed);
  if (name && HTML_VOID_ELEMENTS.has(name)) {
    return "neutral";
  }

  return trimmed.startsWith("<") ? "open" : "neutral";
}

function hasEmbeddedCloseTag(value: string): boolean {
  const withoutQuotedAttributes = value.replace(/"[^"]*"|'[^']*'/g, "");
  return withoutQuotedAttributes.includes("</");
}

function readTagName(value: string): string | null {
  if (!value.startsWith("<")) {
    return null;
  }

  let name = "";
  for (let index = 1; index < value.length; index += 1) {
    const character = value[index]!;
    if (character === "/" || character === ">" || /\s/.test(character)) {
      break;
    }
    name += character;
  }

  return name.length > 0 ? name.toLowerCase() : null;
}

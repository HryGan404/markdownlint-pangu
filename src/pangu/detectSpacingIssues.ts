import pangu from "pangu";

import type { TextRange } from "../shared/types.js";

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

interface ProtectedSpacingSyntax {
  value: string;
  delimiter: string;
  values: string[];
}

interface SyntaxToken {
  start: number;
  value: string;
}

const PAIRED_PUNCTUATION = [
  ["“", "”"],
  ["‘", "’"],
  ["「", "」"],
  ["『", "』"],
  ["《", "》"],
  ["〈", "〉"],
  ["（", "）"],
  ["【", "】"],
  ["〔", "〕"],
] as const;

export function detectSpacingIssue(text: string, start: number, end: number): SpacingIssue | null {
  const protectedText = protectSpacingSyntax(text);
  const pairedPunctuationPlaceholders = protectPairedPunctuation(protectedText);
  const rawFixed = restoreSpacingSyntax(
    (pangu as unknown as PanguLike).spacingText(pairedPunctuationPlaceholders.value),
    pairedPunctuationPlaceholders,
  );
  const afterAtoms = restoreLiteralAtoms(text, rawFixed);
  const afterSlash = preserveTokenSpacing(text, afterAtoms, "/");
  const afterParens = preserveMatchedParenthesisInterior(text, afterSlash);
  const afterPunctuation = preserveFullwidthPunctuationSpacing(text, afterParens);
  const afterImageLabels = insertImageLabelBoundaries(text, afterPunctuation);
  const afterLinkLabels = preserveLinkLabelBoundaries(text, afterImageLabels);
  const fixed = preservePairedPunctuationEdges(text, afterLinkLabels);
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

function protectPairedPunctuation(text: ProtectedSpacingSyntax): ProtectedSpacingSyntax {
  const values = [...text.values];
  const punctuationAt = collectMatchedPairedPunctuationBoundaries(text.value);
  if (punctuationAt.size === 0) {
    return text;
  }

  const pieces: string[] = [];
  let cursor = 0;

  for (let index = 0; index < text.value.length; index += 1) {
    const punctuation = punctuationAt.get(index);
    if (!punctuation) {
      continue;
    }

    pieces.push(
      text.value.slice(cursor, index),
      `${text.delimiter}${values.length}${text.delimiter}`,
    );
    values.push(punctuation);
    cursor = index + punctuation.length;
    index += punctuation.length - 1;
  }

  pieces.push(text.value.slice(cursor));
  return { value: pieces.join(""), delimiter: text.delimiter, values };
}

function collectMatchedPairedPunctuationBoundaries(value: string): Map<number, string> {
  const boundaries = new Map<number, string>();
  const stack: Array<{ start: number; close: string }> = [];

  for (let index = 0; index < value.length; index += 1) {
    const opening = PAIRED_PUNCTUATION.find(([open]) => value.startsWith(open, index));
    if (opening) {
      stack.push({ start: index, close: opening[1] });
      index += opening[0].length - 1;
      continue;
    }

    const closing = PAIRED_PUNCTUATION.find(([, close]) => value.startsWith(close, index));
    if (!closing || stack.at(-1)?.close !== closing[1]) {
      continue;
    }

    const matchedOpening = stack.pop()!;
    const open = PAIRED_PUNCTUATION.find(([, close]) => close === matchedOpening.close)![0];
    boundaries.set(matchedOpening.start, open);
    boundaries.set(index, closing[1]);
    index += closing[1].length - 1;
  }

  return boundaries;
}

function protectSpacingSyntax(text: string): ProtectedSpacingSyntax {
  const values: string[] = [];
  const protectedTokens: SyntaxToken[] = [];
  const delimiter = choosePlaceholderDelimiter(text);
  for (let index = 0; index < text.length; index += 1) {
    const previous = text[index - 1];
    const current = text[index];
    const next = text[index + 1];

    if (
      current === "(" &&
      previous != null &&
      next != null &&
      isAsciiLetterOrDigit(previous) &&
      isAsciiLetterOrDigit(next)
    ) {
      protectedTokens.push({ start: index, value: current });
    }
  }

  // '&' 两侧都是 ASCII 字母数字时视为技术标识符，避免 pangu 拆成 " & "。
  // 纯 CJK 两侧（如「中文&文字」）不保护，让 pangu 正常补空格。
  for (let index = 0; index < text.length; index += 1) {
    if (
      text[index] === "&" &&
      isAsciiLetterOrDigit(text[index - 1] ?? "") &&
      isAsciiLetterOrDigit(text[index + 1] ?? "")
    ) {
      protectedTokens.push({ start: index, value: "&" });
    }
  }

  const doubleAsterisks = collectUnescapedDoubleAsteriskIndices(text);
  const protectedDoubleAsterisks = new Set<number>();

  for (let index = doubleAsterisks.length - 1; index > 0; index -= 1) {
    const closeIndex = doubleAsterisks[index]!;
    if (protectedDoubleAsterisks.has(closeIndex)) {
      continue;
    }

    const openIndex = findPreviousUnprotectedDoubleAsterisk(
      text,
      doubleAsterisks,
      index,
      protectedDoubleAsterisks,
    );
    if (openIndex == null) {
      continue;
    }

    protectedTokens.push({ start: openIndex, value: "**" });
    protectedTokens.push({ start: closeIndex, value: "**" });
    protectedDoubleAsterisks.add(openIndex);
    protectedDoubleAsterisks.add(closeIndex);
  }

  protectedTokens.sort((left, right) => left.start - right.start);
  const pieces: string[] = [];
  let cursor = 0;
  for (const token of protectedTokens) {
    pieces.push(text.slice(cursor, token.start));
    pieces.push(`${delimiter}${values.length}${delimiter}`);
    values.push(token.value);
    cursor = token.start + token.value.length;
  }
  pieces.push(text.slice(cursor));

  return { value: pieces.join(""), delimiter, values };
}

const LITERAL_ATOM =
  /\\([!-/:-@[-`{-~])|&(?:#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;

interface LiteralAtom {
  start: number;
  value: string;
}

interface TextCharacter {
  offset: number;
  value: string;
}

function collectLiteralAtoms(text: string): LiteralAtom[] {
  return [...text.matchAll(LITERAL_ATOM)].map((match) => ({
    start: match.index,
    value: match[0],
  }));
}

function removeAtoms(text: string, atoms: LiteralAtom[]): TextCharacter[] {
  const result: TextCharacter[] = [];
  let atomIndex = 0;

  for (let offset = 0; offset < text.length; offset += 1) {
    const atom = atoms[atomIndex];
    if (atom && offset === atom.start) {
      offset += atom.value.length - 1;
      atomIndex += 1;
      continue;
    }
    result.push({ offset, value: text[offset]! });
  }

  return result;
}

function findInsertionOffsets(original: TextCharacter[], fixed: TextCharacter[]): number[] | null {
  const insertions: number[] = [];
  let originalIndex = 0;
  let fixedIndex = 0;

  while (fixedIndex < fixed.length) {
    if (originalIndex < original.length && fixed[fixedIndex]!.value === original[originalIndex]!.value) {
      originalIndex += 1;
      fixedIndex += 1;
      continue;
    }
    if (fixed[fixedIndex]!.value !== " ") {
      return null;
    }
    insertions.push(originalIndex);
    fixedIndex += 1;
  }

  return originalIndex === original.length ? insertions : null;
}

function isValidBoundary(text: string, atoms: LiteralAtom[], offset: number): boolean {
  const previous = previousExplicitCharacter(text, atoms, offset);
  const next = nextExplicitCharacter(text, atoms, offset);
  if (previous == null || next == null) {
    return false;
  }
  return (
    (isCjkOrFullwidthPunctuation(previous) && /[A-Za-z0-9]/.test(next)) ||
    (/[A-Za-z0-9]/.test(previous) && isCjkOrFullwidthPunctuation(next))
  );
}

function previousExplicitCharacter(text: string, atoms: LiteralAtom[], offset: number): string | null {
  const atomBefore = atoms.find((atom) => atom.start + atom.value.length === offset);
  if (atomBefore) {
    return text[atomBefore.start - 1] ?? null;
  }
  return text[offset - 1] ?? null;
}

function nextExplicitCharacter(text: string, atoms: LiteralAtom[], offset: number): string | null {
  const atomAfter = atoms.find((atom) => atom.start === offset);
  if (atomAfter) {
    return text[atomAfter.start + atomAfter.value.length] ?? null;
  }
  return text[offset] ?? null;
}

function restoreLiteralAtoms(original: string, fixed: string): string {
  const atoms = collectLiteralAtoms(original);
  if (atoms.length === 0) {
    return fixed;
  }

  const changed = findInsertionOffsets(
    removeAtoms(original, atoms),
    removeAtoms(fixed, atoms),
  );
  if (!changed) {
    return original;
  }

  return applyInsertions(original, atoms, changed);
}

function applyInsertions(
  original: string,
  atoms: LiteralAtom[],
  insertionIndexes: number[],
): string {
  const visible = removeAtoms(original, atoms);
  const insertions = insertionIndexes.map((index) => {
    return visible[index]?.offset ?? original.length;
  });

  if (insertions.some((offset) => !isValidBoundary(original, atoms, offset))) {
    return original;
  }

  const pieces: string[] = [];
  let cursor = 0;
  for (const offset of insertions) {
    pieces.push(original.slice(cursor, offset), " ");
    cursor = offset;
  }
  pieces.push(original.slice(cursor));
  return pieces.join("");
}

function preservePairedPunctuationEdges(original: string, fixed: string): string {
  let normalized = fixed;

  for (const [open, close] of PAIRED_PUNCTUATION) {
    normalized = preserveCharacterEdge(original, normalized, open, "before");
    normalized = preserveCharacterEdge(original, normalized, close, "after");
  }

  return normalized;
}

function preserveCharacterEdge(
  original: string,
  fixed: string,
  character: string,
  direction: "before" | "after",
): string {
  let normalized = fixed;
  let originalIndex = 0;
  let fixedIndex = 0;

  while (true) {
    originalIndex = original.indexOf(character, originalIndex);
    fixedIndex = normalized.indexOf(character, fixedIndex);
    if (originalIndex < 0 || fixedIndex < 0) {
      return normalized;
    }

    const originalSpace = direction === "before"
      ? countAdjacentSpaces(original, originalIndex, -1)
      : countAdjacentSpaces(original, originalIndex + character.length, 1);
    const fixedSpace = direction === "before"
      ? countAdjacentSpaces(normalized, fixedIndex, -1)
      : countAdjacentSpaces(normalized, fixedIndex + character.length, 1);

    if (originalSpace !== fixedSpace) {
      const start = direction === "before" ? fixedIndex - fixedSpace : fixedIndex + character.length;
      const end = start + fixedSpace;
      const replacement = " ".repeat(originalSpace);
      normalized = normalized.slice(0, start) + replacement + normalized.slice(end);
      fixedIndex = start + replacement.length;
    }

    originalIndex += character.length;
    fixedIndex += character.length;
  }
}

function countAdjacentSpaces(value: string, index: number, direction: -1 | 1): number {
  let count = 0;
  let cursor = index;
  while (cursor >= 0 && cursor < value.length && value[cursor] === " ") {
    count += 1;
    cursor += direction;
  }
  return count;
}

function choosePlaceholderDelimiter(text: string): string {
  for (let codePoint = 0xe100; codePoint <= 0xf8ff; codePoint += 1) {
    const delimiter = String.fromCodePoint(codePoint);
    if (!text.includes(delimiter)) {
      return delimiter;
    }
  }

  let nullRun = 0;
  let longestNullRun = 0;
  for (const character of text) {
    if (character === "\0") {
      nullRun += 1;
      longestNullRun = Math.max(longestNullRun, nullRun);
    } else {
      nullRun = 0;
    }
  }

  return "\0".repeat(longestNullRun + 1);
}

function restoreSpacingSyntax(
  text: string,
  protectedText: ProtectedSpacingSyntax,
): string {
  const placeholderPattern = new RegExp(
    `${escapeRegExp(protectedText.delimiter)}(\\d+)${escapeRegExp(protectedText.delimiter)}`,
    "g",
  );
  return text.replace(placeholderPattern, (placeholder, index: string) => {
    return protectedText.values[Number(index)] ?? placeholder;
  });
}

function isAsciiLetterOrDigit(value: string): boolean {
  return /^[A-Za-z0-9]$/.test(value);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectUnescapedDoubleAsteriskIndices(text: string): number[] {
  const indices: number[] = [];
  let searchFrom = 0;

  while (true) {
    const index = text.indexOf("**", searchFrom);
    if (index === -1) {
      return indices;
    }

    if (!isEscaped(text, index)) {
      indices.push(index);
    }

    searchFrom = index + 2;
  }
}

function isEscaped(value: string, index: number): boolean {
  let backslashCount = 0;
  for (let current = index - 1; current >= 0 && value[current] === "\\"; current -= 1) {
    backslashCount += 1;
  }

  return backslashCount % 2 === 1;
}

function isCjkOrFullwidthPunctuation(value: string): boolean {
  return /^[\u2E80-\u30FF\u3100-\u312F\u31F0-\u32FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]$/.test(
    value,
  );
}

function findPreviousUnprotectedDoubleAsterisk(
  text: string,
  doubleAsterisks: number[],
  closePosition: number,
  protectedDoubleAsterisks: Set<number>,
): number | null {
  const closeIndex = doubleAsterisks[closePosition]!;
  const following = text[closeIndex + 2];
  if (following == null || !isCjkOrFullwidthPunctuation(following)) {
    return null;
  }

  for (let openPosition = closePosition - 1; openPosition >= 0; openPosition -= 1) {
    const openIndex = doubleAsterisks[openPosition]!;
    if (!protectedDoubleAsterisks.has(openIndex)) {
      return openIndex;
    }
  }

  return null;
}

/**
 * 图片 `![alt](dest)` 的 `!` 对排版透明，但 pangu 不把 `!` 视为边界，
 * 因此 `中文![English]` 里 `!` 前不会自动补空格，需要这里主动加上。
 */
function insertImageLabelBoundaries(original: string, fixed: string): string {
  const links = collectLinkLabelSpans(original).filter((link) => {
    return link.openIndex > 0 && original[link.openIndex] === "!";
  });
  if (links.length === 0) {
    return fixed;
  }

  const insertions: number[] = [];
  for (const link of links) {
    const label = original.slice(link.labelStart, link.labelEnd);
    if (label.length === 0) {
      continue;
    }

    const before = original[link.openIndex - 1] ?? "";
    const first = label[0]!;
    const last = label[label.length - 1]!;
    const after = original[link.end] ?? "";

    // `!` 之前：左侧是中文且标签以拉丁字符开头时补空格。
    if (
      isCjkOrFullwidthPunctuation(before) &&
      !isCjkOrFullwidthPunctuation(first) &&
      original[link.openIndex - 1] !== " "
    ) {
      insertions.push(link.openIndex);
    }

    // `](dest)` 之后：标签以拉丁字符结尾且右侧是中文时补空格。
    if (
      isCjkOrFullwidthPunctuation(after) &&
      !isCjkOrFullwidthPunctuation(last) &&
      original[link.end] !== " "
    ) {
      insertions.push(link.end);
    }
  }

  if (insertions.length === 0) {
    return fixed;
  }

  // 与 pangu 已经产生的插入点合并（去重），避免只保留本函数的结果
  // 而丢掉内部空格，也避免同一位置重复插入。
  const merged = new Set(collectInsertionOffsets(original, fixed));
  for (const insertion of insertions) {
    merged.add(insertion);
  }

  return applyInsertionOffsets(original, [...merged]);
}

/**
 * 行内链接的方括号对排版是透明的：`[` 和 `]` 不参与中英文边界判断，
 * 由 `[]` 内外的实际文字决定要不要空格。
 *
 * - `中文[English](u)测试`   → `中文 [English](u) 测试`（两侧都要空格）
 * - `中文[中文English](u)测试` → `中文[中文 English](u) 测试`（左侧中文不空格）
 * - `中文[English中文](u)测试` → `中文 [English 中文](u)测试`（右侧中文不空格）
 */
function preserveLinkLabelBoundaries(original: string, fixed: string): string {
  const insertions = collectInsertionOffsets(original, fixed);
  if (insertions.length === 0) {
    return fixed;
  }

  const links = collectLinkLabelSpans(original);
  if (links.length === 0) {
    return fixed;
  }

  const kept = insertions.filter((offset) => {
    const link = findLinkForBoundary(links, offset);
    if (!link) {
      return true;
    }

    const label = original.slice(link.labelStart, link.labelEnd);
    if (label.length === 0) {
      return true;
    }

    const first = label[0]!;
    const last = label[label.length - 1]!;

    // 插入点在 `[` 之前：标签以拉丁字符开头时才补空格。
    if (offset === link.openIndex) {
      return !isCjkOrFullwidthPunctuation(first);
    }

    // 插入点在整个链接之后：标签以拉丁字符结尾时才补空格。
    if (offset === link.end) {
      return !isCjkOrFullwidthPunctuation(last);
    }

    return true;
  });

  return kept.length === insertions.length ? fixed : applyInsertionOffsets(original, kept);
}

interface LinkLabelSpan {
  openIndex: number;
  labelStart: number;
  labelEnd: number;
  /** 整个链接的结束偏移（`](dest)` 之后）。 */
  end: number;
}

/**
 * 收集 `[label](dest)` 与 `[label][ref]` 的方括号位置。
 * 只处理内联链接形态，避免误伤普通方括号文本。
 */
function collectLinkLabelSpans(text: string): LinkLabelSpan[] {
  const spans: LinkLabelSpan[] = [];
  let index = 0;

  while (index < text.length) {
    const openIndex = text.indexOf("[", index);
    if (openIndex === -1) {
      break;
    }

    if (isEscaped(text, openIndex)) {
      index = openIndex + 1;
      continue;
    }

    const closeIndex = findMatchingBracket(text, openIndex);
    if (closeIndex === -1) {
      index = openIndex + 1;
      continue;
    }

    const next = text[closeIndex + 1];
    if (next !== "(" && next !== "[") {
      index = closeIndex + 1;
      continue;
    }

    // 图片 `![alt](dest)` 的边界在 `!` 之前，把起点左移一位。
    const boundaryIndex = openIndex > 0 && text[openIndex - 1] === "!" && !isEscaped(text, openIndex - 1)
      ? openIndex - 1
      : openIndex;

    const linkEnd = next === "(" ? findDestinationEnd(text, closeIndex + 1) : findReferenceEnd(text, closeIndex + 1);

    spans.push({
      openIndex: boundaryIndex,
      labelStart: openIndex + 1,
      labelEnd: closeIndex,
      end: linkEnd,
    });
    index = linkEnd;
  }

  return spans;
}

function findMatchingBracket(text: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "[") {
      depth += 1;
    } else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * 从 `[ref]` 的 `[` 开始找到配对的 `]`，返回其后一位偏移；
 * 引用式链接的结束位置在整个 `[label][ref]` 之后。
 */
function findReferenceEnd(text: string, openBracketIndex: number): number {
  const closeIndex = findMatchingBracket(text, openBracketIndex);
  return closeIndex === -1 ? openBracketIndex + 1 : closeIndex + 1;
}

/** 从 `(` 开始找到配对的 `)`，返回其后一位偏移。 */
function findDestinationEnd(text: string, openParenIndex: number): number {
  let depth = 0;
  for (let index = openParenIndex; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
  }

  return openParenIndex + 1;
}

function findLinkForBoundary(links: LinkLabelSpan[], offset: number): LinkLabelSpan | null {
  for (const link of links) {
    if (offset === link.openIndex || offset === link.end) {
      return link;
    }
  }

  return null;
}

/**
 * 破折号 `——` 与省略号 `……` 是全角标点，字符本身已自带视觉间距，
 * 按中文排版规范不需要再补半角空格。
 *
 * pangu 把它们当成普通符号，会在两侧补空格（`三件事——公平` →
 * `三件事 —— 公平`），属于误报。这里把每个标点两侧的原始空格状态还原。
 */
function preserveFullwidthPunctuationSpacing(original: string, fixed: string): string {
  let normalized = fixed;

  for (const mark of FULLWIDTH_SPACING_PUNCTUATION) {
    normalized = preserveTokenSpacing(original, normalized, mark);
  }

  return normalized;
}

/**
 * 需要还原原始间距的全角标点。破折号可能单用（`—`）也可能连用（`——`、
 * `———`），省略号同理。各长度独立还原，顺序不影响结果。
 */
const FULLWIDTH_SPACING_PUNCTUATION = ["———", "——", "—", "……"];

/**
 * 把 `fixed` 中每一处 `token` 连同其两侧的空格，替换为 `original` 中
 * 对应位置的原样文本。按出现顺序逐处对齐。
 */
function preserveTokenSpacing(original: string, fixed: string, token: string): string {
  let nextOriginalSearchIndex = 0;
  let nextFixedSearchIndex = 0;
  let normalized = fixed;

  while (true) {
    const originalIndex = original.indexOf(token, nextOriginalSearchIndex);
    const fixedIndex = normalized.indexOf(token, nextFixedSearchIndex);
    if (originalIndex === -1 || fixedIndex === -1) {
      return normalized;
    }

    const originalSpan = getTokenSpacingSpan(original, originalIndex, token.length);
    const fixedSpan = getTokenSpacingSpan(normalized, fixedIndex, token.length);
    const replacement = original.slice(originalSpan.start, originalSpan.end);

    normalized =
      normalized.slice(0, fixedSpan.start) +
      replacement +
      normalized.slice(fixedSpan.end);

    nextOriginalSearchIndex = originalIndex + token.length;
    nextFixedSearchIndex = fixedSpan.start + replacement.length;
  }
}

function getTokenSpacingSpan(value: string, tokenIndex: number, tokenLength: number): TextRange {
  let start = tokenIndex;
  let end = tokenIndex + tokenLength;

  while (start > 0 && value[start - 1] === " ") {
    start -= 1;
  }

  while (end < value.length && value[end] === " ") {
    end += 1;
  }

  return { start, end };
}

/**
 * 半角括号在技术写法里是紧凑的：括号字符紧邻 ASCII 字母数字时，
 * 不应在它们之间插入空格。例如 `中文(A(B)C)文字` 保持 `中文 (A(B)C) 文字`，
 * 而不是 pangu 的 `中文 (A (B) C) 文字`。
 *
 * 判定依据是「插入点是否紧贴括号字符、且另一侧是 ASCII」，
 * 因此括号组与中文相邻的外侧仍会正常补空格。
 */
function preserveMatchedParenthesisInterior(original: string, fixed: string): string {
  const insertions = collectInsertionOffsets(original, fixed);
  if (insertions.length === 0) {
    return fixed;
  }

  const groups = collectMatchedParenthesisGroups(original);
  const kept = insertions.filter((offset) => !isInsideAnyGroup(groups, offset));
  if (kept.length === insertions.length) {
    return fixed;
  }

  return applyInsertionOffsets(original, kept);
}

/**
 * 插入点严格落在某个配对括号组的内部时，属于技术写法，不补空格。
 * 例如 `中文(A(B)C)文字` 的 `A|(` 与 `)|C` 位于组内；
 * 而 `中文|(`、`)|文`、`)|A`（HTTP(S)API）都在组外，照常补空格。
 *
 * 组按起点排序后用双指针推进，避免每个插入点重新扫描全文。
 */
function isInsideAnyGroup(groups: Array<[number, number]>, offset: number): boolean {
  for (const [openIndex, closeIndex] of groups) {
    if (openIndex >= offset) {
      break;
    }
    if (offset < closeIndex) {
      return true;
    }
  }

  return false;
}

function collectMatchedParenthesisGroups(text: string): Array<[number, number]> {
  const stack: number[] = [];
  const groups: Array<[number, number]> = [];

  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "(") {
      stack.push(index);
    } else if (text[index] === ")") {
      const openIndex = stack.pop();
      if (openIndex != null) {
        groups.push([openIndex, index]);
      }
    }
  }

  // 按起点升序，isInsideAnyGroup 才能安全地提前 break。
  groups.sort((left, right) => left[0] - right[0]);
  return groups;
}

function applyInsertionOffsets(text: string, insertions: number[]): string {
  const pieces: string[] = [];
  let cursor = 0;
  for (const offset of [...insertions].sort((left, right) => left - right)) {
    pieces.push(text.slice(cursor, offset), " ");
    cursor = offset;
  }
  pieces.push(text.slice(cursor));
  return pieces.join("");
}

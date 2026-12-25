import pangu from "pangu";
import { describe, expect, it } from "vitest";
import { applyRangePatches } from "../../src/markdown/applyRangePatches.js";
import { buildSpacingPatches } from "../../src/pangu/buildSpacingPatches.js";

function format(markdown: string): string {
  return applyRangePatches(markdown, buildSpacingPatches(markdown));
}

describe("plain prose follows pangu", () => {
  const symbols = [
    ..."!?.,:;@#$%^&*()_+-=/<>|~[]{}，。？！：；、…—《》“”‘’【】（）「」％￥©",
    "...", "……", "——",
  ];
  it.each([
    ...symbols.flatMap(symbol => [
      `中文${symbol}ABC`, `ABC${symbol}中文`, `甲${symbol}乙`,
    ]),
    "中文( ABC )测试", "中文**ABC", "**原文事实：**团队", "中文&amp;ABC", "中文\\|English",
    "这是A/B测试", "HTTP(S)协议", "中文(A(B)C)文字", "R&B音乐", "中文&文字",
    "这是a*b测试", "三件事——公平", "甲……乙—丙",
    "中文“English”测试", "前面「quoted」后面", "中文《Git指南》测试",
    "甲（版本v2）乙", "前面‘未闭合和“中文Git”结尾", "中文【API】说明",
    "中文,English!你好", "中文：English，测试。", "中文:123", "中文:)测试",
    "中文...英文", "中文；ABC、测试", "中文😊ABC",
    "中文©2026", "C++语言", "中文$5", "中文#tag",
    "中文@user", "中文\uE000ABC测试", "中文123.45kg",
  ])("matches upstream for %s", (text) => {
    const fixed = format(text);
    expect(fixed).toBe(pangu.spaceText(text));
    expect(format(fixed)).toBe(fixed);
  });

  it("handles many paired symbols in source order", () => {
    const text = "甲“Git中文”乙(A)测试。".repeat(1000);
    expect(format(text)).toBe(pangu.spaceText(text));
  });
});

describe("Markdown spacing", () => {
  const cases: Array<[string, string, string]> = [
    [
      "bare URL with mixed path and query",
      "https://example.org/中文Git?a=测试A",
      "https://example.org/中文Git?a=测试A",
    ],
    ["BOM preserved", "\uFEFF中文Git\n", "\uFEFF中文 Git\n"],
    ["CRLF preserved", "中文Git\r\n\r\n测试A\n", "中文 Git\r\n\r\n测试 A\n"],
    ["quote and list", "> 中文Git\n\n- 中文Git\n", "> 中文 Git\n\n- 中文 Git\n"],
    ["table cells", "| 中文Git |\n| --- |\n| 测试A |\n", "| 中文 Git |\n| --- |\n| 测试 A |\n"],
    [
      "YAML front matter",
      "---\ntitle: 中文Git\n---\n\n使用Git\n",
      "---\ntitle: 中文Git\n---\n\n使用 Git\n",
    ],
    ["tilde fence", "~~~js\n中文Git\n~~~\n", "~~~js\n中文Git\n~~~\n"],
    [
      "inline code, math and HTML",
      "使用Git `中文Git` 和公式 $中文Git$ 以及 <b>中文Git</b>\n",
      "使用 Git `中文Git` 和公式 $中文Git$ 以及 <b>中文Git</b>\n",
    ],
    [
      "shortcut and collapsed references keep their lookup keys",
      "[中文Git] [中文Git][] ![中文Git]\n\n[中文Git]: /foo\n",
      "[中文Git] [中文Git][] ![中文Git]\n\n[中文Git]: /foo\n",
    ],
    [
      "explicit reference preserves destination",
      "中文[English][a]测试\n\n[a]: /中文Git\n",
      "中文 [English][a] 测试\n\n[a]: /中文Git\n",
    ],
    ["footnote next to prose", "中文Git[^a]\n\n[^a]: 中文Git\n", "中文 Git[^a]\n\n[^a]: 中文Git\n"],
    ["inline link untouched", "中文[文字](u)测试", "中文[文字](u)测试"],
    ["strong markers untouched", "中文**ABC**测试", "中文**ABC**测试"],
    ["emphasis markers untouched", "中文*ABC*测试", "中文*ABC*测试"],
    ["linked quotes", "前面“[English](u)”后面", "前面 “[English](u)” 后面"],
    ["image with mixed alt", "中文![English中文](u)测试", "中文 ![English 中文](u)测试"],
    ["adjacent labels", "甲[A](u)[乙](v)B", "甲 [A](u) [乙](v) B"],
    ["nested destination", "甲[Git](a(b)c)乙", "甲 [Git](a(b)c) 乙"],
    ["image reference", "甲![中文Git][x]乙\n\n[x]: /a", "甲![中文 Git][x] 乙\n\n[x]: /a"],
    ["label trim", "甲( [Git](u) )乙", "甲 ([Git](u)) 乙"],
    ["isolated code", "中文Git`x中文`测试A", "中文 Git`x中文`测试 A"],
  ];

  it.each(cases)("%s", (_label, input, expected) => {
    expect(format(input)).toBe(expected);
    expect(format(expected)).toBe(expected);
  });

  it("reports an insertion after the destination in source coordinates", () => {
    const link = "[Git](https://example.org/中文)";
    expect(buildSpacingPatches(link + "指南")[0]?.diagnosticOffset).toBe(link.length);
  });
});

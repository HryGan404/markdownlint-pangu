import { describe, expect, it } from "vitest";

import { blocksFix, isBlockingDiagnostic } from "../../src/diagnostics/types.js";
import type { Diagnostic } from "../../src/diagnostics/types.js";

function diagnostic(overrides: Partial<Diagnostic>): Diagnostic {
  return {
    source: "pangu",
    rule: "pangu/spacing",
    message: "message",
    severity: "error",
    filePath: "a.md",
    line: 1,
    column: 1,
    fixable: true,
    ...overrides,
  };
}

describe("diagnostic severity", () => {
  it("treats error as blocking and info as advisory", () => {
    expect(isBlockingDiagnostic(diagnostic({ severity: "error" }))).toBe(true);
    expect(isBlockingDiagnostic(diagnostic({ severity: "info" }))).toBe(false);
  });

  it("blocks writing while a fixable diagnostic survives", () => {
    // 仍可自动修复：说明 fix 没有收敛，保留原文件。
    expect(blocksFix(diagnostic({ severity: "error", fixable: true }))).toBe(true);
  });

  it("lets unfixable diagnostics through so the rest can be written", () => {
    // 无法自动修复的问题本来就需要人工处理，不该阻止同文件其它修复。
    expect(blocksFix(diagnostic({ severity: "error", fixable: false }))).toBe(false);
    expect(blocksFix(diagnostic({ severity: "info", fixable: false }))).toBe(false);
  });

  it("does not block writing for a skipped block", () => {
    // pangu/structure-skipped 是提示，fix 仍应写回其它段落的修复。
    expect(
      blocksFix(
        diagnostic({
          rule: "pangu/structure-skipped",
          severity: "info",
          fixable: false,
        }),
      ),
    ).toBe(false);
  });
});

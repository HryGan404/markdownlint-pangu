import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { runCheck } from "../../src/engine/runCheck.js";

function createCheckOptions() {
  return {
    command: "check" as const,
    cwd: process.cwd(),
    markdownlint: {
      enabled: true,
      config: {
        default: false,
        MD009: true,
      },
    },
    pangu: {
      enabled: true,
      ignorePatterns: [],
      ignoreBlocks: [],
    },
    output: {
      format: "text" as const,
      quiet: false,
    },
    input: {
      stdin: false,
    },
  };
}

describe("runCheck", () => {
  it("reports pangu diagnostics at first missing-space positions in fixture", async () => {
    const filePath = "tests/fixtures/markdown/check-input.md";
    const content = await readFile(filePath, "utf8");
    const result = await runCheck({
      filePath,
      content,
      options: createCheckOptions(),
    });

    expect(result.diagnostics.some(item => item.source === "markdownlint")).toBe(true);
    const panguDiagnostics = result.diagnostics.filter((item) => item.source === "pangu");
    expect(panguDiagnostics).toHaveLength(2);
    expect(
      panguDiagnostics.map((item) => ({
        line: item.line,
        column: item.column,
      })),
    ).toEqual([
      { line: 1, column: 7 },
      { line: 3, column: 5 },
    ]);
  });
});

import type { Diagnostic } from "../diagnostics/types.js";
import { mergeDiagnostics } from "../diagnostics/mergeDiagnostics.js";
import { normalizeMarkdownlintResults } from "../lint/normalizeMarkdownlintResults.js";
import { runMarkdownlint } from "../lint/runMarkdownlint.js";
import { buildSpacingPatches } from "../pangu/buildSpacingPatches.js";
import type { ResolvedOptions } from "../shared/types.js";

interface RunCheckInput {
  filePath: string;
  content: string;
  options: ResolvedOptions;
}

export async function runCheck(input: RunCheckInput): Promise<{ diagnostics: Diagnostic[] }> {
  const diagnostics: Diagnostic[] = [];

  if (input.options.pangu.enabled) {
    const lineStarts = collectLineStarts(input.content);
    for (const patch of buildSpacingPatches(input.content)) {
      const position = offsetToLineColumn(lineStarts, patch.diagnosticOffset);
      diagnostics.push({
        source: "pangu",
        rule: "pangu/spacing",
        message: "Apply pangu spacing",
        severity: "error",
        filePath: input.filePath,
        line: position.line,
        column: position.column,
        fixable: true,
      });
    }
  }

  if (input.options.markdownlint.enabled) {
    const results = await runMarkdownlint(
      input.filePath,
      input.content,
      input.options.markdownlint.config,
      {
        rules: input.options.markdownlint.rules,
        disable: input.options.markdownlint.disable,
      },
    );
    const issues = results[input.filePath] ?? [];
    diagnostics.push(...normalizeMarkdownlintResults(input.filePath, issues));
  }

  return {
    diagnostics: mergeDiagnostics(diagnostics),
  };
}

function collectLineStarts(content: string): number[] {
  const starts = [0];

  for (let index = 0; index < content.length; index += 1) {
    if (content[index] === "\r" && content[index + 1] === "\n") {
      index += 1;
      starts.push(index + 1);
      continue;
    }

    if (content[index] === "\r" || content[index] === "\n") {
      starts.push(index + 1);
    }
  }

  return starts;
}

function offsetToLineColumn(
  lineStarts: number[],
  offset: number,
): { line: number; column: number } {
  let low = 0;
  let high = lineStarts.length;

  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    if (lineStarts[middle]! <= offset) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const lineStart = lineStarts[low]!;
  return {
    line: low + 1,
    column: offset - lineStart + 1,
  };
}

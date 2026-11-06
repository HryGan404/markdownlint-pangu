import { applyFixes } from "markdownlint";

import { runCheck } from "./runCheck.js";
import { runMarkdownlint } from "../lint/runMarkdownlint.js";
import { applyRangePatches } from "../markdown/applyRangePatches.js";
import { collectSpacingRanges } from "../markdown/safeRanges.js";
import { buildMaskedSpacingPatchesWithDiagnostics } from "../pangu/buildSpacingPatches.js";
import type { ResolvedOptions } from "../shared/types.js";

interface RunFixInput {
  filePath: string;
  content: string;
  options: ResolvedOptions;
}

interface RunFixResult {
  fixedContent: string;
  recheckDiagnostics: Awaited<ReturnType<typeof runCheck>>["diagnostics"];
}

export async function runFix(input: RunFixInput): Promise<RunFixResult> {
  const spacingPatches = input.options.pangu.enabled
    ? buildMaskedSpacingPatchesWithDiagnostics(
        input.content,
        collectSpacingRanges(input.content),
      ).map(({ start, end, text }) => ({ start, end, text }))
    : [];

  const afterPanguCandidate = applyRangePatches(input.content, spacingPatches);
  // 消融：不再做结构等价性校验，pangu 的结果直接采用。
  const afterPangu = afterPanguCandidate;

  let fixedContent = afterPangu;
  if (input.options.markdownlint.enabled) {
    const lintResults = await runMarkdownlint(
      input.filePath,
      fixedContent,
      input.options.markdownlint.config,
      {
        rules: input.options.markdownlint.rules,
        disable: input.options.markdownlint.disable,
      },
    );
    fixedContent = applyFixes(fixedContent, lintResults[input.filePath] ?? []);
  }

  const recheck = await runCheck({
    filePath: input.filePath,
    content: fixedContent,
    options: {
      ...input.options,
      command: "check",
    },
  });

  return {
    fixedContent,
    recheckDiagnostics: recheck.diagnostics,
  };
}

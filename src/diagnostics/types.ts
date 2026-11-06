import type { Severity } from "../shared/types.js";

export type DiagnosticSource = "markdownlint" | "pangu";

export interface Diagnostic {
  source: DiagnosticSource;
  rule: string;
  message: string;
  severity: Severity;
  filePath: string;
  line: number;
  column: number;
  fixable: boolean;
}

/** 只有 `error` 级别才算检查失败；`info` 是提示。 */
export function isBlockingDiagnostic(diagnostic: Diagnostic): boolean {
  return diagnostic.severity === "error";
}

/**
 * 能阻止 `fix` 写回文件的诊断：修复后仍残留「可自动修复」的诊断，
 * 说明 fix 没有收敛，此时保留原文件更安全。
 *
 * 无法自动修复的诊断（例如空链接）不算：它们本来就需要人工处理，
 * 不该连带阻止同文件其它段落已完成的修复。
 */
export function blocksFix(diagnostic: Diagnostic): boolean {
  return diagnostic.fixable;
}

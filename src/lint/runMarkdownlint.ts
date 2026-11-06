import type { LintResults } from "markdownlint";
import { lint } from "markdownlint/promise";

import {
  resolveMarkdownlintConfigKey,
  resolveMarkdownlintRuleName,
} from "./markdownlintRuleAliases.js";

interface MarkdownlintRuleOptions {
  rules?: string[];
  disable?: string[];
}

const DEFAULT_DISABLED_RULES = [
  {
    name: "MD013",
    aliases: ["line-length", "line_length"],
  },
];

export async function runMarkdownlint(
  filePath: string,
  content: string,
  config: Record<string, unknown>,
  ruleOptions: MarkdownlintRuleOptions = {},
): Promise<LintResults> {
  const effectiveConfig = resolveMarkdownlintConfig(config, ruleOptions);

  return lint({
    config: effectiveConfig,
    strings: {
      [filePath]: content,
    },
  });
}

function resolveMarkdownlintConfig(
  config: Record<string, unknown>,
  ruleOptions: MarkdownlintRuleOptions,
): Record<string, unknown> {
  const rules = sanitizeRuleNames(ruleOptions.rules);
  const disable = sanitizeRuleNames(ruleOptions.disable);

  // 与 markdownlint-cli 的 --enable 一致：叠加启用，不关闭其他规则。
  // 先应用 --enable，再注入默认关闭项，这样 --enable MD013 能覆盖默认的 false。
  const nextConfig: Record<string, unknown> = { ...config };
  applyEnabledRules(nextConfig, rules);

  for (const rule of DEFAULT_DISABLED_RULES) {
    if (!hasRuleConfig(config, rule.name, rule.aliases) && !hasRuleConfig(nextConfig, rule.name, rule.aliases)) {
      nextConfig[rule.name] = false;
    }
  }

  for (const ruleName of disable) {
    const resolvedName = resolveMarkdownlintRuleName(ruleName);
    for (const name of resolvedName) {
      nextConfig[name] = false;
    }
  }

  return nextConfig;
}

function withDefaultDisabledRules(config: Record<string, unknown>): Record<string, unknown> {
  const nextConfig = { ...config };

  for (const rule of DEFAULT_DISABLED_RULES) {
    if (!hasRuleConfig(config, rule.name, rule.aliases)) {
      nextConfig[rule.name] = false;
    }
  }

  return nextConfig;
}

function hasRuleConfig(
  config: Record<string, unknown>,
  ruleName: string,
  aliases: string[],
): boolean {
  const names = new Set([ruleName, ...aliases].map((name) => name.toUpperCase()));

  return Object.keys(config).some((key) => names.has(key.toUpperCase()));
}

function applyEnabledRules(
  config: Record<string, unknown>,
  rules: string[],
): void {
  for (const ruleName of rules) {
    const configuredKey = resolveMarkdownlintConfigKey(config, ruleName);
    if (configuredKey !== undefined) {
      const configured = config[configuredKey];
      for (const targetRuleName of resolveMarkdownlintRuleName(ruleName)) {
        config[targetRuleName] = configured;
      }
      continue;
    }

    for (const targetRuleName of resolveMarkdownlintRuleName(ruleName)) {
      config[targetRuleName] = true;
    }
  }
}

function sanitizeRuleNames(value?: string[]): string[] {
  if (!value || value.length === 0) {
    return [];
  }

  const unique = new Set<string>();
  for (const item of value) {
    const ruleName = item.trim();
    if (ruleName.length > 0) {
      unique.add(ruleName);
    }
  }

  return [...unique];
}

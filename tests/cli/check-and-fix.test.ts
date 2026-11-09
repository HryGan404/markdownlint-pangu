import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const spawnOptions = {
  cwd: process.cwd(),
  encoding: "utf8" as const,
};

const LONG_LINE =
  "This line has many short words that continue far beyond the eighty column limit for markdownlint.";

describe("CLI check/fix", () => {
  it("checks and fixes a Markdown file", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-"));
    const filePath = join(cwd, "README.md");

    await writeFile(filePath, "# 歡迎來到MarkdownWorld\n\n這是一個README文件。", "utf8");

    const check = spawnSync(
      "node",
      ["dist/cli/index.js", "check", filePath],
      spawnOptions,
    );
    expect(check.status).toBe(1);
    expect(check.stdout).toContain("pangu/spacing");

    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", filePath],
      spawnOptions,
    );
    expect(fix.status).toBe(0);

    const content = await readFile(filePath, "utf8");
    expect(content).toContain("歡迎來到 MarkdownWorld");
    expect(content).toContain("README 文件");
  });

  it("checks markdown from stdin", () => {
    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "check",
        "--stdin",
        "--stdin-filepath",
        "README.md",
      ],
      {
        ...spawnOptions,
        input: "# 歡迎來到MarkdownWorld\n",
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain("pangu/spacing");
  });

  it("prints machine-readable diagnostics with --format json", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-json-"));
    const filePath = join(cwd, "README.md");

    await writeFile(filePath, "# 歡迎來到MarkdownWorld\n", "utf8");

    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", filePath, "--format", "json"],
      spawnOptions,
    );

    expect(result.status).toBe(1);

    const parsed = JSON.parse(result.stdout) as Array<{
      source: string;
      rule: string;
      filePath: string;
    }>;

    expect(parsed.length).toBeGreaterThan(0);
    expect(parsed[0]?.source).toBe("pangu");
    expect(parsed[0]?.rule).toBe("pangu/spacing");
    expect(parsed[0]?.filePath).toBe(filePath);
  });

  it("applies --rules to markdownlint checks", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-rules-"));
    const filePath = join(cwd, "RULES.md");

    await writeFile(filePath, "# Title\n\nLine with trailing space \n", "utf8");

    const baseline = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", filePath],
      spawnOptions,
    );
    expect(baseline.status).toBe(1);
    expect(baseline.stdout).toContain("MD009");

    const withRules = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", "--enable", "MD041", filePath],
      spawnOptions,
    );

    // 叠加语义：启用 MD041 不会关闭其他规则，MD009 仍然报出。
    expect(withRules.status).toBe(1);
    expect(withRules.stdout).toContain("MD009");
  });

  it.each(["MD013", "line-length", "line_length"])(
    "preserves line-length options through --rules %s",
    async (ruleName) => {
      const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-rules-alias-"));
      const filePath = join(cwd, "RULE_ALIAS.md");
      const configPath = join(cwd, "config.json");

      await writeFile(filePath, `# Title\n\n${LONG_LINE}\n`, "utf8");
      await writeFile(configPath, JSON.stringify({ "line-length": { line_length: 200 } }), "utf8");

      const result = spawnSync(
        "node",
        [
          "dist/cli/index.js",
          "check",
          "--pangu-off",
          "--config",
          configPath,
          "--rules",
          ruleName,
          filePath,
        ],
        spawnOptions,
      );

      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
    },
  );

  it("keeps an explicit false config value when the rule is enabled", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-rules-false-"));
    const filePath = join(cwd, "RULES_FALSE.md");
    const configPath = join(cwd, "config.json");

    await writeFile(filePath, `# Title\n\n${LONG_LINE}\n`, "utf8");
    await writeFile(configPath, JSON.stringify({ MD013: false }), "utf8");

    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "check",
        "--pangu-off",
        "--config",
        configPath,
        "--enable",
        "MD013",
        filePath,
      ],
      spawnOptions,
    );

    // 叠加语义尊重用户显式配置：--enable 不会把显式 false 翻回 true。
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain("MD013");
  });

  it("ignores markdownlint line length by default", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-line-length-"));
    const filePath = join(cwd, "LINE_LENGTH.md");

    await writeFile(filePath, `# Title\n\n${LONG_LINE}\n`, "utf8");

    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", filePath],
      spawnOptions,
    );

    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain("MD013");
  });

  it("allows markdownlint line length when explicitly selected", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-line-length-rules-"));
    const filePath = join(cwd, "LINE_LENGTH_RULES.md");

    await writeFile(filePath, `# Title\n\n${LONG_LINE}\n`, "utf8");

    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", "--rules", "MD013", filePath],
      spawnOptions,
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MD013");
  });

  it.each(["line_length", "line-length"])(
    "respects the %s alias of MD013 in config",
    async (alias) => {
      const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-line-length-config-"));
      const filePath = join(cwd, "LINE_LENGTH.md");
      const configPath = join(cwd, ".markdownlint.json");

      await writeFile(filePath, `# Title\n\n${LONG_LINE}\n`, "utf8");
      await writeFile(configPath, JSON.stringify({ [alias]: true }, null, 2), "utf8");

      const result = spawnSync(
        "node",
        ["dist/cli/index.js", "check", "--pangu-off", "--config", configPath, filePath],
        spawnOptions,
      );

      expect(result.status).toBe(1);
      expect(result.stdout).toContain("MD013");
    },
  );

  it("applies --disable to markdownlint checks", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-disable-"));
    const filePath = join(cwd, "DISABLE.md");

    await writeFile(filePath, "# Title\n\nLine with trailing space \n", "utf8");

    const baseline = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", filePath],
      spawnOptions,
    );
    expect(baseline.status).toBe(1);
    expect(baseline.stdout).toContain("MD009");

    const withDisable = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--pangu-off", "--disable", "MD009", filePath],
      spawnOptions,
    );

    expect(withDisable.status).toBe(0);
    expect(withDisable.stdout).not.toContain("MD009");
  });

  it("keeps fix --stdin stdout clean from diagnostics", () => {
    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "fix",
        "--stdin",
        "--stdin-filepath",
        "README.md",
        "--markdownlint-off",
      ],
      {
        ...spawnOptions,
        input: "# 歡迎來到MarkdownWorld\n",
      },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("# 歡迎來到 MarkdownWorld\n");
    expect(result.stdout).not.toContain("pangu/spacing");
    expect(result.stderr).toBe("");
  });

  it("keeps technical brackets and emphasis delimiters intact during fix --stdin", () => {
    const input = "# 标题\n\nHTTP (S)和HTTP(S)协议\n\n**原文事实：**团队\n";
    const expected = "# 标题\n\nHTTP (S) 和 HTTP(S) 协议\n\n**原文事实：**团队\n";

    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(expected);
    expect(fix.stderr).toBe("");

    const check = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input: expected },
    );

    expect(check.status).toBe(0);
    expect(check.stdout).toBe("");
  });

  it("does not rewrite URLs in angle autolinks", () => {
    const input = "# 标题\n\n<https://example.com/中文ABC>\n";
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(input);
    expect(result.stderr).toBe("");
  });

  it.each([
    ["bare URLs", "访问https://e.test/path?x=中文ABC\n"],
    ["footnote definitions", "正文[^1]\n\n[^1]: 脚注Footnote文本\n"],
    ["link label syntax", "[**中文ABC**](u)\n"],
    ["image alt syntax", "![中文`ABC`测试](u)\n"],
  ])("leaves %s unchanged", (_label, input) => {
    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "fix",
        "--stdin",
        "--stdin-filepath",
        "README.md",
        "--markdownlint-off",
      ],
      { ...spawnOptions, input },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(input);
    expect(result.stderr).toBe("");
  });

  it("skips block-changing paragraphs and reports the skip", () => {
    const input = "中文ABC\n-中\n";

    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "fix",
        "--stdin",
        "--stdin-filepath",
        "README.md",
        "--markdownlint-off",
      ],
      { ...spawnOptions, input },
    );

    expect(result.stdout).toBe(input);
    // 跳过是提示信息，不算检查失败。
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("pangu/structure-skipped");
  });

  it.each([
    [
      "Latin label",
      "# 标题\n\n中文[English](https://example.com)测试\n",
      "# 标题\n\n中文 [English](https://example.com) 测试\n",
    ],
    [
      "CJK then Latin label",
      "# 标题\n\n中文[中文English](https://example.com)测试\n",
      "# 标题\n\n中文[中文 English](https://example.com) 测试\n",
    ],
    [
      "Latin then CJK label",
      "# 标题\n\n中文[English中文](https://example.com)测试\n",
      "# 标题\n\n中文 [English 中文](https://example.com)测试\n",
    ],
    [
      "CJK wrapped label",
      "# 标题\n\n中文[中文English中文](https://example.com)测试\n",
      "# 标题\n\n中文[中文 English 中文](https://example.com)测试\n",
    ],
  ])("treats square brackets as transparent: %s", (_label, input, expected) => {
    const fix = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "fix",
        "--stdin",
        "--stdin-filepath",
        "README.md",
        "--markdownlint-off",
      ],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(expected);
  });

  it.each([
    [
      "Latin alt",
      "中文![English](u)测试\n",
      "中文 ![English](u) 测试\n",
    ],
    [
      "CJK then Latin alt",
      "中文![中文English](u)测试\n",
      "中文![中文 English](u) 测试\n",
    ],
    [
      "Latin then CJK alt",
      "中文![English中文](u)测试\n",
      "中文 ![English 中文](u)测试\n",
    ],
    [
      "CJK wrapped alt",
      "中文![中文English中文](u)测试\n",
      "中文![中文 English 中文](u)测试\n",
    ],
  ])("treats image brackets as transparent: %s", (_label, input, expected) => {
    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md", "--markdownlint-off"],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(expected);

    const again = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md", "--markdownlint-off"],
      { ...spawnOptions, input: fix.stdout },
    );

    expect(again.stdout).toBe(expected);
  });

  it.each([
    [
      "CJK label",
      "中文[文字][ref]测试\n\n[ref]: https://e.test\n",
      "中文[文字][ref]测试\n\n[ref]: https://e.test\n",
    ],
    [
      "Latin label",
      "中文[English][ref]测试\n\n[ref]: https://e.test\n",
      "中文 [English][ref] 测试\n\n[ref]: https://e.test\n",
    ],
    [
      "CJK then Latin label",
      "中文[中文English][ref]测试\n\n[ref]: https://e.test\n",
      "中文[中文 English][ref] 测试\n\n[ref]: https://e.test\n",
    ],
    [
      "Latin then CJK label",
      "中文[English中文][ref]测试\n\n[ref]: https://e.test\n",
      "中文 [English 中文][ref]测试\n\n[ref]: https://e.test\n",
    ],
  ])("treats reference link brackets as transparent: %s", (_label, input, expected) => {
    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md", "--markdownlint-off"],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(expected);
  });

  it("still spaces CJK and Latin text inside an inline link label", () => {
    const input = "# 标题\n\n中文[中文English](https://example.com)测试\n";
    const expected = "# 标题\n\n中文[中文 English](https://example.com) 测试\n";

    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(expected);
    expect(fix.stderr).toBe("");

    const check = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input: fix.stdout },
    );

    expect(check.status).toBe(0);
    expect(check.stdout).toBe("");
    expect(check.stderr).toBe("");
  });

  it("preserves quotes around inline links and is idempotent", () => {
    const input = "# 标题\n\n前面“[English](https://example.com)”后面\n";
    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input },
    );

    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe(input);
    expect(fix.stderr).toBe("");

    const check = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--stdin", "--stdin-filepath", "README.md"],
      { ...spawnOptions, input: fix.stdout },
    );

    expect(check.status).toBe(0);
    expect(check.stdout).toBe("");
    expect(check.stderr).toBe("");
  });

  it("processes nested image alt text without touching embedded HTML", () => {
    const input = [
      "# 标题",
      "",
      "![图片[AltText]文本](u)",
      "",
      '![x<span data-x="中文ABC">y</span>](u)',
      "",
    ].join("\n");
    const expected = [
      "# 标题",
      "",
      "![图片 [AltText] 文本](u)",
      "",
      '![x<span data-x="中文ABC">y</span>](u)',
      "",
    ].join("\n");
    const result = spawnSync(
      "node",
      [
        "dist/cli/index.js",
        "fix",
        "--stdin",
        "--stdin-filepath",
        "README.md",
        "--markdownlint-off",
      ],
      { ...spawnOptions, input },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(expected);
    expect(result.stderr).toBe("");
  });

  it("preserves HTML entities and escaped punctuation without corrupting them", () => {
    const input = "# 标题\n\n中文&amp;ABC\n\n中文\\|English\n";
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md"],
      {
        ...spawnOptions,
        input,
      },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(input);
    expect(result.stderr).toBe("");
  });

  it("writes the file when only unfixable diagnostics remain", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-partial-"));
    const filePath = join(cwd, "PARTIAL.md");
    const original = "textREADME文本 \n";

    await writeFile(filePath, original, "utf8");

    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--pangu-off", filePath],
      spawnOptions,
    );

    // MD041 无法自动修复，属于需要人工处理的问题，不该阻止
    // 同文件里 MD009 已经完成的修复写回。
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MD041");
    expect(await readFile(filePath, "utf8")).toBe("textREADME文本\n");
  });

  it.skipIf(process.platform === "win32")(
    "preserves the original file when a write is interrupted",
    async () => {
      const cwd = await mkdtemp(join(tmpdir(), "markdownlint-pangu-cli-write-failure-"));
      const filePath = join(cwd, "WRITE_FAILURE.md");
      const original = "中文ABC\n".repeat(2_000);

      await writeFile(filePath, original, "utf8");

      const result = spawnSync(
        "sh",
        [
          "-c",
          `ulimit -f 1; exec node ${JSON.stringify(join(process.cwd(), "dist/cli/index.js"))} fix --markdownlint-off ${JSON.stringify(filePath)}`,
        ],
        spawnOptions,
      );

      expect(result.status).toBe(1);
      expect(await readFile(filePath, "utf8")).toBe(original);
      expect((await readdir(cwd)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
    },
  );

  it("returns 2 when no files match the pattern", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "no-such-dir/**/*.md"],
      spawnOptions,
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("No files matched the provided patterns.");
  });

  it("returns 2 when --stdin is missing --stdin-filepath", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--stdin"],
      { ...spawnOptions, input: "text\n" },
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--stdin requires --stdin-filepath");
  });

  it("returns 2 when an input path is empty", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", ""],
      spawnOptions,
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Input paths must not be empty.");
  });

  it("returns 2 when paths are passed together with --stdin", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--stdin", "--stdin-filepath", "a.md", "extra.md"],
      { ...spawnOptions, input: "text\n" },
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Do not pass file paths when using --stdin.");
  });

  it("returns 1 for a commander parse error such as an unknown option", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--bogus", "README.md"],
      spawnOptions,
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unknown option");
  });

  it("returns 1 for an invalid --format value", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "check", "--format", "xml", "README.md"],
      spawnOptions,
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--format");
  });

  it("returns 1 from fix --stdin when diagnostics remain", () => {
    const result = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "a.md", "--pangu-off"],
      { ...spawnOptions, input: "textREADME文本\n" },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("textREADME文本\n");
    expect(result.stderr).toContain("MD041");
  });
});

describe("spacing regression matrix", () => {
  const cases: Array<[string, string, string]> = [
    ["inline link untouched", "中文[文字](u)测试", "中文[文字](u)测试"],
    ["strong markers untouched", "中文**ABC**测试", "中文**ABC**测试"],
    ["emphasis markers untouched", "中文*ABC*测试", "中文*ABC*测试"],
    ["literal double asterisk untouched", "**原文事实：**团队", "**原文事实：**团队"],
    ["slash kept compact", "这是A/B测试", "这是 A/B 测试"],
    ["compact paren kept compact", "HTTP(S)协议", "HTTP(S) 协议"],
    ["paired quotes untouched", "前面“quoted”后面", "前面“quoted”后面"],
    ["ampersand kept compact", "R&B音乐", "R&B 音乐"],
    ["CJK ampersand still spaced", "中文&文字", "中文 & 文字"],
    ["nested paren interior untouched", "中文(A(B)C)文字", "中文 (A(B)C) 文字"],
    ["nested paren group", "A(B(C))测试", "A(B(C)) 测试"],
    ["paren then Latin still spaced", "HTTP(S)API测试", "HTTP(S) API 测试"],
    ["cjk slash kept", "和/或", "和/或"],
    ["em dash untouched", "三件事——公平", "三件事——公平"],
    ["ellipsis untouched", "等等……然后", "等等……然后"],
    ["em dash mixed", "中文——ABC", "中文——ABC"],
    ["em dash with spaces kept", "三件事 —— 公平", "三件事 —— 公平"],
    ["multiple em dashes", "甲——乙和丙——丁", "甲——乙和丙——丁"],
    ["single em dash", "甲—乙", "甲—乙"],
    ["single em dash plus latin", "中文—ABC", "中文—ABC"],
    ["triple em dash", "甲———乙", "甲———乙"],
    ["mixed dash lengths", "甲——乙和丙—丁", "甲——乙和丙—丁"],
    ["dash and ellipsis mixed", "甲……乙—丙", "甲……乙—丙"],
  ];

  it.each(cases)("%s", (_label, input, expected) => {
    const fix = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md", "--markdownlint-off"],
      { ...spawnOptions, input },
    );

    expect(fix.stdout).toBe(expected);

    const second = spawnSync(
      "node",
      ["dist/cli/index.js", "fix", "--stdin", "--stdin-filepath", "README.md", "--markdownlint-off"],
      { ...spawnOptions, input: fix.stdout },
    );

    expect(second.stdout).toBe(fix.stdout);
  });
});

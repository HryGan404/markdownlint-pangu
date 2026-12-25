# markdownlint-pangu

CLI wrapper that combines markdownlint with pangu spacing for Markdown.

Check Markdown conventions and spacing between Chinese and Latin text in
one pass. Use `check` in CI and `fix` to edit files locally.

## Table of Contents

- [Install](#install)
- [Usage](#usage)
- [Configuration](#configuration)
- [Spacing behavior](#spacing-behavior)
- [Exit status](#exit-status)
- [Development](#development)
- [Credits](#credits)
- [Contributing](#contributing)
- [License](#license)

## Install

### Dependencies

Use Node.js 22 or later and npm.

```sh
npm install -g markdownlint-pangu
markdownlint-pangu --help
```

For a single run, use `npx markdownlint-pangu check README.md`.

## Usage

### CLI

Quote globs so the CLI receives the full pattern. Review the diff after
running `fix`, which can write changes even when the exit status is nonzero.

```sh
markdownlint-pangu check "docs/**/*.md"
markdownlint-pangu check README.md --format json
markdownlint-pangu fix README.md
markdownlint-pangu fix README.md --markdownlint-off
markdownlint-pangu check README.md --pangu-off --disable MD024
```

Supply a filename with standard input and omit positional paths.

```sh
printf '# 使用Git\n' | markdownlint-pangu fix --stdin --stdin-filepath example.md
```

The corrected document (`# 使用 Git`) goes to stdout. Diagnostics for
`fix --stdin` go to stderr so they stay out of the document.

| Option | Effect |
| --- | --- |
| `--config <path>` | Read markdownlint rules from a JSON file. |
| `--pangu-config <path>` | Read spacing settings from a separate JSON file. |
| `--enable <items>` or `--rules <items>` | Enable comma-separated rules without disabling others. |
| `--disable <items>` | Disable rules after processing the enable list. |
| `--pangu-off` | Skip spacing checks and fixes. |
| `--markdownlint-off` | Skip Markdown lint checks and fixes. |
| `--format text` or `--format json` | Print text (default) or a JSON array of diagnostics. |
| `--quiet` | Suppress diagnostics. |
| `--stdin` | Read a single document from standard input. |
| `--stdin-filepath <path>` | Set the path used for diagnostics and rule matching. |

## Configuration

The CLI looks in the working directory for `.markdownlint.json` and
`.markdownlint-pangu.json`. It does not search parent directories.
Explicit paths override discovery.

Line length (`MD013`) is disabled by default. To set a 100-character
limit, put this in `.markdownlint.json`.

```json
{
  "MD013": { "line_length": 100 }
}
```

Spacing is enabled by default. To disable it in a project, put this in
`.markdownlint-pangu.json`.

```json
{
  "pangu": { "enabled": false }
}
```

## Spacing behavior

The spacing pass processes prose in headings, paragraphs, lists, quotes,
table cells, link labels and image alt text. It protects code, URLs, link
destinations, HTML regions, YAML front matter, math, reference definitions
and footnote definitions. These protections apply to the spacing pass.
Markdownlint rules can still report issues in those regions.

| Input | Output |
| --- | --- |
| `这是A/B测试` | `这是 A/B 测试` |
| `HTTP(S)协议` | `HTTP (S) 协议` |
| `中文(A(B)C)文字` | `中文 (A (B) C) 文字` |
| `R&B音乐` | `R&B 音乐` |
| `中文&文字` | `中文 & 文字` |
| `三件事——公平` | `三件事——公平` |
| `等等……然后` | `等等…… 然后` |
| `中文( ABC )测试` | `中文 ( ABC ) 测试` |
| `中文[Git](u)指南` | `中文 [Git](u) 指南` |

Plain prose uses the output of `pangu.spaceText` directly, including
changes to existing whitespace. Link labels and image descriptions share
spacing context with adjacent prose. Spaces at their edges go outside the
markup. Shortcut and collapsed references keep their original lookup keys.

Review the diff before committing. Spacing can change the meaning of
Markdown. For example, `-中` can become a list item (`- 中`), and
`中文&amp;ABC` can become `中文 & amp;ABC`. The formatter no longer
rejects changes that alter the parsed document structure.

## Exit status

- `0` indicates no remaining errors. Informational diagnostics are allowed.
- `1` indicates a remaining error, configuration or runtime failure, or a
  parser error such as an unknown option or invalid format.
- `2` indicates invalid input combinations such as missing paths or
  `--stdin` without `--stdin-filepath`.

File mode writes fixes when no automatically fixable diagnostics remain
for that file. An unfixable issue such as an empty link can still cause
exit status `1` after other changes have been saved.

## Development

```sh
npm ci
npm test
node dist/cli/index.js check README.md
```

`npm test` builds the TypeScript sources and runs Vitest. Use `npm run build`
to rebuild the CLI alone.

## Credits

The CLI uses [markdownlint](https://github.com/DavidAnson/markdownlint)
and [pangu.js](https://github.com/vinta/pangu.js).

## Contributing

Use [GitHub Issues](https://github.com/HryGan404/markdownlint-pangu/issues) for questions and bug reports.
Pull requests are welcome. Please include a minimal input, expected output and a regression test for behavior changes.

## License

[MIT](LICENSE) © 2026 HryGan404.

# markdownlint-pangu

`markdownlint-pangu` 是一个 Markdown 命令行工具。它把两件事放到同一个 CLI 里：

- 用 `markdownlint` 检查常见 Markdown 格式问题
- 用 `pangu` 检查和修复中英文之间缺少空格的问题

它会尽量只修改普通正文，并保护 Markdown 语法与技术标识符不被拆开。

## 安装

全局安装：

```bash
npm install -g markdownlint-pangu
```

安装后运行：

```bash
markdownlint-pangu --help
```

也可以不安装，直接用 `npx`：

```bash
npx markdownlint-pangu check README.md
```

## 快速开始

检查 Markdown 文件：

```bash
markdownlint-pangu check README.md
markdownlint-pangu check "docs/**/*.md"
```

修复 Markdown 文件：

```bash
markdownlint-pangu fix README.md
markdownlint-pangu fix "docs/**/*.md"
```

`fix` 会先尝试修复，然后重新检查。只要重新检查后**没有残留可自动修复的诊断**，就写回文件；无法自动修复的问题（如缺少一级标题）和 `info` 级别提示只在诊断里报告，不会阻止写回。普通文件写回使用同目录临时文件和原子替换；对符号链接会更新真实目标并保留链接本身；对硬链接会原地更新共享 inode，使所有硬链接保持一致。

## 常用命令

输出 JSON 诊断：

```bash
markdownlint-pangu check --format json README.md
```

只检查中英文空格，不运行 `markdownlint`：

```bash
markdownlint-pangu check --markdownlint-off README.md
```

只运行 `markdownlint`，不检查中英文空格：

```bash
markdownlint-pangu check --pangu-off README.md
```

从标准输入检查：

```bash
cat README.md | markdownlint-pangu check --stdin --stdin-filepath README.md
```

从标准输入修复：

```bash
cat README.md | markdownlint-pangu fix --stdin --stdin-filepath README.md > fixed.md
```

`--stdin-filepath` 是必需的，用于诊断定位和规则匹配。

## markdownlint 规则

默认情况下，工具会读取当前目录下的 `.markdownlint.json`。也可以手动指定：

```bash
markdownlint-pangu check --config path/to/.markdownlint.json README.md
```

本工具默认关闭 `MD013/line-length`（行长度限制），因为按字符宽度衡量中文行并不合理。

需要启用时，在 `.markdownlint.json` 里配置 `MD013`，或用 `--enable`：

```bash
markdownlint-pangu check --pangu-off --enable MD013 README.md
```

额外启用指定规则（叠加，不影响其他规则）：

```bash
markdownlint-pangu check --pangu-off --enable MD041,MD009 README.md
```

禁用指定规则：

```bash
markdownlint-pangu check --pangu-off --disable MD009 README.md
```

`--enable` 和 `--disable` 都使用逗号分隔。`--enable` 与 markdownlint-cli 的同名选项一致：只打开指定规则，不会关闭其他规则；用户在配置里显式写下的 `false` 仍然优先。`--rules` 是 `--enable` 的别名。

## pangu 空格检查

pangu 功能默认开启，用于检查和修复中英文之间缺少空格，例如：

```markdown
这是README文件
```

会被修复为：

```markdown
这是 README 文件
```

默认会处理这些 Markdown 文本区域中的普通文字：

- 段落
- 标题
- 列表项
- 引用块
- 表格单元格文本
- 链接文本（`[文字](url)` 的内容部分）
- 图片 alt 文本

链接（含引用式 `[文字][ref]`）与图片的方括号（`[`、`]`，以及图片的 `!`）对排版是透明的：不把括号本身当作中英文边界，而是由括号内外的实际文字决定要不要空格。因此 `中文[English](u)测试` 会变成 `中文 [English](u) 测试`，而 `中文[文字](u)测试` 保持不变。

默认不会处理这些区域：

- fenced code block、inline code
- URL / link destination，包括裸 URL、`www.` URL 和自动链接
- HTML（含行内标签之间的文本）
- front matter（目前仅识别 YAML `---`）
- math block / inline math
- definition / footnote 定义块（如 `[ref]: url`、`[^1]: ...`）

如果补入空格会改变 Markdown AST 结构，**只有出问题的那个块会被跳过**，同文件其他段落照常修复。被跳过的块会产生一条 `pangu/structure-skipped` 诊断，级别为提示（`info`）：它会照常打印，但不会让命令失败，也不会阻止 `fix` 写回文件。

此外，工具会保留这些技术写法不被拆开：

- 斜杠：`这是A/B测试` → `这是 A/B 测试`，`和/或` 保持 `和/或`
- 字母或数字夹住的紧凑括号：`HTTP(S)协议` → `HTTP(S) 协议`
- 半角括号组内部不插空格：`中文(A(B)C)文字` → `中文 (A(B)C) 文字`；组外的 `HTTP(S)API测试` 仍是 `HTTP(S) API 测试`
- `&` 两侧是 ASCII 字母数字：`R&B音乐` → `R&B 音乐`；`中文&文字` → `中文 & 文字`
- 未转义的 `**` 在中文或全角标点前的字面边界
- 中文成对标点外侧原本的空格：`前面“quoted”后面` 保持原样
- 破折号与省略号两侧不补空格：`三件事——公平`、`等等……然后` 保持原样，单个 `—`（`甲—乙`）和连用的 `———` 同理

### pangu 配置

默认会读取当前目录下的 `.markdownlint-pangu.json`。也可以手动指定：

```bash
markdownlint-pangu check --pangu-config path/to/.markdownlint-pangu.json README.md
```

配置示例：

```json
{
  "pangu": {
    "enabled": true
  }
}
```

- `enabled: false`：关闭 pangu 空格检查和修复

配置字段会进行结构校验；`enabled` 必须是布尔值。

## 相对上游的默认差异

### markdownlint

- 自动读取当前目录下的 `.markdownlint.json`。上游库不查找配置文件，需调用方传入。本工具只识别这一个文件名，不向上级目录搜索，也不读取 `.markdownlint.jsonc` / `.markdownlint.yaml` / `package.json`。`--config` 当前也只接受 JSON。
- 默认关闭 `MD013` / `line-length`。用户配置里写了该规则时以用户为准。
- 新增 `--enable`（别名 `--rules`）与 `--disable`：前者叠加启用、不关闭其他规则，后者在其之后叠加 `false`。
- 其余规则的触发条件与上游一致。

### pangu

- 默认开启，并可通过 `--pangu-off` 或 `.markdownlint-pangu.json` 的 `pangu.enabled: false` 关闭。
- 只把「安全文本区域」交给 pangu，并对结果做语法保护与结构校验，细节见上文「pangu 空格检查」。
- 结构校验按块进行：一段有风险不会拖累其他段落。

## CLI 选项

`check` 和 `fix` 共享这些选项：

- `--config <path>`：指定 `markdownlint` 配置文件路径
- `--pangu-config <path>`：指定 `.markdownlint-pangu.json` 路径
- `--format <text|json>`：诊断输出格式，默认 `text`
- `--pangu-off`：关闭 pangu 空格检查或修复
- `--markdownlint-off`：关闭 markdownlint 检查或修复
- `--quiet`：不输出诊断信息
- `--stdin`：从标准输入读取 Markdown
- `--stdin-filepath <path>`：stdin 模式下用于诊断定位与规则匹配的路径
- `--enable <items>`：额外启用指定 markdownlint 规则，逗号分隔（`--rules` 是别名）
- `--disable <items>`：禁用指定 markdownlint 规则，逗号分隔

查看完整帮助：

```bash
markdownlint-pangu --help
markdownlint-pangu check --help
markdownlint-pangu fix --help
```

## 输出与退出码

- `0`：没有 `error` 级别的剩余诊断（只有 `info` 级别的提示也算通过）
- `1`：存在 `error` 级别的诊断，或配置加载 / 运行过程出错；commander 的命令行解析错误（未知选项、非法 `--format` 值等）也返回 `1`
- `2`：工具自身的参数校验错误（如未提供输入路径、空字符串路径、`--stdin` 缺少 `--stdin-filepath`、stdin 模式下同时传入路径）

补充说明：

- `fix --stdin` 的 stdout 只输出修复后的正文
- `fix --stdin` 的诊断信息输出到 stderr；仍有 `error` 级别诊断时退出码同样是 `1`
- `fix` 写回文件的条件是「修复后没有残留可自动修复的诊断」。无法自动修复的问题（如空链接 `MD042`、缺少一级标题 `MD041`）和 `info` 级别提示（如被跳过的块）都不会阻止写回，同文件其余修复照常落盘
- `--format json` 会输出统一诊断模型的 JSON 数组

## 从源码开发

```bash
git clone https://github.com/HryGan404/markdownlint-pangu.git
cd markdownlint-pangu
npm install
npm run build
npm run test
```

本项目基于：

- `markdownlint`：[https://github.com/DavidAnson/markdownlint](https://github.com/DavidAnson/markdownlint)
- `pangu.js`：[https://github.com/vinta/pangu.js](https://github.com/vinta/pangu.js)

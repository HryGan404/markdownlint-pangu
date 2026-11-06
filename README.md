# markdownlint-pangu

`markdownlint-pangu` 是一个 Markdown 命令行工具。它把两件事放到同一个 CLI 里：

- 用 `markdownlint` 检查常见 Markdown 格式问题
- 用 `pangu` 检查和修复中英文之间缺少空格的问题

当前处于消融状态：pangu 层直接调用 `pangu.spacingText()`，不划分安全区域，也不做语法保护与结构校验。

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

`fix` 会先尝试修复，然后重新检查。只有重新检查没有剩余诊断时，才会写回文件；如果仍有问题，会报告诊断，不写入部分修复结果。普通文件写回使用同目录临时文件和原子替换；对符号链接会更新真实目标并保留链接本身；对硬链接会原地更新共享 inode，使所有硬链接保持一致。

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

`MD013/line-length` 默认开启，与上游一致。要关闭它，可在 `.markdownlint.json` 里配置 `MD013: false`，或用 `--disable`：

```bash
markdownlint-pangu check --pangu-off --disable MD013 README.md
```

只启用指定 markdownlint 规则：

```bash
markdownlint-pangu check --pangu-off --rules MD041,MD009 README.md
```

禁用指定 markdownlint 规则：

```bash
markdownlint-pangu check --pangu-off --disable MD009 README.md
```

`--rules` 和 `--disable` 都使用逗号分隔，写在同一个参数里。

## pangu 空格检查

pangu 功能默认开启，用于检查和修复中英文之间缺少空格，例如：

```markdown
这是README文件
```

会被修复为：

```markdown
这是 README 文件
```

整篇文档会作为一个整体交给 `pangu.spacingText()`，与上游行为一致：

- 不区分段落、标题、代码块、HTML、数学公式等结构
- 不会跳过链接地址、图片 alt、front matter 或脚注定义
- 不保留 `/`、紧凑括号、`**`、中文成对标点外侧的原始状态
- 不校验修复前后的 Markdown AST 是否等价

上游 pangu 自身会跳过围栏代码块，这一点保持不变。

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

当前处于消融状态：所有保护层都已移除，pangu 与 markdownlint 都按原生行为运行。

### markdownlint

- 自动读取当前目录下的 `.markdownlint.json`。上游库不查找配置文件，需调用方传入。本工具只识别这一个文件名，不向上级目录搜索，也不读取 `.markdownlint.jsonc` / `.markdownlint.yaml` / `package.json`。`--config` 当前也只接受 JSON。
- 新增 `--rules` 与 `--disable`：`--rules` 只启用指定规则，`--disable` 在其之后叠加 `false`，优先级更高。
- 其余规则开关、触发条件与上游一致，`MD013` 默认开启。

### pangu

- 默认开启，并可通过 `--pangu-off` 或 `.markdownlint-pangu.json` 的 `pangu.enabled: false` 关闭。
- 直接把整篇文档交给 `pangu.spacingText()`，与上游输出一致：不做区域划分、不做语法保护、不做结构校验，也不支持忽略机制。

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
- `--rules <items>`：仅启用指定 markdownlint 规则，逗号分隔
- `--disable <items>`：禁用指定 markdownlint 规则，逗号分隔

查看完整帮助：

```bash
markdownlint-pangu --help
markdownlint-pangu check --help
markdownlint-pangu fix --help
```

## 输出与退出码

- `0`：没有剩余诊断
- `1`：存在诊断，或配置加载 / 运行过程出错；commander 的命令行解析错误（未知选项、非法 `--format` 值等）也返回 `1`
- `2`：工具自身的参数校验错误（如未提供输入路径、空字符串路径、`--stdin` 缺少 `--stdin-filepath`、stdin 模式下同时传入路径）

补充说明：

- `fix --stdin` 的 stdout 只输出修复后的正文
- `fix --stdin` 的诊断信息输出到 stderr；仍有剩余诊断时退出码同样是 `1`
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

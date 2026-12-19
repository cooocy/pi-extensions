<p align="center">
  <img src="pi-guga/art/loops/coding.svg" width="112" alt="正在写代码的咕嘎">
  <img src="pi-catin-memory/assets/catin.svg" width="130" alt="抱着笔记本的 Catin">
</p>

<h1 align="center">Pi Extensions</h1>

<p align="center">咕嘎陪你写代码，Catin 记住项目习惯，Codex 额度随时可查。</p>

<p align="center">
  <a href="https://github.com/cooocy/pi-extensions/stargazers"><img src="https://img.shields.io/github/stars/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=e6a23c" alt="GitHub Stars"></a>
  <a href="https://github.com/cooocy/pi-extensions/commits"><img src="https://img.shields.io/github/last-commit/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=16877c" alt="GitHub Last commit"></a>
  <a href="https://github.com/cooocy/pi-extensions/issues"><img src="https://img.shields.io/github/issues/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=576bc1" alt="GitHub Open issues"></a>
</p>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

给 [Pi](https://pi.dev) 挑一个扩展，或[安装整套扩展](#快速开始)。依赖由 Pi 提供，无需编译或运行 `npm install`。

| 你想做什么？ | 从这里开始 |
| --- | --- |
| 一眼看出 Pi 在读文件、写代码，还是等你确认 | [Pi Guga](#pi-guga) |
| 换个会话也能记住项目约定 | [Catin Memory](#catin-memory) |
| 在 Pi 里查看 5 小时和 7 天的剩余额度 | [Codex Usage](#codex-usage) |
| 查看已注册的工具、给提交加署名，或高亮关键词 | [更多扩展](#更多扩展) |

## 快速开始

先安装 [Pi](https://pi.dev)，再克隆仓库：

```sh
git clone https://github.com/cooocy/pi-extensions.git
cd pi-extensions
```

**只试一个会话。** 任选一条命令启动 Pi，不改全局配置。已安装该扩展时不要重复加载。

```sh
pi -e ./pi-guga/index.ts
pi -e ./pi-catin-memory/catin-memory.ts
pi -e ./codex-usage.ts
```

**安装默认的五个扩展**需要 Bash 4 或更高版本。如果已通过 npm 安装 Catin，请先[跳过它的软链](#配置与卸载)，避免重复加载。

```sh
./setup.sh
```

启动 Pi，或在已有会话中执行 `/reload`，再用 `/resources` 查看已加载的资源。安装脚本创建的是绝对路径软链，请保留仓库目录。

## Pi Guga

让 Pi 读一下这份 README，看看输入框上方的咕嘎翻开书。轮到你确认时，小企鹅也会停下来等你。

| 读文件 | 搜索 | 等你确认 | 庆祝 |
| :---: | :---: | :---: | :---: |
| ![reading](pi-guga/art/loops/reading.svg) | ![searching](pi-guga/art/loops/searching.svg) | ![waiting](pi-guga/art/loops/waiting.svg) | ![success](pi-guga/art/loops/success.svg) |

请使用支持 Kitty 图片协议的交互式终端，例如 Ghostty。咕嘎根据本地事件切换动作，不读取提示词或工具参数。完成舞表示回复正常结束，不代表测试通过。

编辑 `~/.pi/agent/pi-guga.json` 可调整位置、动画速度和待机动作，执行 `/reload` 生效。[配置模板](pi-guga/config.example.json) · [动作与点击互动指南](pi-guga/README.md)

## Catin Memory

把项目约定告诉 Pi，下次**从同一目录**启动新会话时就能接着问。

> **今天：** 记住，这个项目用 pnpm，和 CI 保持一致。
>
> **下次开会话：** 这个项目用哪个包管理器？为什么？

只安装 Catin 无需克隆仓库：

```sh
pi install npm:@cooocy/pi-catin-memory
```

安装后执行 `/reload`。npm 和安装脚本二选一即可。

**哪些内容会发给模型？** 记忆默认以 Markdown 文件保存在本机的 `~/.pi/agent/pi-catin-memories/` 下。索引按启动目录划分，不按 Git 仓库划分。目录编码可能碰撞，不能用作安全隔离。

模型会收到索引（类型、名称和摘要），并可按需读取全文。请勿保存敏感信息。同名保存会整条替换。只有明确要求遗忘时才应删除，这是提示词约束，没有二次确认。删除记忆不会清除历史对话。

[存储、工具与隐私说明](pi-catin-memory/README.zh-CN.md)

## Codex Usage

用 `/login` 登录 OpenAI Codex，再运行 [`/codex-usage`](codex-usage.ts)，查看剩余额度、重置时间和可用重置次数。

**查询不会消耗重置次数。** 按 `r` 发起重置，按 `y` 确认，发送前可按 Esc 或 `n` 取消。非终端界面只支持查询。

<details>
<summary>浮层操作、凭证与重置风险</summary>

用 ↑/↓ 或 PgUp/PgDn 滚动，按 Esc、Enter 或 `q` 关闭。

命令从 `~/.pi/agent/auth.json` 读取现有 OAuth access token 和账户 ID，并发送到 `https://chatgpt.com/backend-api/wham/usage`；不会自动刷新凭证，过期后需重新登录。响应格式依赖该外部接口。

重置成功会消耗一次重置机会。扩展向 `https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume` 发送 POST 请求，显示结果后重新查询额度。请求在 15 秒后超时；按 Esc 可以停止等待，但不能撤销服务端已处理的重置。如果结果不确定，请关闭浮层并重新运行 `/codex-usage`，确认当前额度和剩余重置次数后再试。

</details>

## 更多扩展

| 扩展 | 用法 |
| --- | --- |
| [Show Resources](show-resources.ts) | 用 `/resources` 浏览已注册的参数、命令、工具和技能。 |
| [Git Trailer](git-trailer.ts) | 通过 Pi 的 Bash 工具提交时，自动追加 `Assisted-by: Pi / <modelName>`。 |
| [Rainbow Editor](rainbow-editor.ts) | 在输入框中高亮正则匹配项。因会替换 `pi-open-tui` 的编辑器，**默认不安装**。 |

## 配置与卸载

编辑 [setup.sh](setup.sh) 的 `INSTALL` 表，重新运行 `./setup.sh`，再执行 `/reload`。脚本只处理表中列出的条目。

- **卸载软链扩展：** 把对应的 `symlink` 改为 `skip`，例如 `[pi-catin-memory]=skip`。脚本只移除指向当前仓库的对应软链，保留记忆文件和已复制的配置。
- **移动仓库：** 重新运行脚本，刷新 `~/.pi/agent/extensions/` 下的软链。脚本会替换目标不符的软链，把同名真实文件或目录备份为 `<name>.bak.<时间戳>`，不会覆盖已有的咕嘎配置。

<details>
<summary>为什么默认不安装 Rainbow Editor？如何试用？</summary>

Pi 同时只能有一个活动编辑器。后加载 Rainbow Editor 会失去 `pi-open-tui` 的圆角边框、光标样式和滚动设置；先加载则看不到高亮。嵌套两个编辑器会破坏 Ctrl+D、命令补全和输入颜色。

在仓库根目录运行以下命令，再在 Pi 里执行 `/reload`：

```sh
pi install "$PWD/rainbow-editor.ts"
```

默认匹配 `ultrathink`。如需自定义，将 [rainbow-editor.json](rainbow-editor.json) 复制到 `~/.pi/agent/`。卸载时在同一目录运行 `pi remove "$PWD/rainbow-editor.ts"`，如曾复制配置，可一并移除。

</details>

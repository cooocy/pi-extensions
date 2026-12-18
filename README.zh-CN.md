# pi-extensions

个人的 [pi](https://github.com/earendil-works/pi-coding-agent) agent 扩展集合。`setup.sh` 按其 `INSTALL` 表安装各条目（大部分软链到 `~/.pi/agent/extensions/`）；pi 在启动时（或 `/reload` 后）自动加载。

## 内容

| 条目 | 类型 | 作用 |
| --- | --- | --- |
| `codex-usage.ts` | 扩展 | `/codex-usage` 命令——在可滚动浮层中展示 Codex 订阅的 5 小时、7 天窗口剩余额度、重置时间及可用重置次数，也可消耗一次重置机会来重置额度。 |
| `git-trailer.ts` | 扩展 | 拦截 `bash` 工具调用，在 `git commit` 的 message 底部自动追加 `Assisted-by: Pi / <modelName>` trailer。通过 `tool_call` 事件钩子实现。 |
| [`pi-catin-memory/`](#pi-catin-memory) | 扩展 | 按启动目录保存跨会话 Markdown 记忆，支持批量读取、整条替换和按名称删除。 |
| [`pi-guga/`](pi-guga/README.md) | 扩展 | 输入框上方的像素企鹅会随工具调用、等待确认和任务完成切换动作。需要支持 Kitty 图片协议的终端（如 Ghostty）。修改 `~/.pi/agent/pi-guga.json` 后用 `/reload` 生效。 |
| `show-resources.ts` | 扩展 | `/resources` 命令——以渲染后的 markdown 表格列出所有扩展注册的 flag / command / tool / skill，在 overlay 浮层中展示，带 `customMessageBg` 底色。 |
| `show-prompt.ts` | 扩展 | `/show-prompt` 命令——展示实际发给模型的完整系统提示词：优先取自 `before_provider_request` 的真实请求载荷（取不到时回退到 turn 开始时的快照、或首轮 LLM 调用前的实时状态），在可滚动的 markdown 浮层中查看，`y` 复制原文，并检查 pi-memory 块是否真的被注入；`/show-prompt tools` 展示捕获到的请求里的 `tools` 数组。两者均使用内存快照，不写入转储文件。 |
| `rainbow-editor.ts` | 扩展（未安装） | 给输入框里匹配到的正则加彩虹流光高亮，正则来自 `rainbow-editor.json`。为何没装见下方[为什么 rainbow-editor 没装](#为什么-rainbow-editor-没装)。 |

## 前置要求

- 已安装 pi（`@earendil-works/pi-coding-agent`）。扩展使用 pi 提供的依赖，无需在仓库内安装 npm 包。

## 安装

任意位置 clone，然后运行 setup 脚本把扩展软链到 `~/.pi/agent/extensions/`：

```bash
git clone git@github.com:cooocy/pi-extensions.git ~/firelink/pi-extensions
cd ~/firelink/pi-extensions
./setup.sh
```

然后在 pi 中：

```
/reload
```

`setup.sh` 是幂等的——重复运行只会补齐缺失或过期的软链。如果目标路径已存在真实文件或目录（例如之前的非软链安装），会在创建软链前备份为 `<name>.bak.<时间戳>`，不会破坏性覆盖。

## pi-catin-memory

默认安装。运行 `./setup.sh` 并在 pi 中执行 `/reload` 后，可以说「记住：这个项目的评审意见先列风险，再给建议」。下次从同一目录启动 pi 时，问「这个项目的评审意见应该怎么写？」。

- 模型可按需调用 `memory_save` 新增或整条替换同名记忆，用 `memory_read` 批量读取全文。只有明确要求遗忘时才应调用 `memory_delete`；这是提示词约束，删除前不会再次确认，也不会清除历史对话。
- 每条记忆对应一个 Markdown 文件，默认保存在 `~/.pi/agent/pi-catin-memories/<编码后的启动目录>/`。存储根目录跟随 `PI_CODING_AGENT_DIR`。子目录单独存储，不向上查找 Git 根目录。路径编码可能碰撞，不能用作安全隔离。
- 非空索引会把类型、名称和摘要发给模型，不含正文。请勿保存敏感信息。保存或删除后，索引在下一次请求时刷新；手动修改文件后可用 `/reload` 刷新。用 `/show-prompt` 查看 `catin_memory` 规则和非空时的 `catin_memory_index`。

如不想启用，把 `setup.sh` 中的 `[pi-catin-memory]=symlink` 改为 `[pi-catin-memory]=skip`，重新运行脚本并执行 `/reload`。这只会移除指向本仓库的扩展软链，保留记忆文件。

## 查询 Codex 额度

安装并 `/reload` 后，在 pi 中运行 `/codex-usage`。使用前需通过 `/login` 登录 OpenAI Codex。命令从 `~/.pi/agent/auth.json` 读取现有 OAuth access token 和账户 ID，并发送到 `https://chatgpt.com/backend-api/wham/usage`；不会自动刷新凭证，过期后需重新登录。响应格式依赖该外部接口。

在终端浮层中，用 ↑/↓ 或 PgUp/PgDn 滚动，按 Esc、Enter 或 `q` 关闭。按 `r` 发起额度重置，按 `y` 确认发送，或在发送前按 Esc / `n` 取消。非终端界面只支持查询。

重置成功会消耗一次重置机会。扩展向 `https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume` 发送 POST 请求，显示结果后重新查询额度。请求在 15 秒后超时；按 Esc 可以停止等待，但不能撤销服务端已处理的重置。如果结果不确定，请关闭浮层并重新运行 `/codex-usage`，确认当前额度和剩余重置次数后再试。

## 工作原理

- `setup.sh` 由脚本顶部的一张 `INSTALL` 表驱动，把每个 repo 条目映射到一种安装方式：`symlink`（软链到 `~/.pi/agent/extensions/`）、`pi-install`（经 `pi install` 注册进 `settings.json` 的 `packages`，从而排在 pi-open-tui 之后加载）、`copy`（复制到 `~/.pi/agent/`，可用 `copy:文件名` 指定目标名称，已有配置不覆盖）、`skip`（留在 repo、不安装）。要装新扩展就加一行；要停装某个就设为 `skip`。没有对 repo 的自动扫描。
- pi 会加载 `~/.pi/agent/extensions/` 下的独立 `.ts` 文件和目录扩展。`pi-catin-memory/package.json` 通过 `pi.extensions` 指定 `./index.ts` 为入口。

## 为什么 rainbow-editor 没装

`rainbow-editor.ts` 放在本 repo 里（输入框正则高亮，可配置），但 **`setup.sh` 不会安装它**，原因有二：

1. **和 `pi-open-tui` 冲突。** 两者都用 `ctx.ui.setEditorComponent` 替换输入框编辑器——只能后加载的那个生效。`pi-open-tui` 是 npm 包，从 `settings.json` 的 `packages` 加载，排在全局 `~/.pi/agent/extensions/` 目录*之后*，所以软链的 rainbow-editor 会被覆盖、高亮完全不生效。改用 `pi install` 安装（让它排在 pi-open-tui 之后）能让高亮生效，但这回轮到它覆盖 `pi-open-tui` 的输入框——丢掉圆角边框、光标样式（`bar`/`underline`）、全屏滚轮行数。
2. **compose 包裹也行不通。** 把 pi-open-tui 的编辑器包在 rainbow-editor 里（让两者都跑）会破坏 `Ctrl+D`（退出）、`/` 命令补全、输入框颜色：这些特性绑定在唯一的*活动*编辑器实例的回调上（`onCtrlD`、`onExtensionShortcut`、补全状态），被包裹的那个实例收不到这些回调。这是 pi 编辑器组件模型的结构性限制，不是任何一方能修的 bug。

所以二者互斥：要么要 rainbow 的高亮（失去 open-tui 输入框特性），要么要 open-tui 的完整输入框（失去高亮）。日常用下来 open-tui 的特性更重要，于是本 repo 把 rainbow-editor 留作**独立、可选**的扩展：代码在、单独能用，但 `setup.sh` 不装它，以免默默把 open-tui 弄坏。

想手动试一下（会失去 open-tui 输入框特性）：

```bash
pi install ~/firelink/pi-extensions/rainbow-editor.ts   # 排在 pi-open-tui 之后加载
# 配置（可选，默认 ["ultrathink"]）：
cp ~/firelink/pi-extensions/rainbow-editor.json ~/.pi/agent/
/reload   # 在 pi 里
```

事后卸载：`pi uninstall ~/firelink/pi-extensions/rainbow-editor.ts`（如果拷过配置，删掉 `~/.pi/agent/rainbow-editor.json`）。

## 注意

- 软链是绝对路径，移动 repo 后重新跑 `./setup.sh` 即可刷新。

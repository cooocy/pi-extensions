# Pi Guga

一只在 Pi 输入框上方靠右显示的像素企鹅。响应本地工作事件和 Fullscreen 图片点击，不读取提示词或工具参数来判断动作，不调用模型，不注册工具、命令或快捷键。

## 在 Ghostty 中临时加载

在 `pi-guga/` 的上级目录运行：

```sh
pi -e ./pi-guga/index.ts
```

从任意工作目录也可以用 `pi -e ~/firelink/pi-extensions/pi-guga/index.ts`。只加载一次，不要同时指定目录和入口文件。PNG 已包含在 `assets/` 的 TypeScript 模块中，运行时不读取 `art/`。不需要 `npm install`、编译或修改全局配置。

目标环境是 macOS、Ghostty 1.3.1、Pi 1.10.0。只在交互式 TUI 下启用，使用 Pi 的 Kitty 图片协议支持。通过 tmux 等环境运行时，Pi 可能检测不到图片能力；如收到暂停提示，请先用普通 Ghostty 标签页直接运行。扩展不强制覆盖终端检测。

## 配置

编辑 `~/.pi/agent/pi-guga.json`，在 Pi 中执行 `/reload`。仓库里的 [config.example.json](./config.example.json) 只作模板。`setup.sh` 首次安装时复制模板，重复运行保留已有配置，不会自动合并模板更新。

插件通过 Pi 的 `getAgentDir()` 定位个人配置。若使用 `--agent-dir` 或 `PI_CODING_AGENT_DIR`，请将 `pi-guga.json` 放入对应目录；`setup.sh` 默认只安装到 `~/.pi/agent/`。文件不存在时使用内置默认值，不会自动创建。只填写需要覆盖的字段即可，`{}` 表示全部使用默认值。不支持 JSON 注释、尾随逗号或设置命令。无效配置会提示错误并停止本次挂载，修正后再次 `/reload`。例如，左移 3 列、上移 1 行，关闭随机动作：

```json
{
  "rightColumns": 3,
  "bottomRows": 1,
  "idle": { "randomActions": false },
  "toolMapping": { "review": "reading" }
}
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 关闭时不创建组件和计时器 |
| `rightColumns` / `bottomRows` | `0` / `0` | 非负整数，向左的列数和图片下方额外留出的行数 |
| `height` | `4` | 最大图片高度，单位为终端行，正整数。高度和下方留白会占用对话空间 |
| `animation.speed` | `1` | 正数，2 为两倍速；单帧最短 16 ms，不加速睡眠和动作展示期限 |
| `animation.minActionMs` | `800` | 普通工具动作最短展示毫秒数，非负整数；0 关闭工具防抖 |
| `idle.randomActions` | `true` | 只在空闲时随机探头、歪头、看书或摇摆，权重为 40%、30%、20%、10% |
| `idle.minIntervalSeconds` / `idle.maxIntervalSeconds` | `30` / `90` | 随机动作间隔，正数，最小值不超过最大值 |
| `idle.sleepAfterSeconds` | `300` | 正数；从开始待机、工作结束或空闲互动结束计算。随机动作不会推迟睡眠 |
| `reactions.success` / `error` / `waiting` | 均为 `true` | 分别控制完成、错误、等待反馈，不改变任务、审批或随机动作 |
| `reactions.successLoops` / `reactions.errorLoops` | 均为 `1` | 成功、错误反馈的总播放次数，必须为正整数。模板示例均为 `3`，不影响空闲摇摆 |
| `toolMapping` | `{}` | 按工具名覆盖默认动作，值必须是下列动作 ID |

## Fullscreen 点击互动

开启 Pi 的 Fullscreen 和鼠标支持后，左键点击企鹅图片即可互动。按图片占用的终端单元格矩形判断，包含图片内部的透明边缘，不含左右和下方留白。拖动不计数，普通模式不接管鼠标。

| 最近 3 秒点击次数 | 动作 |
| --- | --- |
| 1 | 被戳 `poke`；睡着时改为 `wakeup`，这一下也计数 |
| 2–3 | 开心 `happy`；三下在 1 秒内完成则直接兴奋 |
| 4–5 | 兴奋 `excited` |
| 6–8 | 疑惑 `confused` |
| 9–12 | 抗议 `annoyed` |
| ≥13 | 头晕 `dizzy`，继续点击延长时间，不重播首帧 |

停点 3 秒进入 2 秒的恢复动画 `recover`，恢复中再点又会头晕。从触发头晕的 13 下继续累计到 30 下会晕倒 `faint`，5 秒内点击无效。互动按实际时间播放，不受 `animation.speed` 影响。

互动期间普通工具照常切换，结束后显示当前工作。新任务、结算（含取消）、等待和真实的错误或成功反馈会清空互动，等待和反馈期间不能戳。随机摇摆不算任务完成。空闲互动结束后重新计算休眠和随机动作时间。

## 如何判断动作

- `idle` 待机，`sleeping` 睡眠。新任务或阻塞交互会唤醒。扩展不监听按键，仅编辑未发送的文字不算新任务。
- `thinking` 表示 Agent 正在工作且没有更具体的动作，包括生成回复、`todo` 和未知工具，不代表能看到模型内部推理。默认最短展示 500 ms，工具和交互可抢占。
- `reading`：`read`、`fetch_content`、`get_search_content`、`get_subagent_result`。
- `coding`：`write`、`edit`、`codemode`。`searching`：`grep`、`find`、`ls`、`web_search`、`source_check`。`running`：`bash`、`subagent`。
- `waiting`：`ask_user` 或 Pi 报告的阻塞交互。Pi 弹窗可能暂时遮挡宠物。等待结束后重新选择仍活动的工具，不回放旧动作。
- `error`：工具错误和最终错误均按 `reactions.errorLoops` 播放。`success`：只在 Pi 最终结算、未取消且最后的助手消息以 `stop` 结束时庆祝。它表示模型正常结束，不保证代码或测试成功。中断、截断或未知结果不庆祝。

并发时等待优先，随后是错误反馈、活动工具、一般工作状态。工具按调用 ID 跟踪，优先显示最近启动且没有活动子调用的工具。短调用可能只显示最近的动作。完成舞与空闲摇摆共用动画；如需只在任务完成时跳舞，可关闭 `idle.randomActions`。

## 美术和资源生成

- [第一版原画](./art/original/guga-idle.svg) 用于留档，[预览页](./art/index.html) 可在浏览器里打开。
- `art/frames/<动作>/01.svg` 等是逐帧源文件，按两位数字编号。帧时长来自 `art/index.html` 逐帧链接的 `title="620 ms"` 等标记。
- `art/loops/` 是独立的浏览器循环预览，不作为插件输入，也不会由下方命令更新。

修改逐帧 SVG 后，在插件目录用 Node.js 24 重新生成运行资源：

```sh
cd ~/firelink/pi-extensions/pi-guga
node scripts/generate-assets.mjs
node --test tests/*.test.ts
```

生成器只支持本项目的 64×64 纯色水平像素段 SVG，不是通用 SVG 转换器。它会重写 `assets/<动作>.ts`，将透明 PNG 以 Base64 嵌入模块，不另存 PNG。重新编码时压缩结果和调色板可能不同，请检查变更后再提交。新增工作动作在 `animation.ts` 注册，互动动作在 `interaction.ts` 注册并更新相关测试。只使用插件无需运行生成器。

## 验证

从 `pi-guga/` 的上级目录运行。测试使用 Node.js 24 原生 TypeScript 支持和 `node:test`，不要求安装 Pi 作为项目依赖：

```sh
node --test pi-guga/tests/*.test.ts
```

只验证一个模块可直接运行：

```sh
node --test pi-guga/tests/config.test.ts
node --test pi-guga/tests/animation.test.ts
node --test pi-guga/tests/state.test.ts
node --test pi-guga/tests/widget.test.ts
node --test pi-guga/tests/interaction.test.ts
```

预期 `fail 0`。测试覆盖配置、PNG 解压与时长、状态转换、模拟终端的布局和清理，不等于 Ghostty 实测。

1. 用上面的 `pi -e` 启动，观察呼吸和眨眼。输入多行文字，缩放窗口和字体，检查右对齐、光标与残影。
2. 请 Pi 读取此 README、搜索一个词，再观察正常结束与 Esc 中断的不同。检查并行工具、阻塞式询问和权限弹窗结束后是否恢复正确状态。
3. 快速验证空闲行为时，把 `idle` 临时设为 `{"minIntervalSeconds":2,"maxIntervalSeconds":2,"sleepAfterSeconds":8}`，执行 `/reload`。等待 8 秒应入睡，发送新任务应唤醒。验证后恢复原值。
4. 多次 `/reload`、切换会话，确认没有重复组件或加速。设置 `enabled: false` 后 `/reload` 应移除宠物。与关闭时对比长时间输入、滚屏、CPU 和内存表现。

如有问题，请记录失败命令、脱敏后的报错或截图、触发步骤和版本。不要附上凭据、对话正文或生产数据。

<p align="center">
  <img src="https://raw.githubusercontent.com/cooocy/pi-extensions/main/pi-catin-memory/assets/catin.svg" width="148" height="128" alt="一只抱着青绿色笔记本的像素橘猫">
</p>

<h1 align="center">Catin Memory</h1>

<p align="center"><em>A little cat that remembers.</em></p>

<p align="center">
  <a href="https://www.npmjs.com/package/@cooocy/pi-catin-memory"><img src="https://img.shields.io/npm/v/@cooocy/pi-catin-memory" alt="npm"></a>
  <a href="https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT"></a>
</p>

<p align="center"><a href="https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/README.md">English</a> · <strong>简体中文</strong></p>

Catin Memory 让 [Pi](https://pi.dev) 在同一工作目录的不同会话间记住你的偏好和项目决策。

**本地 Markdown 存储。无遥测，无需外部数据库。**

## 快速上手

```sh
pi install npm:@cooocy/pi-catin-memory
```

启动 Pi，或在当前会话中执行 `/reload`。如果已通过 `setup.sh` 安装，请先停用软链接，避免重复加载。

直接和 Pi 对话，不需要专门的命令：

| 场景 | 你可以这样说 |
| --- | --- |
| 记住 | 记住，这个项目用 pnpm，和 CI 保持一致。 |
| 在同一目录开启新会话 | 这个项目用什么命令安装依赖？ |
| 更新 | 我们改用 npm 了，更新一下包管理器的记忆。 |
| 删除 | 忘掉包管理器那条记忆。 |

Pi 也可能主动保存长期偏好或纠正意见。提示词要求 Pi 只在你明确要求时删除记忆，但**删除没有二次确认，也无法撤销**。

<details>
<summary>更新或卸载插件</summary>

- 更新：`pi update npm:@cooocy/pi-catin-memory`
- 卸载：`pi remove npm:@cooocy/pi-catin-memory`（保留记忆文件）

</details>

## 插件对 Pi 做了什么？

1. **补充系统提示词。** `catin_memory` 提供记忆规则；有记忆时，`catin_memory_index` 列出类型、名称和摘要，不含正文。
2. **注册三个工具。** `memory_read` 按需批量读取全文，`memory_save` 新建或整条替换，`memory_delete` 按名称删除单条记忆。
3. **写入本地文件。** 会话启动时按需创建记忆目录，保存或删除时只改动其中的记忆文件。

## 存储

**本地 `.md` 文件是记忆的唯一事实来源。** 每条记忆对应一个文件，默认保存在 `~/.pi/agent/pi-catin-memories/<编码后的工作目录>/`，随 `PI_CODING_AGENT_DIR` 调整。

索引只缓存在当前会话的内存中，首次请求时建立，保存或删除后在下次请求时重建。手动编辑或在其他会话中修改后，请执行 `/reload`。同时编辑同一条记忆时，后写入的内容会覆盖之前的修改。

<details>
<summary>记忆类型、文件示例与格式排错</summary>

- `user`：个人偏好，如用中文解释代码。
- `feedback`：协作要求，如修改依赖前先询问。
- `project`：项目决策，如包管理器的选择。
- `reference`：资料位置，如团队 Wiki 中的发布清单。

示例：`package-manager.md`

```markdown
---
name: package-manager
type: project
description: "本项目使用 pnpm"
updated: "2026-12-19 11:30"
---

安装依赖时用 `pnpm install`，以便和 CI 使用同一份锁文件。
```

如果文件头有误，Pi 会显示文件名和原因，本次不注入索引，下次请求时重试。请对照示例检查四个字段，尤其是 `name` 是否与去掉 `.md` 的文件名一致。

</details>

## 隐私与隔离

- **模型可见范围。** 插件本身不联网，但远程模型服务商可能收到索引、按需读取的正文和对话内容。请勿保存敏感信息。删除记忆不会清除聊天记录。
- **目录边界。** 记忆按 Pi 的启动目录划分，不按 Git 根目录划分。`/a/b-c` 和 `/a-b/c` 等路径可能共用记忆，不能依赖目录编码做安全隔离。
- **查看提示词。** 发送消息后执行 `/export`，搜索 `catin_memory`。请妥善保管导出文件。

---

[MIT](https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/LICENSE) © cooocy

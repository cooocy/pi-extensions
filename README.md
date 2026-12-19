<p align="center">
  <img src="pi-guga/art/loops/coding.svg" width="112" alt="Guga coding">
  <img src="pi-catin-memory/assets/catin.svg" width="130" alt="Catin hugging a notebook">
</p>

<h1 align="center">Pi Extensions</h1>

<p align="center">A penguin to code with, a cat that remembers, and your Codex limits at a glance.</p>

<p align="center">
  <a href="https://github.com/cooocy/pi-extensions/stargazers"><img src="https://img.shields.io/github/stars/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=e6a23c" alt="GitHub Stars"></a>
  <a href="https://github.com/cooocy/pi-extensions/commits"><img src="https://img.shields.io/github/last-commit/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=16877c" alt="GitHub Last commit"></a>
  <a href="https://github.com/cooocy/pi-extensions/issues"><img src="https://img.shields.io/github/issues/cooocy/pi-extensions?style=flat-square&amp;logo=github&amp;color=576bc1" alt="GitHub Open issues"></a>
</p>

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

Pick one extension for [Pi](https://pi.dev) or [install the collection](#quick-start). Pi supplies the dependencies. No build or `npm install` needed.

| I want to… | Start here |
| --- | --- |
| See when Pi is reading, coding, or waiting for me | [Pi Guga](#pi-guga) |
| Keep project decisions across sessions | [Catin Memory](#catin-memory) |
| Check my 5-hour and 7-day limits without leaving Pi | [Codex Usage](#codex-usage) |
| List registered tools, credit Pi in commits, or highlight keywords | [More extensions](#more-extensions) |

## Quick start

With [Pi](https://pi.dev) installed, clone the repo:

```sh
git clone https://github.com/cooocy/pi-extensions.git
cd pi-extensions
```

**Try one for a single session.** Pick one command below. It won't change your global configuration. Skip this step if the extension is already installed.

```sh
pi -e ./pi-guga/index.ts
pi -e ./pi-catin-memory/catin-memory.ts
pi -e ./codex-usage.ts
```

**Install all five default extensions** with Bash 4 or newer. Already installed Catin via npm? [Skip its symlink](#configuration-and-removal) first to avoid loading it twice.

```sh
./setup.sh
```

Start Pi or run `/reload` in an open session. Try `/resources` to see what Pi loaded. Keep the checkout in place: the installer creates absolute symlinks.

## Pi Guga

Ask Pi to read this README. Watch Guga open a book above the editor. When Pi needs your input, the penguin waits too.

| Reading | Searching | Waiting | Celebrating |
| :---: | :---: | :---: | :---: |
| ![reading](pi-guga/art/loops/reading.svg) | ![searching](pi-guga/art/loops/searching.svg) | ![waiting](pi-guga/art/loops/waiting.svg) | ![success](pi-guga/art/loops/success.svg) |

Use an interactive terminal with Kitty graphics support, such as Ghostty. Guga reacts to local events without reading prompts or tool arguments. A dance marks a normal end to a reply, not a passing test.

Adjust position, animation speed, and idle behavior in `~/.pi/agent/pi-guga.json`, then run `/reload`. [Configuration template](pi-guga/config.example.json) · [Guga guide (Chinese)](pi-guga/README.md)

## Catin Memory

Tell Pi a project convention once. Start a new session **in the same directory** and ask about it.

> **Today:** Remember that we use pnpm in this project to match CI.
>
> **Next session:** Which package manager should I use here, and why?

To install just Catin without cloning this repo:

```sh
pi install npm:@cooocy/pi-catin-memory
```

Run `/reload` after installation. Use either npm or the setup script, not both.

**What stays local?** Memories are Markdown files under `~/.pi/agent/pi-catin-memories/` by default. Each working directory has its own index, not one per Git repo. Encoded paths can collide, so this is not a security boundary.

The model receives the index (types, names, and descriptions) and can read full entries on demand. Don't store secrets. Saving under the same name replaces the entire entry. The prompt limits deletion to explicit requests, but there's no confirmation dialog. Deleting a memory doesn't erase chat history.

[Storage, tools, and privacy](pi-catin-memory/README.md)

## Codex Usage

Sign in to OpenAI Codex with `/login`, then run [`/codex-usage`](codex-usage.ts) to see remaining quota, reset times, and reset credits for your account.

**Checking usage doesn't spend a credit.** Press `r` to request a reset and `y` to confirm. Cancel with Esc or `n` before sending. Outside the terminal UI, the command only reports usage.

<details>
<summary>Navigation, credentials, and reset safety</summary>

Scroll with ↑/↓ or PgUp/PgDn. Close with Esc, Enter, or `q`.

The command reads the existing OAuth access token and account ID from `~/.pi/agent/auth.json` and sends them to `https://chatgpt.com/backend-api/wham/usage`; it does not refresh credentials automatically. If they expire, sign in again. The response format depends on this external endpoint.

A successful reset spends one reset credit. The extension posts to `https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume`, shows the result, and queries usage again. Requests time out after 15 seconds. Esc can stop waiting for a request, but it cannot undo a reset the server has already processed. If the outcome is unclear, close and reopen `/codex-usage` to check the current quota and credits before retrying.

</details>

## More extensions

| Extension | What it does |
| --- | --- |
| [Show Resources](show-resources.ts) | Run `/resources` to browse registered flags, commands, tools, and skills. |
| [Git Trailer](git-trailer.ts) | Adds `Assisted-by: Pi / <modelName>` to commits made through Pi's Bash tool. |
| [Rainbow Editor](rainbow-editor.ts) | Highlights regex matches in the input editor. **Opt-in** because it replaces the editor used by `pi-open-tui`. |

## Configuration and removal

Edit the `INSTALL` table in [setup.sh](setup.sh), rerun `./setup.sh`, then use `/reload`. The script only processes listed entries.

- **Remove a linked extension:** change its value from `symlink` to `skip`, for example `[pi-catin-memory]=skip`. This removes only a link pointing to this checkout. Memory files and copied settings stay in place.
- **Move the checkout:** rerun setup to refresh links in `~/.pi/agent/extensions/`. Setup replaces mismatched symlinks and backs up real files or directories as `<name>.bak.<timestamp>`. It never overwrites an existing Guga config.

<details>
<summary>Why Rainbow Editor is optional and how to try it</summary>

Pi uses one active editor. Loading Rainbow Editor last replaces the rounded borders, cursor styles, and scrolling behavior of `pi-open-tui`. Loading it first hides the highlights. Wrapping the editors breaks Ctrl+D, command completion, and input colors.

From the repo root, run the following, then use `/reload` in Pi:

```sh
pi install "$PWD/rainbow-editor.ts"
```

The default pattern is `ultrathink`. To customize it, copy [rainbow-editor.json](rainbow-editor.json) to `~/.pi/agent/`. To uninstall, run `pi remove "$PWD/rainbow-editor.ts"` from the same directory and remove the optional config if you copied it.

</details>

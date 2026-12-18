# pi-extensions

Personal [pi](https://github.com/earendil-works/pi-coding-agent) agent extensions. `setup.sh` installs the entries according to its `INSTALL` table — mostly symlinks into `~/.pi/agent/extensions/` — and pi auto-loads them on startup (or after `/reload`).

## Contents

| Entry | Kind | What it does | [中文](README.zh-CN.md) |
| --- | --- | --- | --- |
| `codex-usage.ts` | extension | `/codex-usage` command — shows remaining Codex subscription quota for the 5-hour and 7-day windows, reset times, and available reset credits in a scrollable overlay, with an option to spend a credit to reset quota. |
| `git-trailer.ts` | extension | Appends `Assisted-by: Pi / <modelName>` to `git commit` messages by intercepting `bash` tool calls via a `tool_call` hook. |
| [`pi-catin-memory/`](#pi-catin-memory) | extension | Stores cross-session Markdown memories per working directory. Supports batch reads, full replacements and deletion by name. |
| [`pi-guga/`](pi-guga/README.md) | extension | A pixel penguin above the editor reacts to tool calls, prompts and task completion. Requires Kitty graphics (e.g. Ghostty). Edit `~/.pi/agent/pi-guga.json` and run `/reload` to apply changes. |
| `show-resources.ts` | extension | `/resources` command — lists every extension's registered flag / command / tool / skill as a rendered markdown table in an overlay panel (with `customMessageBg` background). |
| `show-prompt.ts` | extension | `/show-prompt` command — shows the system prompt exactly as sent to the model (captured from the `before_provider_request` payload; falls back to the turn-start snapshot, or live state before the session's first LLM call) in a scrollable Markdown overlay with `y` copy, and checks whether the pi-memory block made it into what was sent. `/show-prompt tools` shows the captured request's `tools` array. Both use in-memory snapshots without writing dump files. |
| `rainbow-editor.ts` | extension (not installed) | Highlights regex matches typed into the input editor with an animated rainbow shine. Patterns come from `rainbow-editor.json`. See [Why rainbow-editor is not installed](#why-rainbow-editor-is-not-installed) below. |

## Requirements

- Install pi (`@earendil-works/pi-coding-agent`). It provides the extension dependencies, so no npm install is needed in this repo.

## Setup

Clone anywhere, then run the setup script to symlink the extensions into `~/.pi/agent/extensions/`:

```bash
git clone git@github.com:cooocy/pi-extensions.git ~/firelink/pi-extensions
cd ~/firelink/pi-extensions
./setup.sh
```

Then in pi:

```
/reload
```

`setup.sh` is idempotent — re-running it only fixes missing or stale links. If a real file or directory already exists at a target path (e.g. a previous non-symlinked install), it is backed up to `<name>.bak.<timestamp>` before the symlink is created, so nothing is overwritten destructively.

## pi-catin-memory

Installed by default. After `./setup.sh` and `/reload`, try “Remember that reviews for this project should list risks before recommendations.” Start a new pi session in the same directory and ask “How should I structure reviews for this project?”

- The model can use `memory_save` to create or fully replace a named memory and `memory_read` to retrieve several in full. The prompt instructs the model to use `memory_delete` only when explicitly asked to forget something. There is no confirmation dialog, and deletion does not erase chat history.
- Each memory is a Markdown file under `~/.pi/agent/pi-catin-memories/<encoded-working-directory>/` by default. Storage follows `PI_CODING_AGENT_DIR`. Subdirectories have their own memories; pi does not look up the Git root. Encoded paths can collide, so this is not a security boundary.
- A nonempty index sends types, names and descriptions to the model, not bodies. Do not store sensitive information. Saves and deletes refresh the index on the next request. Use `/reload` after manual edits. Inspect `catin_memory` and, when present, `catin_memory_index` with `/show-prompt`.

To opt out, change `[pi-catin-memory]=symlink` to `[pi-catin-memory]=skip` in `setup.sh`, rerun the script and use `/reload`. This removes only the extension symlink pointing to this repo and keeps your memory files.

## Codex usage

After setup and `/reload`, run `/codex-usage` in pi. Sign in to OpenAI Codex via `/login` first. The command reads the existing OAuth access token and account ID from `~/.pi/agent/auth.json` and sends them to `https://chatgpt.com/backend-api/wham/usage`; it does not refresh credentials automatically. If they expire, sign in again. The response format depends on this external endpoint.

In the terminal overlay, use ↑/↓ or PgUp/PgDn to scroll, and Esc, Enter, or `q` to close. Press `r` to request a quota reset, then `y` to confirm or Esc/`n` to cancel before sending. Outside the terminal UI, the command only reports usage.

A successful reset spends one reset credit. The extension posts to `https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume`, shows the result, and queries usage again. Requests time out after 15 seconds. Esc can stop waiting for a request, but it cannot undo a reset the server has already processed. If the outcome is unclear, close and reopen `/codex-usage` to check the current quota and credits before retrying.

## How it works

- `setup.sh` is driven by a single `INSTALL` table at the top of the script that maps each repo entry to an install method: `symlink` (link into `~/.pi/agent/extensions/`), `pi-install` (register via `pi install` so it loads after `pi-open-tui`), `copy` (copy into `~/.pi/agent/`, optionally `copy:filename` to rename without overwriting existing settings), or `skip` (kept in repo, not installed). To install a new extension, add a row; to stop installing one, set it to `skip`. There is no auto-scan of the repo.
- pi loads standalone `.ts` files and extension directories under `~/.pi/agent/extensions/`. The `pi.extensions` field in `pi-catin-memory/package.json` points to `./index.ts`.

## Why rainbow-editor is not installed

`rainbow-editor.ts` ships in this repo (configurable regex highlighter for the input editor) but **`setup.sh` does not install it**, for two reasons:

1. **It conflicts with `pi-open-tui`.** Both replace the input editor via `ctx.ui.setEditorComponent` — only the last-loaded one wins. `pi-open-tui` (an npm package) loads from `settings.json` `packages`, *after* the global `~/.pi/agent/extensions/` dir, so a symlinked rainbow-editor gets overwritten and never highlights. Installing rainbow-editor via `pi install` (so it lands after `pi-open-tui`) makes highlighting work, but then it overwrites `pi-open-tui`'s input box — losing its rounded border, cursor styles (`bar`/`underline`), and fullscreen wheel lines.
2. **Composing them doesn't work.** Wrapping `pi-open-tui`'s editor inside rainbow-editor (so both keep running) breaks `Ctrl+D` (exit), `/`-command autocomplete, and input colors: those features are bound to the single *active* editor instance's callbacks (`onCtrlD`, `onExtensionShortcut`, autocomplete state), which the wrapped instance doesn't receive. This is a structural limitation of pi's editor-component model, not a fixable bug in either extension.

So the choices are mutually exclusive: either rainbow-editor's highlight (no open-tui input box), or open-tui's full input box (no highlight). Since open-tui's features matter more day-to-day, the repo keeps rainbow-editor as a **standalone, opt-in** extension: it's here and works on its own, but `setup.sh` leaves it uninstalled to avoid silently breaking open-tui.

To try it manually (you'll lose open-tui's input-box extras):

```bash
pi install ~/firelink/pi-extensions/rainbow-editor.ts   # loads after pi-open-tui
# config (optional, defaults to ["ultrathink"]):
cp ~/firelink/pi-extensions/rainbow-editor.json ~/.pi/agent/
/reload   # in pi
```

To remove it later: `pi uninstall ~/firelink/pi-extensions/rainbow-editor.ts` (and delete `~/.pi/agent/rainbow-editor.json` if you copied it).

## Notes

- Symlinks are absolute, so if you move the repo, re-run `./setup.sh` to refresh them.

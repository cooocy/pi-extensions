<p align="center">
  <img src="https://raw.githubusercontent.com/cooocy/pi-extensions/main/pi-catin-memory/assets/catin.svg" width="148" height="128" alt="A pixel kitten hugging a teal notebook">
</p>

<h1 align="center">Catin Memory</h1>

<p align="center"><em>A little cat that remembers.</em></p>

<p align="center">
  <a href="https://www.npmjs.com/package/@cooocy/pi-catin-memory"><img src="https://img.shields.io/npm/v/@cooocy/pi-catin-memory" alt="npm"></a>
  <a href="https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT"></a>
</p>

<p align="center"><strong>English</strong> · <a href="https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/README.zh-CN.md">简体中文</a></p>

Catin Memory lets [Pi](https://pi.dev) remember preferences and project decisions across sessions in the same working directory.

**Local Markdown storage. No telemetry. No external database.**

## Quick start

```sh
pi install npm:@cooocy/pi-catin-memory
```

Start Pi or run `/reload` in an open session. If you installed via `setup.sh`, disable its symlink first to avoid loading Catin twice.

Talk to Pi directly. No special commands needed.

| When | What to say |
| --- | --- |
| Save | Remember that this project uses pnpm to match CI. |
| Start a new session in the same directory | How do I install dependencies here? |
| Update | We switched to npm. Update the package manager note. |
| Delete | Forget the package manager note. |

Pi may also save lasting preferences or corrections on its own. The prompt tells Pi to delete only on explicit request, but **there is no confirmation dialog or undo**.

<details>
<summary>Update or remove the extension</summary>

- Update: `pi update npm:@cooocy/pi-catin-memory`
- Remove: `pi remove npm:@cooocy/pi-catin-memory` (keeps your notes)

</details>

## What Catin changes in Pi

1. **System prompt.** `catin_memory` supplies the memory rules. When notes exist, `catin_memory_index` lists their types, names and descriptions, not their full text.
2. **Three tools.** `memory_read` reads one or more notes in full on demand, `memory_save` creates or replaces an entire note, and `memory_delete` deletes one note by exact name.
3. **Local files.** Catin creates the memory directory at session start if needed. Saves and deletions affect only notes in that directory.

## Storage

**Local `.md` files are the single source of truth.** Each note lives in its own file under `~/.pi/agent/pi-catin-memories/<encoded-working-directory>/` by default. The path follows `PI_CODING_AGENT_DIR`.

Each session caches its index in memory, building it on the first request and rebuilding it on the next request after a save or deletion. Run `/reload` after manual edits or changes in another session. Concurrent edits to the same note can overwrite each other.

<details>
<summary>Memory types, file format and troubleshooting</summary>

- `user`: personal preferences, such as explanations in Chinese.
- `feedback`: working agreements, such as asking before changing dependencies.
- `project`: project decisions, such as the choice of package manager.
- `reference`: where to find resources, such as a release checklist in the team wiki.

Example: `package-manager.md`

```markdown
---
name: package-manager
type: project
description: "Use pnpm in this project"
updated: "2026-12-19 11:30"
---

Use `pnpm install` so local installs and CI use the same lockfile.
```

If a header is invalid, Pi reports the filename and error. Catin omits the entire index and retries on the next request. Check the four fields above, especially that `name` matches the filename without `.md`.

</details>

## Privacy and isolation

- **Model access.** Catin makes no network requests, but your remote model provider may receive the index, retrieved notes and conversation. Keep secrets out of memories. Deleting a note does not erase chat history.
- **Directory scope.** Catin uses Pi’s launch directory, not the Git root. Paths such as `/a/b-c` and `/a-b/c` can share notes. Directory encoding is not a security boundary.
- **Inspect the prompt.** After sending a message, run `/export` and search for `catin_memory`. Keep the export private.

---

[MIT](https://github.com/cooocy/pi-extensions/blob/main/pi-catin-memory/LICENSE) © cooocy

# helpers — Grok hooks for tab titles and fleet state

These are the local pieces the Raycast extension drives. The extension is the
UI; the hooks title Ghostty tabs and write optional `~/.grok/fleet` state.

Grok already has `grok --worktree`, `grok --resume`, and `grok --fork-session`,
so there is no spawn/undo/restore binary here.

**Requirements:** macOS · [Ghostty](https://ghostty.org) · `jq` · `git` · Grok Build

## Install

```sh
helpers/install.sh
```

This copies the scripts and hook wiring into `~/.grok/hooks/` (always trusted).
Then restart Grok (or run `/hooks` and press `r`).

## What's inside

| File | Kind | Extension feature it powers |
|------|------|------------------------------|
| `hooks/tab-status.sh` | hook | **Focus Tab** — sets `<emoji> <repo>:<branch> — <task>` |
| `hooks/fleet-register.sh` | hook | **Agents** enrichment — waiting/done, task, diff, mode |
| `hooks/grok-fleet.json` | wiring | Registers the scripts on Grok hook events |

Without the hooks the extension still lists agents from
`~/.grok/active_sessions.json` and `summary.json`. Focus Tab falls back to
raising the terminal; live state comes from a tail of `events.jsonl`.

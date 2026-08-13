<div align="center">

# Grok Fleet

<p>
  <img alt="License MIT"        src="https://img.shields.io/badge/license-MIT-3b82f6?style=flat-square" />
  <img alt="Platform macOS"     src="https://img.shields.io/badge/platform-macOS-8b8b8b?style=flat-square&logo=apple&logoColor=white" />
  <img alt="Raycast extension"  src="https://img.shields.io/badge/Raycast-extension-FF6363?style=flat-square&logo=raycast&logoColor=white" />
  <img alt="Terminal Ghostty"   src="https://img.shields.io/badge/terminal-Ghostty-1d4ed8?style=flat-square" />
</p>

See your Grok Build agents, PRs, and worktrees in Raycast — and hand any of them
to an agent in one keystroke. Plus an ambient menu-bar read on **who needs you**.

</div>

---

> [!NOTE]
> Port of [claude-fleet](https://github.com/vmc-7645/claude-fleet) for
> [Grok Build](https://x.ai). Full design in **[SPEC.md](SPEC.md)**.
> **Liveness needs no hooks** — the extension reads Grok's own live roster
> (`~/.grok/active_sessions.json`) and session summaries
> (`~/.grok/sessions/*/summary.json`). The bundled [helpers](helpers/) add
> Focus Tab titles and finer waiting/done state.

## The `→ Grok` primitive

Every dev surface — a PR, an issue, a running agent, a past session, a worktree —
carries a one-keystroke **hand it to an agent** action. That's the whole idea:
stop context-switching to a terminal to start work; start it from wherever you
already are.

## Commands

#### Agents & fleet
| Command | Mode | What it does |
|---|---|---|
| **Agents** | list | Active (live) + Recent (history). Per agent: **Focus Tab**, Resume, Fork, **Nudge** / **Quick Reply**, **Close Tab**, Stop, open in editor/folder. |
| **Next Waiting Agent** | hotkey | Focus the agent that's been waiting on you longest. Off by default. |
| **Fleet** | menu bar | Needs-you count badge + roster; click an agent to focus its tab. Refreshes every minute. |

#### PRs, issues & worktrees
| Command | Mode | What it does |
|---|---|---|
| **My PRs** | list | Your cross-repo open PRs with CI status → **Review in Grok**, **Check Out & Work**, **Resume PR agent**. |
| **PRs to Review** | list | PRs that requested your review → `grok /review --pr`. |
| **My Issues** | list | Cross-repo open issues → start an agent seeded with the issue. |
| **Review PR** | form | Type a PR number + pick a repo → `grok /review --pr`. |
| **Worktrees** | list | Worktrees across repos; open / resume / remove. |

#### Spawn & start
| Command | Mode | What it does |
|---|---|---|
| **Spawn Agent** | form | Repo + task (+ optional branch) → `grok --worktree=<branch>`. |
| **New Session** | form | Fresh Grok session in a repo (no worktree). |

#### Manage Grok
| Command | Mode | What it does |
|---|---|---|
| **MCP Servers** | list | Configured servers + auth status; re-authenticate via `/mcps`. |
| **Skills** | list | Manage custom slash-command skills — edit, enable/disable, create. |
| **Usage** | list | Tokens per session from `signals.json` (not a SuperGrok bill). |
| **Grok Config** | list | Edit `config.toml` / AGENTS.md, inspect hooks / plugins, set model, `grok doctor`. |

Repo pickers are recency-sorted: local repos first, then GitHub (cloned on demand).

## Setup

**Prerequisites:** macOS · [Raycast](https://raycast.com) · [Grok Build](https://x.ai) · [`gh`](https://cli.github.com) · `git` · `jq` · a terminal ([Ghostty](https://ghostty.org) recommended)

```sh
# 1 — clone
git clone <this-repo> && cd grok-fleet

# 2 — install the Ghostty tab-title + fleet hooks (idempotent)
helpers/install.sh

# 3 — sign in to GitHub (for My PRs / PRs to Review / My Issues)
gh auth login

# 4 — load the extension into Raycast
cd extension && npm ci && npm run dev
```

Then:

1. **Restart Grok** (or `/hooks` → `r`) so the hooks load.
2. **Grant Raycast Accessibility** — System Settings → Privacy & Security → Accessibility → enable **Raycast**. Needed for tab-focus / keystroke actions.

Open Raycast and search **Grok Fleet**. It can sit next to Claude Fleet; the extension ids differ.

### Preferences

- **Terminal** — Ghostty (default), iTerm2, or Apple Terminal. Focus / Nudge / Close need Ghostty.
- **Agent primary action** — Focus Tab vs Resume in New Tab.
- **Quick replies** — canned follow-ups.
- **Editor command** — `code` / `cursor` / …
- **Repos directory** — blank → `~/.config/grok-fleet/repos.env` → Claude Fleet's config → `~/Repos`.

## Under the hood

No daemon. The extension reads Grok's files and `gh` directly.

| Source | Gives |
|---|---|
| `~/.grok/active_sessions.json` | **Active** agents — session id, cwd, pid. Liveness = pid still running. |
| `~/.grok/sessions/<cwd>/<id>/summary.json` | **Recent** sessions — title, branch, model, timestamps. Never parses `updates.jsonl`. |
| `…/events.jsonl` (tail 16 KB) | Live phase: working / waiting / done. |
| `~/.grok/fleet/*.json` | Optional hook enrichment (task, diff, mode). |
| `gh` | Cross-repo PRs & issues, CI rollup. |

Spawn is `grok --worktree`. Resume is `grok --resume <id>`. Review is `grok "/review --pr N"`.

## Focus Tab

The `tab-status` hook titles each Ghostty tab `<emoji> <repo>:<branch> — <task>`.
The extension matches that via Accessibility and presses the tab.

## Requirements

macOS · Ghostty (for Focus / Nudge / Close) · Grok Build · `gh` · `git` · `jq`

## License

[MIT](LICENSE). Not affiliated with xAI.

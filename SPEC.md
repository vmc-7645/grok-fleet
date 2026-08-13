# Grok Fleet — SPEC

**Status:** Port of claude-fleet for Grok Build. M1–M3 shipped in-repo.
**Owner:** Vincent.

---

## 1. Identity

A Raycast extension that integrates **Grok Build** into the launcher: see your
dev surfaces (PRs, issues, running agents, past sessions) and **hand any of
them to a Grok agent** — from anywhere, landing in a Ghostty tab. Plus an
ambient menu-bar indicator of who needs you.

## 2. The `→ Grok` primitive

| Surface | `→ Grok` |
|---|---|
| a **PR** | Review in Grok / check out & work |
| an **issue** | Start an agent on it |
| a free-text **task** | Spawn an agent (`grok --worktree`) |
| a past **session** | Resume / fork |
| a running **agent** | Jump to it / resume / inspect |

## 3. Data sources

### Live

`~/.grok/active_sessions.json` — array of `{session_id, pid, cwd, opened_at}`.
No busy/idle field. Probe `pid` (crash leaves stale rows).

Live phase comes from a **16 KB tail** of
`~/.grok/sessions/<cwd>/<id>/events.jsonl` (`phase_changed`,
`permission_requested`, `turn_ended`, `tool_started`). Optional
`~/.grok/fleet/<id>.json` from the fleet hook overrides that.

### History

`~/.grok/sessions/<encoded-cwd>/<id>/summary.json` (+ optional `signals.json`).
Title = `generated_title` else `session_summary`. **Never** open
`updates.jsonl` or `chat_history.jsonl` (they OOM the menu-bar worker).

### GitHub

`gh search prs/issues` as in claude-fleet.

## 4. CLI verbs

| Action | Command |
|---|---|
| Resume | `grok --resume <id>` |
| Fork | `grok --resume <id> --fork-session` |
| Continue | `grok --continue` |
| New | `grok` |
| Spawn | `grok --worktree=<branch> [task]` |
| Review | `grok "/review --pr <n>"` |
| Stop | `SIGINT` to the roster pid |
| Doctor | `grok doctor` |
| MCP | `grok mcp list --json`, `grok "/mcps"` |

There is **no** `--from-pr`. Resume-PR is a title/cwd heuristic, then
`grok -c` in the PR worktree, then a fresh review.

There is **no** file undo. Grok `/rewind` only truncates conversation.

## 5. Non-goals

- Watching live agent output inside Raycast
- Inventing a SuperGrok dollar bill from local tokens
- Replacing Grok's in-TUI `/dashboard`

## 6. Preferences

Same as claude-fleet (terminal, primary click, editor, repos root, quick replies).
Repos config: `~/.config/grok-fleet/repos.env`, then claude-fleet's file, then `~/Repos`.

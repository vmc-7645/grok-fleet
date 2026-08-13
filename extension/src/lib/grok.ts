// `→ Grok` actions: open a terminal tab running a command (resume / fork /
// review / spawn), raise the terminal, and stop an agent. Tab open/activate
// route through the terminal abstraction (default Ghostty); Focus Tab /
// Nudge / Close Tab drive an exact Ghostty tab via accessibility.

import { runAppleScript } from "@raycast/utils";
import { homedir } from "os";
import { Agent } from "./types";
import { run } from "./exec";
import { AgentTab, TabCandidate, chooseTab } from "./tabmatch";
import {
  openTerminalTab,
  activateTerminalApp,
  focusSupported,
  shq,
  asStr,
} from "./terminal";

export async function resumeAgent(a: Agent): Promise<void> {
  await openTerminalTab(a.cwd, `grok --resume ${a.sessionId}`);
}

export async function forkAgent(a: Agent): Promise<void> {
  await openTerminalTab(a.cwd, `grok --resume ${a.sessionId} --fork-session`);
}

// Focus the exact Ghostty window/tab for an agent by matching its title (which
// the tab-status hook sets to "<emoji> <repo>[:<branch>] [— <task>]"). SPEC §8.
//
// We enumerate BOTH each window's title AND, when a window has a tab bar, each
// tab's title. A single-tab Ghostty window has NO AXTabGroup (and thus no radio
// buttons), so tabs-only enumeration misses it entirely — the window title is
// how we find those. Emit "W|||<win>|||0|||<title>" per window and
// "T|||<win>|||<tab>|||<title>" per tab.
//
// Find a window's tab group and bind it to `tg` (missing value if none). In a
// normal window the AXTabGroup is a direct child; in a NATIVE-FULLSCREEN window
// Ghostty nests it one level deeper (window → AXGroup → AXTabGroup), so a plain
// `first tab group of w` finds nothing and every background tab becomes
// invisible. Search depth 0, then depth 1. `wref` is the window expression.
function findTabGroup(wref: string): string[] {
  return [
    "    set tg to missing value",
    "    try",
    `      set tg to first tab group of ${wref}`,
    "    end try",
    "    if tg is missing value then",
    `      repeat with g in (UI elements of ${wref})`,
    "        try",
    "          set tg to first tab group of g",
    "          exit repeat",
    "        end try",
    "      end repeat",
    "    end if",
  ];
}

// NOTE: avoid the `tab` keyword inside `tell process` — it shadows a UI-element
// class and throws -10000. Each line carries a fullscreen flag ("1"/"0") so
// focus can switch Spaces for a native-fullscreen window. Fields:
// KIND|||win|||tab|||fs|||title.
const ENUMERATE = [
  'tell application "System Events"',
  '  tell process "Ghostty"',
  '    set out to ""',
  "    set wc to count of windows",
  "    repeat with wi from 1 to wc",
  "      set w to window wi",
  '      set wt to ""',
  "      try",
  "        set wt to title of w",
  "      end try",
  '      set fs to "0"',
  "      try",
  '        if (value of attribute "AXFullScreen" of w) is true then set fs to "1"',
  "      end try",
  '      set out to out & "W|||" & (wi as text) & "|||0|||" & fs & "|||" & wt & linefeed',
  ...findTabGroup("w"),
  "      if tg is not missing value then",
  "        set ti to 0",
  "        repeat with rb in (radio buttons of tg)",
  "          set ti to ti + 1",
  "          try",
  '            set out to out & "T|||" & (wi as text) & "|||" & (ti as text) & "|||" & fs & "|||" & (title of rb) & linefeed',
  "          end try",
  "        end repeat",
  "      end if",
  "    end repeat",
  "    return out",
  "  end tell",
  "end tell",
].join("\n");

// Focus a matched window/tab: make it the main window and raise it, press its
// tab's radio button when it's one of several, then activate Ghostty. A native-
// fullscreen window lives on its own Space, and activate/AXRaise do NOT switch
// Spaces to it — pressing the app's Dock tile does, reliably — so we finish
// with that only when the target is fullscreen.
function focusScript(
  win: number,
  tab: number | null,
  fullscreen: boolean,
): string {
  const lines = [
    'tell application "System Events"',
    '  tell process "Ghostty"',
    "    try",
    `      set value of attribute "AXMain" of window ${win} to true`,
    "    end try",
    `    perform action "AXRaise" of window ${win}`,
  ];
  if (tab !== null) {
    // Same depth-0-or-1 search as enumeration, so fullscreen tabs press too.
    lines.push(
      ...findTabGroup(`window ${win}`),
      "    if tg is not missing value then",
      "      try",
      `        perform action "AXPress" of (radio button ${tab} of tg)`,
      "      end try",
      "    end if",
    );
  }
  lines.push(
    "  end tell",
    "end tell",
    'tell application "Ghostty" to activate',
  );
  if (fullscreen) {
    lines.push(
      'tell application "System Events"',
      '  tell process "Dock"',
      "    try",
      '      perform action "AXPress" of (first UI element of list 1 whose name is "Ghostty")',
      "    end try",
      "  end tell",
      "end tell",
    );
  }
  return lines.join("\n");
}

// The worktree's current branch — the strong, deterministic half of the match.
async function branchOf(cwd: string): Promise<string> {
  try {
    return (
      await run("git", ["-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"])
    ).trim();
  } catch {
    return "";
  }
}

export async function focusAgentTab(agent: Agent): Promise<boolean> {
  if (!focusSupported()) return false; // only Ghostty exposes per-tab titles
  const id: AgentTab = {
    repo: agent.repo,
    branch: await branchOf(agent.cwd),
    task: agent.title,
    state: agent.state,
  };

  // Enumeration can hit a flaky System Events -10000; retry a few times.
  let raw = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      raw = await runAppleScript(ENUMERATE);
      if (raw.trim()) break;
    } catch (e) {
      console.error(
        `[focus] enumerate attempt ${attempt} error: ${String(e).slice(0, 120)}`,
      );
    }
  }

  // Parse the enumeration into candidates; chooseTab ranks them (score, then
  // status-emoji to disambiguate two agents on the same repo:branch, then T>W).
  const candidates: TabCandidate[] = [];
  for (const line of raw.split("\n")) {
    if (!line.includes("|||")) continue;
    const parts = line.split("|||");
    if (parts.length < 5) continue;
    const win = parseInt(parts[1], 10);
    const tab = parseInt(parts[2], 10);
    if (!Number.isFinite(win) || !Number.isFinite(tab)) continue;
    candidates.push({
      kind: parts[0] === "T" ? "T" : "W",
      win,
      tab,
      fs: parts[3] === "1",
      title: parts.slice(4).join("|||"),
    });
  }

  const best = chooseTab(id, candidates);
  if (!best) return false; // no match → caller raises the terminal
  try {
    await runAppleScript(
      focusScript(best.win, best.kind === "T" ? best.tab : null, best.fs),
    );
    return true;
  } catch {
    return false;
  }
}

// Focus the agent's exact tab; fall back to just raising the terminal if no
// match (or if the terminal isn't Ghostty).
export async function focusOrRaise(agent: Agent): Promise<void> {
  const ok = await focusAgentTab(agent);
  if (!ok) await activateTerminalApp();
}

// Close the agent's Ghostty tab (focus it, then ⌘W).
export async function closeAgentTab(agent: Agent): Promise<boolean> {
  const ok = await focusAgentTab(agent);
  if (!ok) return false;
  await runAppleScript(
    'tell application "System Events" to keystroke "w" using {command down}',
  );
  return true;
}

// Type a follow-up into the agent's tab (focus it, then type + Return). Empty
// text just presses Return — accept a default / submit, or answer a numbered
// prompt by passing "1", "y", etc. Used by both Nudge and the Quick Reply presets.
export async function nudgeAgent(agent: Agent, text: string): Promise<boolean> {
  const ok = await focusAgentTab(agent);
  if (!ok) return false;
  const lines = ['tell application "System Events"'];
  if (text) lines.push(`  keystroke ${asStr(text)}`);
  lines.push("  key code 36", "end tell");
  await runAppleScript(lines.join("\n"));
  return true;
}

export function resumeCommand(agent: Agent): string {
  return `cd ${shq(agent.cwd)} && grok --resume ${agent.sessionId}`;
}

// Open a folder in the configured editor (e.g. `code <path>`).
export async function openInEditor(
  path: string,
  editorCmd: string,
): Promise<void> {
  await run(editorCmd, [path]);
}

// Start a fresh Grok session in a repo (no worktree).
export async function newSessionInRepo(repoPath: string): Promise<void> {
  await openTerminalTab(repoPath, "grok");
}

// Open Grok's /mcps UI to (re)authenticate MCP servers.
export async function openMcpAuth(): Promise<void> {
  await openTerminalTab(homedir(), `grok ${shq("/mcps")}`);
}

// Run `grok doctor` in a tab.
export async function runDoctor(): Promise<void> {
  await openTerminalTab(homedir(), "grok doctor");
}

// Open the most-recent session for a directory in a new tab.
export async function continueInDir(cwd: string): Promise<void> {
  await openTerminalTab(cwd, "grok --continue");
}

export async function reviewPR(
  repoPath: string,
  prNumber: number,
): Promise<void> {
  await openTerminalTab(repoPath, `grok ${shq(`/review --pr ${prNumber}`)}`);
}

export async function spawnAgent(
  repoPath: string,
  branch: string,
  task?: string,
): Promise<void> {
  const existing = await worktreeForBranch(repoPath, branch);
  const prompt = task ? ` ${shq(task)}` : "";
  if (existing) {
    await openTerminalTab(existing, `grok${prompt}`);
    return;
  }
  await openTerminalTab(repoPath, `grok --worktree=${shq(branch)}${prompt}`);
}

// Best-effort stop: SIGINT the grok process recorded in active_sessions.json.
export function stopAgent(pid: number): void {
  process.kill(pid, "SIGINT");
}

// Resume a session that looks linked to this PR (title/cwd heuristic — Grok
// has no --from-pr). Falls back to `grok -c` in the PR worktree, then a
// fresh review.
export async function resumeFromPr(
  repoPath: string,
  prNumber: number,
): Promise<void> {
  const { readTranscripts } = await import("./history");
  let branch = "";
  try {
    branch = (
      await run("git", ["-C", repoPath, "rev-parse", "--abbrev-ref", "HEAD"])
    ).trim();
  } catch {
    branch = "";
  }
  const needle = `#${prNumber}`;
  const metas = readTranscripts();
  let bestCwd = "";
  let bestId = "";
  let bestAt = 0;
  for (const m of metas.values()) {
    const hit =
      m.title.includes(needle) ||
      m.lastMessage.includes(needle) ||
      (branch && m.cwd.includes(branch));
    if (!hit) continue;
    if (!m.cwd.startsWith(repoPath) && m.cwd !== repoPath) {
      // still allow worktrees that share the repo name
      if (!m.cwd.includes(repoPath.split("/").pop() || "\0")) continue;
    }
    if (m.updatedAt >= bestAt) {
      bestAt = m.updatedAt;
      bestCwd = m.cwd;
      bestId = m.sessionId;
    }
  }
  if (bestId) {
    await openTerminalTab(bestCwd, `grok --resume ${bestId}`);
    return;
  }
  const existing = branch ? await worktreeForBranch(repoPath, branch) : null;
  if (existing) {
    await openTerminalTab(existing, "grok --continue");
    return;
  }
  await reviewPR(repoPath, prNumber);
}

// Find the worktree (if any) that already has `branch` checked out.
async function worktreeForBranch(
  repoPath: string,
  branch: string,
): Promise<string | null> {
  try {
    const out = await run("git", [
      "-C",
      repoPath,
      "worktree",
      "list",
      "--porcelain",
    ]);
    let path = "";
    for (const line of out.split("\n")) {
      if (line.startsWith("worktree ")) path = line.slice("worktree ".length);
      else if (
        line.startsWith("branch ") &&
        line.slice("branch ".length).replace("refs/heads/", "") === branch
      )
        return path;
    }
  } catch {
    // fall through
  }
  return null;
}

// Start an agent on a PR. If the PR's branch is already checked out in a worktree
// (a branch can only live in one worktree), open the agent THERE; otherwise
// create a fresh worktree. SPEC §5.2.
export async function checkoutAndWork(
  repoPath: string,
  repo: string,
  prNumber: number,
  title: string,
): Promise<void> {
  const branch = (
    await run(
      "gh",
      [
        "pr",
        "view",
        String(prNumber),
        "-R",
        repo,
        "--json",
        "headRefName",
        "-q",
        ".headRefName",
      ],
      {
        cwd: repoPath,
      },
    )
  ).trim();
  if (!branch) throw new Error("could not resolve PR branch");
  const task = `Working on PR #${prNumber}: ${title}`;

  const existing = await worktreeForBranch(repoPath, branch);
  if (existing) {
    // Branch already checked out — open the agent in that worktree.
    await openTerminalTab(existing, `grok ${shq(task)}`);
    return;
  }
  await openTerminalTab(
    repoPath,
    `grok --worktree=${shq(branch)} --worktree-ref=${shq(branch)} ${shq(task)}`,
  );
}

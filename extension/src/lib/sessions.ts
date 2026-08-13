// Read Grok's live session roster: ~/.grok/active_sessions.json.
// One array of {session_id, pid, cwd, opened_at}. Files can go stale after a
// crash, so we probe the pid. There is no busy/idle field — live state comes
// from events.jsonl / the fleet hook.

import { readFileSync } from "fs";
import { activeSessionsPath } from "./paths";

export interface GrokSession {
  sessionId: string;
  cwd: string;
  pid: number;
  openedAt: number;
}

function pidAlive(pid: number): boolean {
  if (!pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

function parseIso(s: unknown): number {
  if (typeof s !== "string" || !s) return 0;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

export function readActiveSessions(): GrokSession[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(activeSessionsPath(), "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  const out: GrokSession[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const j = row as Record<string, unknown>;
    const sessionId =
      typeof j.session_id === "string"
        ? j.session_id
        : typeof j.sessionId === "string"
          ? j.sessionId
          : "";
    const cwd = typeof j.cwd === "string" ? j.cwd : "";
    const pid = typeof j.pid === "number" ? j.pid : 0;
    if (!sessionId || !cwd || !pidAlive(pid)) continue;
    out.push({
      sessionId,
      cwd,
      pid,
      openedAt: parseIso(j.opened_at ?? j.openedAt),
    });
  }
  return out;
}

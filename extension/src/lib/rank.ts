// Merge Grok's live roster (active) with summary.json history (recent),
// refine active state with the fleet hook then events.jsonl, dedup by
// sessionId, and sort each group by recency.

import { basename } from "path";
import { Agent, AgentState } from "./types";
import { readActiveSessions } from "./sessions";
import { readTranscripts } from "./history";
import { readFleetEntry } from "./fleet";
import { readLiveHint } from "./events";

function repoOf(cwd: string): string {
  return basename(cwd || "") || "?";
}

const STATES: AgentState[] = ["working", "waiting", "done", "idle"];

function asState(s?: string): AgentState | undefined {
  return s && (STATES as string[]).includes(s) ? (s as AgentState) : undefined;
}

export function loadAgents(): { active: Agent[]; recent: Agent[] } {
  const sessions = readActiveSessions();
  const activeIds = new Set(sessions.map((s) => s.sessionId));
  const metas = readTranscripts();

  const active: Agent[] = sessions.map((s) => {
    const m = metas.get(s.sessionId);
    const fleet = readFleetEntry(s.sessionId);
    const hint = readLiveHint(s.sessionId);

    const state: AgentState = asState(fleet?.state) || hint?.state || "idle";

    return {
      sessionId: s.sessionId,
      cwd: s.cwd,
      repo: repoOf(s.cwd),
      title: fleet?.task || m?.title || repoOf(s.cwd),
      live: true,
      state,
      stateReason:
        state === "waiting"
          ? fleet?.stateReason || hint?.stateReason
          : undefined,
      diff: fleet?.diff || undefined,
      lastTool:
        state === "working" ? fleet?.lastTool || hint?.lastTool : undefined,
      mode: fleet?.mode || undefined,
      question: m?.lastMessage || undefined,
      pid: s.pid,
      updatedAt: m?.updatedAt || s.openedAt || 0,
      turns: m?.turns,
      model: m?.model,
    };
  });

  const recent: Agent[] = [];
  for (const m of metas.values()) {
    if (activeIds.has(m.sessionId)) continue;
    if (!m.cwd) continue;
    recent.push({
      sessionId: m.sessionId,
      cwd: m.cwd,
      repo: repoOf(m.cwd),
      title: m.title || repoOf(m.cwd),
      live: false,
      state: "idle",
      updatedAt: m.updatedAt,
      turns: m.turns,
      question: m.lastMessage || undefined,
      model: m.model,
    });
  }

  active.sort((a, b) => b.updatedAt - a.updatedAt);
  recent.sort((a, b) => b.updatedAt - a.updatedAt);
  return { active, recent };
}

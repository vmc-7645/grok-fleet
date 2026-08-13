// Tail a live session's events.jsonl for working/waiting/done without reading
// the multi-MB conversation log. Last 16 KB is enough for the current phase.

import { closeSync, openSync, readSync, statSync } from "fs";
import { join } from "path";
import { AgentState } from "./types";
import { findSessionDir } from "./history";

export interface LiveHint {
  state: AgentState;
  lastTool?: string;
  stateReason?: string;
}

const TAIL = 16 * 1024;

const WORKING_PHASES = new Set([
  "tool_execution",
  "inference",
  "streaming",
  "thinking",
  "responding",
]);

function tailBytes(path: string, max: number): string {
  let fd: number;
  let size: number;
  try {
    size = statSync(path).size;
    fd = openSync(path, "r");
  } catch {
    return "";
  }
  const start = Math.max(0, size - max);
  const buf = Buffer.allocUnsafe(size - start);
  try {
    readSync(fd, buf, 0, buf.length, start);
  } catch {
    return "";
  } finally {
    closeSync(fd);
  }
  return buf.toString("utf8");
}

export function readLiveHint(sessionId: string): LiveHint | undefined {
  const dir = findSessionDir(sessionId);
  if (!dir) return undefined;
  const text = tailBytes(join(dir, "events.jsonl"), TAIL);
  if (!text) return undefined;

  const lines = text.split("\n");
  // First line may be a partial JSON row if we started mid-file.
  let i = 0;
  if (lines.length && !lines[0].startsWith("{")) i = 1;

  let state: AgentState = "idle";
  let lastTool: string | undefined;
  let stateReason: string | undefined;

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    let ev: Record<string, unknown>;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    const type = ev.type;
    if (type === "phase_changed") {
      const phase = String(ev.phase || "");
      if (phase === "permission_prompt") state = "waiting";
      else if (WORKING_PHASES.has(phase)) state = "working";
    } else if (type === "permission_requested") {
      state = "waiting";
      if (typeof ev.tool_name === "string") stateReason = ev.tool_name;
    } else if (type === "permission_resolved") {
      if (state === "waiting") state = "working";
    } else if (type === "turn_started" || type === "loop_started") {
      state = "working";
    } else if (type === "turn_ended") {
      state = "done";
      stateReason = undefined;
    } else if (type === "tool_started") {
      state = "working";
      if (typeof ev.tool_name === "string") lastTool = ev.tool_name;
    } else if (type === "tool_completed") {
      if (typeof ev.tool_name === "string") lastTool = ev.tool_name;
    }
  }

  return { state, lastTool, stateReason };
}

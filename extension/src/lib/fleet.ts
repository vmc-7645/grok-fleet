// Optional enrichment from the fleet hook: ~/.grok/fleet/<sessionId>.json
// (written by helpers/hooks/fleet-register.sh). Adds finer state, the task
// label, diff, and last tool. Live phase from events.jsonl is the default.

import { readFileSync, readdirSync, unlinkSync } from "fs";
import { join } from "path";
import { fleetDir } from "./paths";

export interface FleetEntry {
  state?: string; // working | waiting | done | idle
  stateReason?: string;
  task?: string;
  diff?: string;
  lastTool?: string;
  branch?: string;
  mode?: string;
}

export function readFleetEntry(sessionId: string): FleetEntry | undefined {
  try {
    const j = JSON.parse(
      readFileSync(join(fleetDir(), `${sessionId}.json`), "utf8"),
    );
    return {
      state: typeof j.state === "string" ? j.state : undefined,
      stateReason: j.state_reason || undefined,
      task: j.task || undefined,
      diff: j.diff || undefined,
      lastTool: j.last_tool || undefined,
      branch: j.branch || undefined,
      mode: j.mode || undefined,
    };
  } catch {
    return undefined;
  }
}

export function cleanupStaleFleet(keepIds: Set<string>): number {
  let removed = 0;
  try {
    for (const f of readdirSync(fleetDir())) {
      if (!f.endsWith(".json")) continue;
      if (!keepIds.has(f.replace(/\.json$/, ""))) {
        unlinkSync(join(fleetDir(), f));
        removed++;
      }
    }
  } catch {
    // nothing to clean
  }
  return removed;
}

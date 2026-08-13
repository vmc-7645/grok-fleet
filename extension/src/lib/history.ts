// Read Grok session metadata from ~/.grok/sessions/<enc-cwd>/<id>/summary.json
// (plus optional signals.json). Never open updates.jsonl / chat_history.jsonl
// — those grow to megabytes and OOM the Raycast menu-bar worker.

import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "fs";
import { join } from "path";
import { sessionsDir } from "./paths";

export interface TranscriptMeta {
  sessionId: string;
  cwd: string;
  title: string;
  updatedAt: number; // mtime / last_active_at ms
  turns: number;
  lastMessage: string; // session_summary (not a transcript scrape)
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  contextTokens: number;
  dir: string; // session directory
}

const cache = new Map<string, { mtimeMs: number; meta: TranscriptMeta }>();

const EMPTY = (sessionId: string, dir: string): TranscriptMeta => ({
  sessionId,
  cwd: "",
  title: "",
  updatedAt: 0,
  turns: 0,
  lastMessage: "",
  model: "",
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  contextTokens: 0,
  dir,
});

function parseIso(s: unknown): number {
  if (typeof s !== "string" || !s) return 0;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

function parseSummary(dir: string, sessionId: string): TranscriptMeta {
  const meta = EMPTY(sessionId, dir);
  let summary: Record<string, unknown>;
  try {
    summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  } catch {
    return meta;
  }

  const info = asObj(summary.info);
  if (typeof info?.cwd === "string") meta.cwd = info.cwd;
  else if (typeof summary.cwd === "string") meta.cwd = summary.cwd;

  const title =
    (typeof summary.generated_title === "string" && summary.generated_title) ||
    (typeof summary.session_summary === "string" && summary.session_summary) ||
    "";
  meta.title = title;
  if (typeof summary.session_summary === "string") {
    meta.lastMessage = summary.session_summary.slice(0, 1200);
  }

  meta.turns =
    (typeof summary.num_chat_messages === "number" &&
      summary.num_chat_messages) ||
    (typeof summary.num_messages === "number" && summary.num_messages) ||
    0;

  if (typeof summary.current_model_id === "string") {
    meta.model = summary.current_model_id;
  }

  meta.updatedAt =
    parseIso(summary.last_active_at) || parseIso(summary.updated_at) || 0;

  try {
    const sig = JSON.parse(readFileSync(join(dir, "signals.json"), "utf8"));
    if (typeof sig.contextTokensUsed === "number") {
      meta.contextTokens = sig.contextTokensUsed;
    }
    if (typeof sig.turnCount === "number" && !meta.turns) {
      meta.turns = sig.turnCount;
    }
    if (Array.isArray(sig.modelsUsed) && sig.modelsUsed[0] && !meta.model) {
      meta.model = String(sig.modelsUsed[0]);
    }
  } catch {
    // signals.json is optional
  }

  return meta;
}

export function findSessionDir(sessionId: string): string | null {
  const root = sessionsDir();
  let groups: string[];
  try {
    groups = readdirSync(root);
  } catch {
    return null;
  }
  for (const g of groups) {
    const dir = join(root, g, sessionId);
    if (existsSync(join(dir, "summary.json"))) return dir;
  }
  return null;
}

export function deleteTranscript(sessionId: string): boolean {
  const dir = findSessionDir(sessionId);
  if (!dir) return false;
  try {
    rmSync(dir, { recursive: true, force: true });
    cache.delete(dir);
    return true;
  } catch {
    return false;
  }
}

export function readTranscripts(): Map<string, TranscriptMeta> {
  const out = new Map<string, TranscriptMeta>();
  const root = sessionsDir();
  let groups: string[];
  try {
    groups = readdirSync(root);
  } catch {
    return out;
  }

  for (const g of groups) {
    const groupDir = join(root, g);
    let ids: string[];
    try {
      if (!statSync(groupDir).isDirectory()) continue;
      ids = readdirSync(groupDir);
    } catch {
      continue;
    }
    for (const id of ids) {
      const dir = join(groupDir, id);
      const summary = join(dir, "summary.json");
      if (!existsSync(summary)) continue;
      let mtimeMs: number;
      try {
        mtimeMs = statSync(summary).mtimeMs;
      } catch {
        continue;
      }
      const cached = cache.get(dir);
      let meta: TranscriptMeta;
      if (cached && cached.mtimeMs === mtimeMs) {
        meta = cached.meta;
      } else {
        meta = parseSummary(dir, id);
        if (!meta.updatedAt) meta.updatedAt = mtimeMs;
        cache.set(dir, { mtimeMs, meta });
      }
      out.set(id, { ...meta, updatedAt: meta.updatedAt || mtimeMs });
    }
  }
  return out;
}

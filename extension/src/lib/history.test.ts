import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "grok-fleet-"));
  process.env.GROK_HOME = home;
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  delete process.env.GROK_HOME;
});

describe("readTranscripts", () => {
  it("reads summary.json and never needs a transcript", async () => {
    const { readTranscripts } = await import("./history");
    const sid = "019ffce7-c177-76b0-9b26-cb188bccdf05";
    const dir = join(
      home,
      "sessions",
      encodeURIComponent("/Users/me/Repos/demo"),
      sid,
    );
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "summary.json"),
      JSON.stringify({
        info: { id: sid, cwd: "/Users/me/Repos/demo" },
        generated_title: "Fix the flaky test",
        session_summary: "Investigating a flake in auth",
        num_chat_messages: 4,
        current_model_id: "grok-4.6",
        last_active_at: "2026-08-13T20:00:00.000Z",
      }),
    );
    writeFileSync(
      join(dir, "signals.json"),
      JSON.stringify({ contextTokensUsed: 12345, turnCount: 4 }),
    );

    const metas = readTranscripts();
    const m = metas.get(sid);
    expect(m).toBeTruthy();
    expect(m?.cwd).toBe("/Users/me/Repos/demo");
    expect(m?.title).toBe("Fix the flaky test");
    expect(m?.turns).toBe(4);
    expect(m?.model).toBe("grok-4.6");
    expect(m?.contextTokens).toBe(12345);
    expect(m?.lastMessage).toMatch(/flake/);
  });
});

describe("readLiveHint", () => {
  it("derives waiting from the last permission_prompt", async () => {
    const sid = "sess-wait";
    const dir = join(home, "sessions", "proj", sid);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "summary.json"),
      JSON.stringify({ info: { id: sid, cwd: "/tmp" } }),
    );
    writeFileSync(
      join(dir, "events.jsonl"),
      [
        JSON.stringify({ type: "turn_started" }),
        JSON.stringify({ type: "phase_changed", phase: "tool_execution" }),
        JSON.stringify({
          type: "permission_requested",
          tool_name: "run_terminal_command",
        }),
        JSON.stringify({ type: "phase_changed", phase: "permission_prompt" }),
        "",
      ].join("\n"),
    );
    const { readLiveHint } = await import("./events");
    const hint = readLiveHint(sid);
    expect(hint?.state).toBe("waiting");
    expect(hint?.stateReason).toBe("run_terminal_command");
  });

  it("derives done from turn_ended", async () => {
    const sid = "sess-done";
    const dir = join(home, "sessions", "proj", sid);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "summary.json"),
      JSON.stringify({ info: { id: sid, cwd: "/tmp" } }),
    );
    writeFileSync(
      join(dir, "events.jsonl"),
      [
        JSON.stringify({ type: "turn_started" }),
        JSON.stringify({ type: "tool_started", tool_name: "read_file" }),
        JSON.stringify({ type: "turn_ended" }),
        "",
      ].join("\n"),
    );
    const { readLiveHint } = await import("./events");
    expect(readLiveHint(sid)?.state).toBe("done");
  });
});

describe("readActiveSessions", () => {
  it("skips dead pids", async () => {
    const { readActiveSessions } = await import("./sessions");
    writeFileSync(
      join(home, "active_sessions.json"),
      JSON.stringify([
        {
          session_id: "dead",
          pid: 99999999,
          cwd: "/tmp",
          opened_at: "2026-08-13T20:00:00.000Z",
        },
        {
          session_id: "live",
          pid: process.pid,
          cwd: "/tmp/live",
          opened_at: "2026-08-13T20:00:00.000Z",
        },
      ]),
    );
    const rows = readActiveSessions();
    expect(rows.map((r) => r.sessionId)).toEqual(["live"]);
    expect(rows[0].cwd).toBe("/tmp/live");
  });
});

// The unified agent shape the UI renders. Active agents come from Grok's
// live roster (~/.grok/active_sessions.json), refined by events.jsonl and
// the optional fleet hook (~/.grok/fleet). Recent ones from summary.json
// under ~/.grok/sessions.

export type AgentState = "working" | "waiting" | "done" | "idle";

export interface Agent {
  sessionId: string;
  cwd: string;
  repo: string;
  title: string; // fleet task > generated_title > session_summary
  live: boolean; // true = listed in active_sessions.json with a live pid
  state: AgentState;
  stateReason?: string; // permission tool while waiting
  diff?: string; // git diff --shortstat, when known
  lastTool?: string; // last tool while working
  mode?: string; // default | plan | auto | bypassPermissions
  question?: string; // session summary / last ask
  pid?: number;
  updatedAt: number; // epoch ms
  turns?: number;
  model?: string;
}

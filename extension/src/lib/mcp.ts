// MCP servers via `grok mcp list --json`.

import { run } from "./exec";

export interface McpServer {
  name: string;
  url: string;
  status: string;
  connected: boolean;
  needsAuth: boolean;
}

function fromObj(row: Record<string, unknown>): McpServer | null {
  const name = String(row.name || row.id || "");
  if (!name) return null;
  const url = String(row.url || row.command || row.endpoint || "");
  const status = String(row.status || row.state || "");
  const connected =
    row.connected === true || /connected|ok|ready/i.test(status);
  const needsAuth =
    row.needsAuth === true ||
    row.needs_auth === true ||
    /auth|login|unauthor/i.test(status);
  return {
    name,
    url,
    status: status || (connected ? "connected" : "unknown"),
    connected,
    needsAuth,
  };
}

export async function listMcpServers(): Promise<McpServer[]> {
  let out = "";
  try {
    out = await run("grok", ["mcp", "list", "--json"]);
  } catch (e) {
    out = String((e as { stdout?: string }).stdout || "");
  }
  if (out.trim()) {
    try {
      const j = JSON.parse(out);
      const list = Array.isArray(j) ? j : j.servers || j.mcp_servers || [];
      return list
        .map((row: Record<string, unknown>) => fromObj(row))
        .filter((s: McpServer | null): s is McpServer => !!s);
    } catch {
      // fall through to text parse
    }
  }

  // Text fallback: "<name>: <url> - <status>"
  try {
    out = await run("grok", ["mcp", "list"]);
  } catch (e) {
    out = String((e as { stdout?: string }).stdout || "");
  }
  const servers: McpServer[] = [];
  for (const line of out.split("\n")) {
    const m = line.match(/^(.+?):\s+(\S+)\s+-\s+(.+)$/);
    if (!m) continue;
    const status = m[3].trim();
    servers.push({
      name: m[1].trim(),
      url: m[2].trim(),
      status,
      connected: /connected/i.test(status),
      needsAuth: /needs auth/i.test(status),
    });
  }
  return servers;
}

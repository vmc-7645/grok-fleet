// Grok home + well-known paths. GROK_HOME overrides ~/.grok.

import { homedir } from "os";
import { join } from "path";

export function grokHome(): string {
  const env = process.env.GROK_HOME?.trim();
  if (env) return env.replace(/^~(?=$|\/)/, homedir());
  return join(homedir(), ".grok");
}

export function sessionsDir(): string {
  return join(grokHome(), "sessions");
}

export function activeSessionsPath(): string {
  return join(grokHome(), "active_sessions.json");
}

export function fleetDir(): string {
  return join(grokHome(), "fleet");
}

export function hooksDir(): string {
  return join(grokHome(), "hooks");
}

export function skillsDir(): string {
  return join(grokHome(), "skills");
}

export function configTomlPath(): string {
  return join(grokHome(), "config.toml");
}

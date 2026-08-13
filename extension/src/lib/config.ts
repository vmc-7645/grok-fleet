// Grok config surfaces: config.toml, AGENTS.md, hooks, plugins, version.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { run } from "./exec";
import { configTomlPath, grokHome, hooksDir } from "./paths";

export const configPaths = {
  config: configTomlPath(),
  globalMemory: join(homedir(), "AGENTS.md"),
  grokHome: grokHome(),
};

type Settings = {
  hooks?: Record<string, unknown[]>;
  model?: string;
};

export function readConfigToml(): string {
  try {
    return readFileSync(configPaths.config, "utf8");
  } catch {
    return "";
  }
}

export function readSettings(): Settings {
  const text = readConfigToml();
  const m = text.match(/^\s*default\s*=\s*"([^"]+)"/m);
  return { model: m ? m[1] : undefined };
}

export function hookEvents(): { event: string; count: number }[] {
  const dir = hooksDir();
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  const counts = new Map<string, number>();
  for (const f of files) {
    try {
      const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
      const hooks = j.hooks || {};
      for (const ev of Object.keys(hooks)) {
        const groups = Array.isArray(hooks[ev]) ? hooks[ev] : [];
        const n = groups.reduce(
          (acc: number, g: { hooks?: unknown[] }) =>
            acc + (Array.isArray(g.hooks) ? g.hooks.length : 0),
          0,
        );
        counts.set(ev, (counts.get(ev) || 0) + n);
      }
    } catch {
      // skip
    }
  }
  return [...counts.entries()].map(([event, count]) => ({ event, count }));
}

export async function enabledPlugins(): Promise<string[]> {
  try {
    const out = await run("grok", ["plugin", "list", "--json"]);
    const j = JSON.parse(out);
    const list = Array.isArray(j) ? j : j.plugins || j.installed || [];
    return list
      .map((p: { name?: string } | string) =>
        typeof p === "string" ? p : p.name || "",
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function currentModel(): string {
  return readSettings().model || "default";
}

export function setModel(model: string): void {
  let text = readConfigToml();
  if (!text.trim()) {
    text = model === "default" ? "" : `[models]\ndefault = "${model}"\n`;
    if (text) writeFileSync(configPaths.config, text);
    return;
  }
  if (model === "default") {
    text = text.replace(/^\s*default\s*=\s*"[^"]*"\s*\n?/m, "");
  } else if (/^\s*default\s*=\s*"/m.test(text)) {
    text = text.replace(/^\s*default\s*=\s*"[^"]*"/m, `default = "${model}"`);
  } else if (/^\[models\]/m.test(text)) {
    text = text.replace(/^\[models\]\s*$/m, `[models]\ndefault = "${model}"`);
  } else {
    text = text.replace(/\s*$/, `\n\n[models]\ndefault = "${model}"\n`);
  }
  writeFileSync(configPaths.config, text);
}

export const MODELS = [
  { title: "Default (unset)", value: "default" },
  { title: "Grok 4.6", value: "grok-4.6" },
  { title: "Grok Build", value: "grok-build" },
  { title: "Grok 4.5", value: "grok-4.5" },
];

export function ensureFile(path: string, template: string): string {
  if (!existsSync(path)) writeFileSync(path, template);
  return path;
}

export async function grokVersion(): Promise<string> {
  try {
    return (await run("grok", ["--version"])).trim();
  } catch {
    return "unknown";
  }
}

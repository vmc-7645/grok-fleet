// Custom slash-command skills in ~/.grok/skills/<name>/SKILL.md.
// Disable by renaming SKILL.md → SKILL.md.disabled (Grok also honors
// [skills] disabled in config.toml; this matches the Claude Fleet UX).

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { skillsDir } from "./paths";

export interface Skill {
  name: string;
  path: string;
  dir: string;
  description: string;
  disabled: boolean;
}

function frontmatterDesc(file: string): string {
  try {
    const txt = readFileSync(file, "utf8");
    const fm = txt.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) return "";
    const d = fm[1].match(/^description:\s*(.+)$/m);
    return d ? d[1].trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}

export function listSkills(): Skill[] {
  const root = skillsDir();
  let dirs: string[];
  try {
    dirs = readdirSync(root);
  } catch {
    return [];
  }
  const out: Skill[] = [];
  for (const name of dirs) {
    const dir = join(root, name);
    const active = join(dir, "SKILL.md");
    const off = join(dir, "SKILL.md.disabled");
    let path = "";
    let disabled = false;
    if (existsSync(active)) path = active;
    else if (existsSync(off)) {
      path = off;
      disabled = true;
    } else continue;
    out.push({ name, path, dir, description: frontmatterDesc(path), disabled });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export function toggleSkill(skill: Skill): void {
  const active = join(skill.dir, "SKILL.md");
  const off = join(skill.dir, "SKILL.md.disabled");
  if (skill.disabled) renameSync(off, active);
  else renameSync(active, off);
}

export function createSkill(name: string): string {
  const dir = join(skillsDir(), name);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "SKILL.md");
  if (!existsSync(file)) {
    writeFileSync(
      file,
      `---\nname: ${name}\ndescription: TODO — what this command does and when to use it.\n---\n\n# ${name}\n\nTODO: instructions.\n`,
    );
  }
  return file;
}

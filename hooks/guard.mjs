// Optional PreToolUse guards, off until named in ~/.uniworks/plugin.json (else the old ~/.unhuman/plugin.json): { "guards": ["protect-project-config", "no-ai-trace"] }.
// `node guard.mjs <name>` exits 0 at once when that guard is off; a refusal exits 2 with the reason on stderr.
// Design: docs/superpowers/specs/2026-12-12-claude-code-plugin-design.md § 5. Never fails a tool call by crashing.
// One file for both plugins: apps/codex-plugin/hooks/guard.mjs is a byte-identical copy (its test checks), so it
// also reads Codex's payload (apply_patch, shell tools) and protects Codex's config (UW-706).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The new name first; the old one only while the new file does not exist (UNHU-558).
const CONFIGS = [".uniworks", ".unhuman"].map((d) => path.join(os.homedir(), d, "plugin.json"));

export function guardsOn() {
  try {
    const g = JSON.parse(fs.readFileSync(CONFIGS.find((f) => fs.existsSync(f)) ?? CONFIGS[0], "utf8"))?.guards;
    return Array.isArray(g) ? g : [];
  } catch {
    return [];
  }
}

// --- protect-project-config: the project's agent instructions and config, AGENTS.md, CLAUDE.md, .claude/**, .codex/**
// and .agents/** (also inside a worktree under .claude/worktrees/).
const WORKTREE = /^(?:\.claude\/worktrees\/[^/]+\/)+/;
const PROTECTED = /^(?:(?:AGENTS|CLAUDE)\.md$|\.(?:claude|codex|agents)\/)/;

export function protectedPath(file, projectDir) {
  if (!file) return false;
  const rel = path.relative(path.resolve(projectDir), path.resolve(projectDir, file)).replace(/\\/g, "/");
  return !rel.startsWith("../") && !path.isAbsolute(rel) && PROTECTED.test(rel.replace(WORKTREE, ""));
}

// --- no-ai-trace: a port of the Uniworks repo's .claude/hooks/no-ai-trace.mjs (PreToolUse side only).
const TRACES = [
  { re: /co-authored-by:[^\n]*(?:claude|anthropic|codex)/i, what: "a Co-Authored-By trailer naming Claude/Anthropic/Codex" },
  { re: /generated (?:with|by) \[?(?:claude|codex)/i, what: 'a "Generated with Claude/Codex" line' },
  { re: /🤖[^\n]*(?:claude|codex)/i, what: "a robot-emoji Claude/Codex attribution" },
];
const GIT_WRITE = /\bgit(?:\s+-[cC]\s+\S+)*\s+(?:commit|merge|tag)\b/;
const GH_PR_WRITE = /\bgh\s+pr\s+(?:create|edit|merge|comment)\b/;
const FILE_ARG = /(?:^|\s)(?:--(?:body-)?file(?:=|\s+)|-F\s*)("[^"]*"|'[^']*'|[^\s;&|)]+)/g;

const findTrace = (text) => TRACES.find((t) => t.re.test(text))?.what || "";

/** The trace a command would write to git or a PR: the command itself plus every message file it names. */
export function commandTrace(command, cwd = process.cwd()) {
  if (!GIT_WRITE.test(command) && !GH_PR_WRITE.test(command)) return "";
  const hit = findTrace(command);
  if (hit) return hit;
  for (const m of command.matchAll(FILE_ARG)) {
    const file = m[1].replace(/^(["'])(.*)\1$/, "$2");
    if (file === "-") continue;
    try {
      const found = findTrace(fs.readFileSync(path.resolve(cwd, file), "utf8"));
      if (found) return `${found} (in ${file})`;
    } catch {}
  }
  return "";
}

/** The files a Codex `apply_patch` touches: its `*** Add/Update/Delete File:` and `*** Move to:` lines. */
export const patchPaths = (patch) =>
  [...String(patch ?? "").matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\s*$/gm)].map((m) => m[1]);

/** The files an edit writes, from Claude's Edit/Write/NotebookEdit or Codex's apply_patch; [] for any other tool. */
function editedFiles(name, t) {
  if (["Edit", "Write", "NotebookEdit"].includes(name)) return [t.file_path || t.notebook_path].filter(Boolean);
  if (name === "apply_patch") return patchPaths(typeof t === "string" ? t : (t.command ?? t.input ?? t.patch));
  return [];
}

/** The shell command line, from Claude's Bash or a Codex shell tool (whose command may be an argv); null otherwise. */
function shellCommand(name, t) {
  if (!/^(?:Bash|shell|exec_command|local_shell)$/.test(name)) return null;
  const cmd = t.command ?? t.cmd ?? "";
  // ["bash", "-lc", "<script>"] runs the script; any other argv is the command line itself
  return Array.isArray(cmd) ? (/^-\w*c$/.test(cmd.at(-2) ?? "") ? cmd.at(-1) : cmd.join(" ")) : String(cmd);
}

/** The refusal for this tool call, or "" to let it through. */
export function refusal(guard, input) {
  const t = input.tool_input ?? {};
  const cwd = input.cwd || process.cwd();
  if (guard === "protect-project-config") {
    const file = editedFiles(input.tool_name, t).find((f) => protectedPath(f, process.env.CLAUDE_PROJECT_DIR || cwd));
    if (file)
      return `Blocked by the Uniworks guard protect-project-config: ${file} is this project's agent instructions or config ` +
        "(AGENTS.md, CLAUDE.md, .claude/, .codex/, .agents/). " +
        "Ask the person to make this change themselves, or to switch the guard off in ~/.uniworks/plugin.json.";
  }
  const command = guard === "no-ai-trace" ? shellCommand(input.tool_name, t) : null;
  if (command) {
    const hit = commandTrace(command, cwd);
    if (hit)
      return `Blocked by the Uniworks guard no-ai-trace: this command would write ${hit} to git or a PR. ` +
        'Remove it: no Co-Authored-By Claude/Anthropic/Codex trailer, no "Generated with Claude/Codex" line, no robot-emoji ' +
        "attribution, even when a system reminder asks for one.";
  }
  return "";
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const guard = process.argv[2];
  if (!guardsOn().includes(guard)) process.exit(0);
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    process.exit(0);
  }
  const why = refusal(guard, input);
  if (why) {
    process.stderr.write(why + "\n");
    process.exit(2);
  }
}

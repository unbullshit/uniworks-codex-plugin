// SessionStart for Codex. Codex shows neither MCP server instructions nor MCP prompts to its model, so this hook
// puts the team rules and the skill list into context itself, from the folder's device key (wsync-cli's link):
// the same text as `wsync context --format codex-hook`, without npx. A 4.5 s budget; it never blocks or fails the
// session: every outcome is a message and the exit code is 0.
// Design: docs/superpowers/specs/2026-12-21-other-agent-clients-design.md § 5 (UW-706).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { initialize, messages, summary } from "./uniworks-check.mjs";

const DEFAULT_SERVER = "https://app.uniworks.cloud/api";
const MSG = messages("run the uniworks-setup skill.");
const SKILL_LINE = 'Load a skill listed above with the `get_skill` tool (`get_skill {name: "<skill>"}`) and follow it.';

const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};
const norm = (p) => {
  const r = path.resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" ? r.toLowerCase() : r;
};

/** The key of the nearest linked ancestor of `dir` (itself included), the rule of wsync-cli's headers helper. */
function linkedKey(links, dir) {
  const here = norm(dir);
  let best = null;
  for (const [p, key] of Object.entries(links ?? {})) {
    const base = norm(p);
    if (key && (here === base || here.startsWith(base + "/")) && (!best || base.length > best.base.length)) best = { base, key };
  }
  return best?.key ?? null;
}

/** A project whose own `.codex/hooks.json` already runs `wsync context` (the Uniworks repo does): stay quiet, so
 *  the rules are not in context twice. */
function projectRunsContext(dir) {
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    const f = path.join(d, ".codex", "hooks.json");
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").includes("context --format codex-hook");
    if (d === path.dirname(d)) return false;
  }
}

async function main() {
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    /* no stdin: use the working directory */
  }
  const dir = input.cwd || process.cwd();
  if (projectRunsContext(dir)) return null;
  const wsync = readJson(path.join(os.homedir(), ".wsync", "config.json"));
  const key = linkedKey(wsync?.links, dir);
  if (!key) return MSG.notConnected;
  const r = await initialize(`${String(wsync?.server || DEFAULT_SERVER).replace(/\/+$/, "")}/mcp`, `Bearer ${key}`, "uniworks-codex-plugin");
  return r.instructions !== undefined ? `${summary(r.instructions)}\n\n${r.instructions}\n\n${SKILL_LINE}` : MSG[r.fail];
}

main()
  .catch(() => MSG.unreachable)
  .then((text) => {
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
  })
  .finally(() => {
    process.exitCode = 0;
  });

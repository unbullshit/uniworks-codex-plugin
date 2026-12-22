// Shared by the repo and both plugins. Reuse a local, installed, or npx-cached CLI.
// The hook never starts npm or downloads a package.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

const [client, source] = process.argv.slice(2);
const windows = process.platform === "win32";

function promptBundle(dir) {
  try {
    const { version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const [, major, minor] = /^(\d+)\.(\d+)\./.exec(version) ?? [];
    if (!(Number(major) > 0 || (major === "0" && Number(minor) >= 8))) return;
    const bundle = join(dir, "dist", "wsync.mjs");
    if (existsSync(bundle)) return bundle;
  } catch {
    // A missing or incomplete install is ineligible.
  }
}

function cachedBundle() {
  const defaultCache = windows
    ? join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "npm-cache")
    : join(homedir(), ".npm");
  const cache = join(process.env.npm_config_cache || process.env.NPM_CONFIG_CACHE || defaultCache, "_npx");
  try {
    for (const entry of readdirSync(cache, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const bundle = promptBundle(join(cache, entry.name, "node_modules", "uniworks"));
      if (bundle) return bundle;
    }
  } catch {
    // This user may never have used npx.
  }
}

try {
  const local = fileURLToPath(new URL("../../wsync-cli/dist/wsync.mjs", import.meta.url));
  // npm's Windows shim lives next to node_modules. Run the underlying JS directly.
  const installed = windows
    ? (process.env.PATH ?? "").split(delimiter).filter(Boolean).map((dir) => promptBundle(join(dir, "node_modules", "uniworks"))).find(Boolean)
    : undefined;
  const bundle = existsSync(local) ? local : installed ?? cachedBundle();
  const args = ["prompt", "--client", client, "--source", source];
  const result = spawnSync(bundle ? process.execPath : "uniworks", bundle ? [bundle, ...args] : args, {
    stdio: ["inherit", "pipe", "ignore"], timeout: 1850, killSignal: "SIGKILL",
  });
  if (result.status === 0 && result.stdout.length) process.stdout.write(result.stdout);
} catch {
  // Capture is optional, including when the CLI is missing.
}

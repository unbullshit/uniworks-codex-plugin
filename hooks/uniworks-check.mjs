// One MCP `initialize` against Uniworks with a 4.5 s budget, and the messages for each outcome. Shared by the
// plugin's SessionStart hook and `wsync-cli context` (bundled into it), so every client says the same thing.
// Plain Node >= 22, no dependencies: it ships in the public plugin mirror as is.

export const BUDGET_MS = 4500; // the owner's network sometimes needs ~3 s for initialize; hooks allow 5 s

/** The four messages; `setup` names how this client connects a folder, lower case (e.g. "run /uniworks:setup."). */
export const messages = (setup) => ({
  notConnected: `Uniworks: this folder is not connected — the team rules are not loaded. ${setup[0].toUpperCase()}${setup.slice(1)}`,
  refused: `Uniworks: the key for this folder was refused (revoked or the device was disconnected) — ${setup}`,
  // A timeout proves nothing about the rules: the client's own MCP connection is separate and may well be up.
  slow: `Uniworks is slow to answer (no reply in ${BUDGET_MS / 1000} s). Check /mcp; if it shows connected, the team rules are loaded.`,
  unreachable: "Uniworks is unreachable — the team rules are NOT loaded in this session. Work carefully; /mcp reconnects when it is back.",
});

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Uniworks: connected to <workstream> — N rules, M skills.", counted from the blocks the server writes into its instructions. */
export function summary(instructions) {
  const block = (head) => {
    const i = instructions.indexOf(head);
    return i < 0 ? "" : instructions.slice(i).split("\n\n")[0];
  };
  const rulesBlock = block("Rules of this team");
  const rules = (rulesBlock.match(/^- /gm)?.length ?? 0) + Number(/^\((\d+) more/m.exec(rulesBlock)?.[1] ?? 0);
  const skills = block("Skills — ").match(/^- /gm)?.length ?? 0;
  const ws = /^Workstream: (.+?)\.$/m.exec(instructions)?.[1];
  return `Uniworks: connected${ws ? ` to ${ws}` : ""} — ${plural(rules, "rule")}, ${plural(skills, "skill")}.`;
}

/** The server's instructions, or which of refused / slow / unreachable happened. Never throws. */
export async function initialize(url, auth, client = "uniworks-claude-plugin") {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: client, version: "1" } },
      }),
      signal: AbortSignal.timeout(BUDGET_MS),
    });
    if (res.status === 401 || res.status === 403) return { fail: "refused" };
    const instructions = res.ok ? (await res.json())?.result?.instructions : null;
    return typeof instructions === "string" ? { instructions } : { fail: "unreachable" };
  } catch (err) {
    return { fail: err?.name === "TimeoutError" ? "slow" : "unreachable" };
  }
}

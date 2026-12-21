---
name: uniworks-setup
description: Use when the person asks to set up, connect, check or ready this project for Uniworks in Codex, or when the session-start context says this folder is not connected to Uniworks or its key was refused. Checks the connection, the workstream, its memories (runs onboarding when there are none), the team's rules and skills, the servers the team expects, the plugin's optional guards and Codex's hook trust, then reports what is ready.
---

# Uniworks setup (Codex)

Run the steps in order. Do not stop at the first gap: note it and go on, so the report at the end is complete.
Never ask for a token or key in the chat, and never write one into a file yourself. Change no file in this
step-by-step check unless a step says so and the person has answered.

## 1. Connection

Are the `uniworks` MCP tools available (`mcp__uniworks__wsync_list_memories` and the rest)? On the first turn of a
session Codex may still be starting the server ("startup still pending"): try once more before you call it missing.

- **Yes:** go on.
- **No**, or the session-start context says the key was refused. Connect this folder with a device key: in
  Uniworks, open the Space › Connections and press **Connect a device**. Then the person runs the line it shows,
  here in this folder, with Codex as the client:
  `npx @uniworks/wsync-cli@latest connect XXXX-XXXX --client codex`. It links this folder and registers
  `[mcp_servers.uniworks]` in `~/.codex/config.toml`; the key stays in wsync's own config, read by a helper.
  `npx @uniworks/wsync-cli@latest status` shows the link and the registration per client.

  Then start a new Codex session in this folder and run this skill again. If the tools are still missing, report
  it and skip to step 6.

## 2. Workstream

Call `wsync_workstreams` and name the workstream this folder uses.

## 3. Memories

Call `wsync_list_memories`. If the project has none, call `wsync_onboarding` and follow the procedure it returns to
the end: read the code here and write the first memories. Nothing else runs onboarding.

## 4. Rules and skills

Codex does not show the server's instructions or its MCP prompts to you, so the plugin's session-start hook puts
them into your context: a developer message that starts "Uniworks: connected to …" followed by "Rules of this
team" and "Skills — …". List the `rules/*` it names and the skills.

- No such message: the hook did not run (see step 7) or the folder is not connected (step 1). Call `wsync_list_memories`
  and list the `rules/*` from there instead, and say the rules are not in context at session start.
- Load a team skill with `get_skill {name: "<skill>"}` when its task comes up. Do **not** copy skills into
  `.agents/skills/` or `.codex/`: a second copy drifts. Skills that live in this repository (`.agents/skills/`)
  are listed by Codex itself.

## 5. Servers the team expects

Read the memory `setup/servers` at project scope first (`wsync_read_memory`, `name: "setup/servers"`,
`scope: "project"`), then at workspace scope (`scope: "workspace"`). The servers the team expects are the union of
both lists, for example `notion`. For each one, check that its tools (`mcp__<name>__…`) are available in this
session; `codex mcp list` shows what Codex has configured.

If neither memory exists, say so and ask whether to write it. Only after the person answers with the servers,
write it at project scope (`wsync_write_memory`, `name: "setup/servers"`, `scope: "project"`): a device key may
change only its own workstream's memories, not the workspace's. For a missing server, say where it is configured
(`codex mcp add`, `~/.codex/config.toml`, or the line or link the memory gives). Do not ask for its token.

## 6. Guards

The plugin has two guards, shared with the Uniworks plugin for Claude Code. Both are off until named in
`~/.uniworks/plugin.json`:

```json
{ "guards": ["protect-project-config", "no-ai-trace"] }
```

- `protect-project-config` refuses an edit (`apply_patch`, Edit, Write) of this project's agent instructions and
  config: `AGENTS.md`, `CLAUDE.md`, `.codex/**`, `.agents/**`, `.claude/**`.
- `no-ai-trace` refuses a `git commit|merge|tag` or `gh pr create|edit|merge|comment` whose text, or message file,
  carries an AI co-author trailer (Claude, Anthropic, Codex), a "Generated with Claude/Codex" line or a robot-emoji
  attribution.

Read the file; when it is missing, read the old `~/.unhuman/plugin.json`, which applies until the new file exists.
A missing file means both guards are off. Show which guards are on and ask whether to switch any. Edit the file
only after the person answers, always `~/.uniworks/plugin.json` (copy the old file's keys into it). Keep its other
keys and write valid JSON. A switch applies to the next tool call. If this repository already has its own hook
with the same rule (for example a `no-ai-trace` entry in `.codex/hooks.json`), leave the plugin's guard off, so a
command is not refused twice.

## 7. Hook trust

Codex runs hooks only once they are trusted, and skips untrusted ones **silently**:

- **The plugin's hooks** (session-start context and the guards): trusted in the TUI with `/hooks`. The step 4
  message is the proof that they run; without it, ask the person to open `/hooks` and trust the `uniworks` hooks.
- **This project's own `.codex/` layer**, when the repository has one (`.codex/hooks.json`, `.codex/config.toml`):
  Codex loads it only when the folder is trusted in the user config. Read `~/.codex/config.toml` (or
  `$CODEX_HOME/config.toml`) and look for the repository root, `git rev-parse --show-toplevel`:

  ```toml
  [projects."/absolute/path/to/repo"]
  trust_level = "trusted"
  ```

  Missing: the person trusts the folder when Codex asks at startup, or adds those two lines; then approves the
  project's hooks with `/hooks`. Do not edit `~/.codex/config.toml` yourself. No `.codex/` folder: say "no
  project hooks".

## Report

End with one table, one row per step: **Connection**, **Workstream**, **Memories**, **Rules and skills**,
**Expected servers**, **Guards**, **Hook trust**. Give each row ready / not ready / skipped and one line on what
to do next.

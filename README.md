# Uniworks plugin for Codex

The official [Uniworks](https://uniworks.cloud) plugin for Codex. It:

- puts the team's rules and skill list into context at every session start (Codex shows neither MCP server
  instructions nor MCP prompts to its model), from the folder's device key, and says how to connect when the
  folder is not connected;
- readies a project with the `uniworks-setup` skill: connection, workstream, first memories, the team's rules and
  skills, the servers the team expects, the optional guards and Codex's hook trust.

## Install

Once per machine:

    codex plugin marketplace add unbullshit/uniworks-codex-plugin
    codex plugin add uniworks@uniworks

Then open Codex and trust the plugin's hooks with `/hooks`: Codex skips untrusted hooks without a word.

Connect the folder with a device key: in Uniworks, open the Space › Connections, press **Connect a device** and run
the line it shows in the folder, with Codex as the client:

    npx uniworks@latest connect XXXX-XXXX --client codex

It links the folder and registers `[mcp_servers.uniworks]` in `~/.codex/config.toml`; the key stays in wsync's own
config and is read by a helper, never written to Codex's config.

Start a new session in the folder and ask Codex to run the `uniworks-setup` skill to finish.

## Optional guards

Shared with the Uniworks plugin for Claude Code, and off until switched on in `~/.uniworks/plugin.json` (the old
`~/.unhuman/plugin.json` is read while the new one is missing):

    { "guards": ["protect-project-config", "no-ai-trace"] }

- `protect-project-config` blocks the agent's edits (`apply_patch`, Edit, Write) to the project's `AGENTS.md`,
  `CLAUDE.md`, `.codex/`, `.agents/` and `.claude/`.
- `no-ai-trace` blocks a commit or PR that carries an AI co-author trailer (Claude, Anthropic, Codex) or a
  "Generated with Claude/Codex" line.

## Requirements

Codex and Node ≥ 22. Prompt analytics uses the local CLI build, an installed `uniworks` CLI, or a copy already cached by `npx`. It requires CLI 0.8.0 or later outside this checkout. Release the CLI before or together with the plugins that enable prompt capture. The hooks never download packages.

0.2.0 adds opt-in prompt capture (a `UserPromptSubmit` hook) with a notice at session start; it needs CLI ≥ 0.8.0.

This repository is a mirror. The source lives in the Uniworks monorepo (`apps/codex-plugin`) and is versioned on its
own. `hooks/guard.mjs` and `hooks/uniworks-check.mjs` are copies of the Claude plugin's (`apps/claude-plugin/hooks`):
change them there and copy them over; a test fails while they differ. Release with
`scripts/release-codex-plugin.sh` (`DRY_RUN=1` first) after bumping `.codex-plugin/plugin.json` and `package.json`
together.

To try a local build: `codex plugin marketplace add <path to apps/codex-plugin>`, then
`codex plugin add uniworks@uniworks`.

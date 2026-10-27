# Collabute Desktop

macOS Electron app for meeting recording, transcription display, and calendar reminders.

## Code search: Graphify

Every agent (Claude Code, Codex, Cursor, and any subagent they start) uses Graphify before Read, Grep, or Glob.

1. Ask the Graphify Cloud MCP server first (`graphify`, `https://api.graphify.com/mcp`). It indexes desktop, gateway, and task, so one query covers this repo and the other two.
2. Use the local graph only when the Cloud index can't see what you need: uncommitted edits, or the MCP server is down. Run `graphify query "<question>"`, `graphify path "A" "B"`, `graphify explain "X"`, or `graphify affected "X"` against `graphify-out/graph.json`.
3. Use the graph for architecture, callers, dependencies, and how far a change reaches. Cite the file and line it returns, then open only the lines you are about to change.
4. Put these rules in the prompt of any subagent that explores code.

Git hooks rebuild `graphify-out/` on every commit and checkout (`graphify hook install`). The folder is git-ignored. Run `graphify update .` only when you're relying on the local graph for uncommitted work.

## Backend

- REST via **collabute-gateway**
- Real-time events via **collabute-meeting-service**

## Database

This app does not own PostgreSQL schema. Migrations are generated and applied automatically from **collabute-gateway** on deploy.

Canonical rules: [`../collabute-gateway/AGENTS.md`](../collabute-gateway/AGENTS.md)

Release PRs (`develop` → `master`): follow [`.cursor/skills/create-pr/SKILL.md`](.cursor/skills/create-pr/SKILL.md). If the release needs an in-app feature intro, that skill points at the feature-intro skill.

## Commands

```bash
bun install
bun run dev              # local app → localhost gateway
bun run dev:develop      # local app → DEV gateway (api-dev.collabute.ai, AWS)
bun run dev:prod         # local app → PROD gateway (api.collabute.ai)
bun run build:mac
```

# Collabute Desktop

macOS Electron app (with a Windows build) for meeting recording, live transcripts, dictation, Flow (the voice agent) and calendar reminders. REST goes through **collabute-gateway**; real-time events come from **collabute-meeting-service**. This repo owns no database: schema changes and migrations belong in collabute-gateway (see its AGENTS.md).

## Commands

```bash
bun install
bun run dev              # local app → localhost gateway
bun run dev:prod         # local app → PROD gateway (api.collabute.ai)
bun run build:mac
```

CI (`.github/workflows/checks.yml`) runs typecheck, lint, `i18n:check`, the design-token export check and the rule tests on every PR. Run them before pushing.

## Code search: Graphify

Ask the Graphify Cloud MCP server (`graphify`) before Read, Grep or Glob; it indexes desktop, gateway and task. For uncommitted work, or when it's down, use `graphify query|path|explain|affected` on `graphify-out/graph.json`. Put this rule in the prompt of any subagent that explores code.

## Release PRs

`develop` → `master`: follow `.cursor/skills/create-pr/SKILL.md`.

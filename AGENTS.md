# Collabute Desktop

macOS Electron app for meeting recording, transcription display, and calendar reminders.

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
bun run dev:develop      # local app → develop gateway (Railway)
bun run build:mac
```

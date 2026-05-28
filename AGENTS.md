# Agent Instructions

- Always use `bun` for package and script operations.
- Do not use `pnpm` or `npm`.
- Preferred patterns:
  - `bun install`
  - `bun run <script>`
  - `bun x <binary>`

## Database / migrations

This app has no database. Schema and migration SQL live in **`collabute-gateway`** only.

Railway applies gateway migrations automatically on deploy (`preDeployCommand`). Agents must **not** instruct manual `migrate:prod` or production SQL steps.

See `collabute-gateway/AGENTS.md` and `.cursor/rules/database-migrations.mdc`.

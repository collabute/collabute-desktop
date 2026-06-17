# Design: Connectable MCP Servers ("Connect any tool")

**Date:** 2026-06-17
**Status:** Approved design — ready for implementation planning
**Repos:** `collabute-desktop` (client UI), `collabute-gateway` (proxy), `collabute-meeting-service` (agent + MCP client)

## Summary

Let organizations and individual users connect arbitrary **remote** MCP servers — from a
rich curated catalog or a custom URL — so the in-app AI chat agent can use those servers'
tools during conversations. This matches what Stilla and Claude Desktop do: a small set of
deep native integrations plus an open "connect any MCP server" door. Collabute already has
the native integrations and a working MCP client (`vercel-mcp.client.ts`); this feature
generalizes that into a multi-server, user-connectable capability and wires the discovered
tools through the existing agent tool pipeline.

**Not in scope (deliberately):** local/stdio MCP servers running on the user's machine
(the Claude-Desktop-extension model). The agent is server-side, so remote HTTP/SSE servers
are the natural fit. Local-server support is a clean future add-on (see Future Work).

## Goals

- Org admins can install MCP servers org-wide; individual users can add their own.
- A rich curated catalog (one-click connect) plus an "Add custom server" URL form.
- Support OAuth 2 (browser flow) **and** custom-header / bearer-token auth.
- Discovered tools are first-class in the chat agent: discoverable, authorizable,
  risk-gated, rate-limited, and usable in conversation with a human-in-the-loop confirm
  step for writes.
- Centralized, encrypted credential storage server-side (never on the client).

## Non-Goals

- Local stdio servers (Future Work).
- Re-exposing user-connected tools through Collabute's *own* MCP server endpoint
  (`/api/mcp` in `mcp-settings.tsx`). Out of scope.
- Replacing native integrations (Slack, Teams, calendars). Those stay as-is; this is
  additive for the long tail.

## Context: existing architecture this builds on

**Desktop (`collabute-desktop`):**
- `src/renderer/components/settings/mcp-settings.tsx` — Collabute *as an MCP server*
  (external coding agents connect in). Unrelated surface; we add a sibling for the
  *client* side.
- `src/renderer/hooks/use-mcp-provider-queries.ts` + `McpProviderIntegrationStatus` in
  `src/shared/types/index.ts` — Collabute *as an MCP client*, hardcoded to GitHub +
  PostHog. This is what we generalize.
- `src/main/services/oauth-callback-server.ts` — existing OAuth callback handling, reused.
- `src/renderer/lib/integration-mentions.ts`, `connect-prompt-artifacts.ts` — chat
  `@`-mention + connect-prompt-card patterns, extended.
- Org integration governance: `ORG_LIST_INTEGRATION_SETTINGS` /
  `ORG_UPDATE_INTEGRATION_SETTINGS` with `allowedRoles[]`, reused for org-scoped servers.

**Meeting-service (`collabute-meeting-service`) — the brain:**
- `src/common/clients/vercel-mcp.client.ts` (1,252 lines) — working remote MCP client;
  generalized into a multi-server `McpClientManager`.
- `src/chat/tool-registry.ts` — builds a searchable registry from the authorized tool
  dict; powers `search_tools` / `load_tools` dynamic tool loading (keeps context small).
- `src/chat/tool-authorization.ts` — `filterAuthorizedTools()` gates tools by
  connection/permission.
- `src/chat/tool-risk.ts`, `src/chat/tool-ratelimit.ts` — per-tool risk + rate limits.
- `src/chat/chat.service.ts` — master `tools: Record<string, ToolDefinition>` dict and the
  agent loop; two-phase write pattern (`prepare*` → `PendingAction` in Redis 5-min TTL →
  `confirmAction`).
- `src/chat/pending-action.types.ts` — HITL pending-action union; extended with an external
  MCP call variant.
- `src/chat/injection-guard.ts` — prompt-injection scanning; applied to external tool
  descriptions and results.

## Architecture

```
┌─ DESKTOP (collabute-desktop) ─────────────────────────────┐
│  Catalog grid · "Add custom server" · Manage/status        │
│  OAuth launch (system browser) · IPC → gateway             │
└───────────────────────────────────────────────────────────┘
                          │ REST (via gateway)
┌─ GATEWAY (collabute-gateway) ─────────────────────────────┐
│  Proxies /mcp-servers/* CRUD to meeting-service            │
└───────────────────────────────────────────────────────────┘
                          │
┌─ MEETING-SERVICE (the brain) ─────────────────────────────┐
│  McpServerConfig store (org + user scoped, encrypted creds)│
│  McpClientManager  ← generalized from vercel-mcp.client.ts │
│    • connect (Streamable HTTP/SSE) · OAuth + header auth    │
│    • discover tools · health/validation · OAuth refresh     │
│  Tool pipeline: registry → authorization → risk → ratelimit│
│    • external MCP tools = new "untrusted" trust tier        │
│  Chat agent (chat.service): dict → search/load → prepare/   │
│    confirm → execute → injection-guard results              │
└───────────────────────────────────────────────────────────┘
```

## Data model

New entity `McpServerConfig`, stored in meeting-service. Mirrors the shape of the existing
`McpProviderIntegrationStatus` so desktop types change minimally.

```ts
McpServerConfig {
  id: string
  scope: 'org' | 'user'          // ownership
  orgId: string
  userId: string | null          // null when scope='org'
  catalogId: string | null       // null = custom server
  displayName: string
  serverUrl: string              // remote Streamable HTTP / SSE endpoint
  transport: 'http' | 'sse'
  authType: 'oauth' | 'header' | 'none'
  encryptedCredentials: string | null   // OAuth tokens or header secret; encrypted at rest
  authConfig: { headerName?: string } | null
  status: 'pending' | 'active' | 'error' | 'disconnected'
  trustTier: 'verified' | 'community' | 'custom'   // drives risk gating
  enabled: boolean
  allowedRoles: string[]         // org scope only — reuses IntegrationSettings pattern
  discoveredTools: { name: string; description: string; isWrite: boolean }[]  // cached
  lastValidatedAt: string | null
  lastValidationError: string | null
  connectedBy: string | null
  createdAt: string
  updatedAt: string
}
```

**Scoping & runtime resolution:**
- Org-scoped configs are visible to all members; `allowedRoles` + `enabled` gate which
  roles may actually invoke (reusing `ORG_*_INTEGRATION_SETTINGS`).
- User-scoped configs belong to one user; only that user's chat sessions see them.
- At chat runtime, authorized external tools =
  `org configs (enabled, role-permitted)` ∪ `this user's configs`, all `status='active'`.

**Credentials:**
- Secrets (OAuth tokens, header values) are encrypted at rest in meeting-service and
  **never** returned to the desktop client — status responses carry booleans/metadata only
  (matching current `McpProviderIntegrationStatus`, which has no token field).
- OAuth refresh handled server-side by `McpClientManager`.

**Trust tier:**
- `verified` — catalog entries vetted by Collabute → normal gating.
- `community` — catalog, third-party → confirm-on-write.
- `custom` — user-pasted URL → confirm-on-every-call by default.

## Backend: `McpClientManager`

Generalize `vercel-mcp.client.ts` → `src/common/clients/mcp-client.service.ts`:

- `connect(config)` — Streamable HTTP / SSE; OAuth bearer or custom-header injection.
- `discoverTools(config)` — list tools; cache into `discoveredTools`; namespace each as
  `mcp__<configId>__<toolName>` to prevent collisions; classify read vs write.
- `executeTool(configId, toolName, args)` — with timeout + normalized errors.
- `validate(config)` / health checks → update `status`, `lastValidationError`.
- `refreshOAuth(config)` — server-side token refresh.

Per-config connection pooling/caching mirrors the existing Vercel client lifecycle.

## Agent runtime consumption (what makes them usable in chat)

External tools must plug into **every** stage of the existing agent loop in
`chat.service.ts`:

| Stage | Today (native) | External MCP tools |
|---|---|---|
| Master tool dict | static `tools: Record<string, ToolDefinition>` | Per-request inject active external tools as `mcp__<configId>__<tool>`, MCP JSON-schema → `ToolDefinition` |
| Authorization | `filterAuthorizedTools()` | Extend: external tool passes only if config `active` + (org-role-permitted \| user-owned) |
| Discovery for model | `buildToolRegistry()` → `search_tools`/`load_tools` | External tools auto-registered → dynamic discovery keeps context small with 100s of tools |
| Intent routing | `TOOL_GROUPS` buckets | New `external` bucket so routing surfaces them for relevant intents |
| Writes (HITL) | `prepare*` → `PendingAction` (Redis, 5-min TTL) → `confirmAction` | New `prepareExternalMcpCall` → `PendingExternalMcpCall` → `confirmAction` executes via `McpClientManager` |
| Step budget | extra budget for search→load→call | Bump so external load+call doesn't exhaust steps |
| Results | fed back to model | Run external results through `injection-guard.ts` before re-entering context |

**Write/confirm path (the key addition):** external write tools never execute directly. A
generic `prepareExternalMcpCall` stages a `PendingExternalMcpCall` (server + tool + args,
shown to the user for review); `confirmAction` then executes it via `McpClientManager`.
Reads execute directly; whatever the trust tier deems a write goes through prepare/confirm.
This reuses the existing human-in-the-loop machinery rather than inventing a new flow.

**Desktop conversation wiring:**
- `integration-mentions.ts` — extend `IntegrationMentionProvider` so connected MCP servers
  are `@`-mentionable in chat.
- `connect-prompt-artifacts.ts` — if the agent wants a tool from a not-yet-connected
  catalog server, emit a connect-prompt card (existing pattern) instead of failing.

## Security / trust model

Motivated by researched tool-poisoning success rates of 60–72% against major LLM agents.

1. **Trust tiers** gate auto-execution: `verified` → normal; `community` → confirm writes;
   `custom` → confirm all calls (user sees tool + args before run).
2. **`injection-guard.ts`** runs on external tool *descriptions* (at discovery time —
   poisoning lives in the description) and *results* (before re-entering context).
3. **Subagent isolation** — external tools run in a constrained context, not the main
   agent's full trust scope (Stilla's approach).
4. **Org admin governance** — `allowedRoles` + `enabled`; admins can disable any
   user-added server org-wide.
5. **No silent scope creep** — newly discovered tools on an already-connected server start
   disabled-pending-review, not auto-live.
6. **Per-config rate limits** via `tool-ratelimit.ts` — defense against a rogue server
   hammering downstream APIs.

## Desktop UI

New `src/renderer/components/settings/mcp-servers-settings.tsx` (sibling to
`mcp-settings.tsx`):
- Rich **catalog grid** with categories (Dev, CRM, Analytics, Productivity, …) — one-click
  connect.
- **"Add custom server"** form: URL + auth type + header name/secret (or OAuth).
- **Manage** dialog: status, discovered-tool list, trust badge, disconnect; admin toggle +
  `allowedRoles` for org scope.
- OAuth launched via the existing `oauth-callback-server.ts`.

New IPC channels mirror the existing `*_MCP_CONNECT/DISCONNECT/STATUS` naming, plus
list/create/update/delete for multiple servers and scopes.

## Catalog

Static config shipped in-app: `src/renderer/lib/mcp-catalog.ts` —
`{ id, name, logo, category, serverUrl, authType, trustTier, description }[]`. Versioned
with the app; no backend dependency to start. Can migrate to backend-managed later if the
catalog needs to change without a release.

## Testing

- Unit: `McpClientManager` against a mock MCP server (connect, discover, execute, error,
  OAuth refresh).
- Unit: `filterAuthorizedTools` external cases (org role-permitted, user-owned, inactive).
- Unit: trust-tier → risk mapping; read-vs-write classification → prepare/confirm routing.
- Unit: `injection-guard` on poisoned tool descriptions and results.
- Integration: one e2e connect → discover → invoke (read) and one prepare → confirm →
  execute (write) happy path.

## Rollout

1. Backend first: `McpServerConfig` store + `McpClientManager` + pipeline wiring + tests.
2. Gateway proxy routes.
3. Desktop: types, IPC, hooks, settings UI, catalog.
4. Chat wiring: mentions + connect-prompt artifacts.
5. Ship custom-URL + header auth path; enable OAuth; then populate the rich catalog.

## Future Work

- Local/stdio MCP servers hosted by the desktop app (Claude-Desktop-extension model),
  proxied to the server-side agent. Design `McpClientManager`'s transport interface so this
  can be added without reworking the pipeline.
- Backend-managed catalog (update without an app release).
- Re-exposing connected tools through Collabute's own `/api/mcp` server endpoint.

## Open decisions deferred to implementation

- Exact encryption mechanism for `encryptedCredentials` (reuse whatever
  meeting-service uses for existing integration tokens).
- Whether read-vs-write classification comes from MCP tool annotations (if the server
  provides them) or a heuristic + per-tool override.

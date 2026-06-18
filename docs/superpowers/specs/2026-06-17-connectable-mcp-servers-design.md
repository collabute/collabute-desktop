# Design: Connectable MCP Servers ("Connect any tool")

**Date:** 2026-06-17
**Status:** Approved design — ready for implementation planning
**Repos:** `collabute-desktop` (client UI), `collabute-gateway` (proxy), `collabute-meeting-service` (agent + MCP client)

## Summary

Let organizations and individual users connect arbitrary **remote** MCP servers — from a
rich curated catalog or a custom URL — so the in-app AI chat agent can use those servers'
tools during conversations. This matches what Stilla and Claude Desktop do: a small set of
deep native integrations plus an open "connect any MCP server" door. Collabute already has
the native integrations and a working MCP-over-JSON-RPC client
(`mcp-tool-bridge.client.ts`, used for PostHog); this feature generalizes that into a
multi-server, user-connectable capability and wires the discovered tools through the
existing agent tool pipeline.

**Credential ownership (important):** meeting-service stores **no** secrets — every
integration's credentials live in `collabute-gateway`, and meeting-service mints
short-lived tokens per-request over internal HTTP (`API_GATEWAY_URL` +
`INTERNAL_SERVICE_KEY`), exactly as `mcp-tool-bridge.client.ts` does today via
`/internal/mcp/token`. Therefore `McpServerConfig` + OAuth flows + encrypted secrets live
in the **gateway**; meeting-service only ever sees non-secret config plus a minted token.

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
- `src/common/clients/mcp-tool-bridge.client.ts` — working MCP-over-JSON-RPC client
  (PostHog): POSTs `tools/list` and `tools/call` to the gateway, mints tokens via
  `/internal/mcp/token`, and exposes `buildPosthogTools(...)` that returns
  `Record<string, ToolDefinition>` merged into the agent's tool dict. This is the real
  template — generalized into a multi-server `McpClientManager`.
- `src/common/clients/vercel-mcp.client.ts` — despite the name this is a REST client, not
  MCP; not the template, but a reference for the gateway-token + allow-list pattern.
- Persistence is **Drizzle ORM + Postgres** (`src/database/schema/*.ts`); but no secrets
  are stored here (see Credential ownership above).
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
┌─ GATEWAY (collabute-gateway) — owns config + secrets ─────┐
│  McpServerConfig store (org + user scoped, encrypted creds)│
│  OAuth flows · /internal/mcp/* token mint + active-list     │
│  External CRUD API for desktop (/mcp-servers/*)             │
└───────────────────────────────────────────────────────────┘
                          │ internal HTTP (mint token, list active servers)
┌─ MEETING-SERVICE (the brain) — holds no secrets ──────────┐
│  McpClientManager ← generalized from mcp-tool-bridge.client│
│    • per-request: fetch active servers + minted tokens      │
│    • connect (JSON-RPC over HTTP) · discover tools           │
│  buildExternalMcpTools(...) → Record<string, ToolDefinition>│
│  Tool pipeline: registry → authorization → risk → ratelimit│
│    • external MCP tools = new "untrusted" trust tier        │
│  Chat agent (chat.service): dict → search/load → prepare/   │
│    confirm → execute → injection-guard results              │
└───────────────────────────────────────────────────────────┘
```

## Data model

New entity `McpServerConfig`, stored in the **gateway** (alongside other integration
credentials). Meeting-service never persists it — at runtime it fetches a **non-secret
projection** (everything except `encryptedCredentials`) plus a freshly minted token via the
internal endpoint. The shape mirrors the existing `McpProviderIntegrationStatus` so desktop
types change minimally.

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
- Secrets (OAuth tokens, header values) are encrypted at rest in the **gateway** and
  **never** returned to the desktop client — status responses carry booleans/metadata only
  (matching current `McpProviderIntegrationStatus`, which has no token field).
- OAuth flows + refresh handled by the gateway. Meeting-service requests a short-lived
  token per chat request via `/internal/mcp/*`, mirroring `mcp-tool-bridge.client.ts`.

**Trust tier:**
- `verified` — catalog entries vetted by Collabute → normal gating.
- `community` — catalog, third-party → confirm-on-write.
- `custom` — user-pasted URL → confirm-on-every-call by default.

## Backend: `McpClientManager`

Generalize `mcp-tool-bridge.client.ts` → `src/common/clients/mcp-client.service.ts`. It is a
multi-server MCP-over-JSON-RPC client that talks through the gateway (it holds no secrets):

- `listActiveServers(ctx)` — internal HTTP to gateway → active `McpServerConfig`
  projections (non-secret) for this org + user.
- `mintToken(ctx, configId)` — internal HTTP to gateway → short-lived token (mirrors the
  existing `mintToken()` to `/internal/mcp/token`).
- `discoverTools(ctx, config)` — JSON-RPC `tools/list`; cache into `discoveredTools`;
  namespace each as `mcp__<configId>__<toolName>`; classify read vs write (from MCP tool
  annotations when present, else heuristic + override).
- `executeTool(ctx, configId, toolName, args)` — JSON-RPC `tools/call`; timeout +
  normalized errors.
- `buildExternalMcpTools(ctx)` — returns `Record<string, ToolDefinition>` (the
  `{ description, inputSchema, execute }` shape) for all active servers, to be merged into
  `buildTools(...)` exactly like `mcpToolBridge.buildPosthogTools(...)` is today.

Validation/health and OAuth refresh are the gateway's responsibility; meeting-service
reflects `status`/`lastValidationError` from the projection it fetches.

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

Meeting-service uses **Jest** (`pnpm test`, config inlined in `package.json`); the dominant
pattern is direct instantiation + hand-rolled `jest.fn()` mocks (see
`home-chat-history.service.spec.ts`, `tool-authorization.spec.ts`).

**Blocker — the test runner is currently broken** (verified 2026-06-17): a version skew
(`jest-runtime@30.4.2` vs `jest-mock`/`@jest/*@30.4.1`) makes *every* suite fail to run with
`this._moduleMocker.clearMocksOnScope is not a function`. **Phase 1 Task 1 fixes this** via
a `pnpm.overrides` entry aligning the jest packages to `30.4.2`, so the rest of the TDD plan
can actually run its tests. Until then, validation falls back to `npx tsc --noEmit` +
`pnpm build`.

- Unit: `McpClientManager` against a mocked gateway HTTP client (list active servers, mint
  token, discover, execute, error normalization).
- Unit: `filterAuthorizedTools` / `authorizeToolAccess` external cases (org role-permitted,
  user-owned, inactive/disconnected).
- Unit: trust-tier → risk mapping; read-vs-write classification → prepare/confirm routing.
- Unit: `injection-guard` (`checkForInjection`) on poisoned tool descriptions and results.
- Integration: one connect → discover → invoke (read) and one prepare → confirm → execute
  (write) happy path.

## Rollout (phase plans)

1. **Phase 1 — meeting-service:** `McpClientManager` (against a mocked gateway client) +
   `buildExternalMcpTools` + authorization/risk/ratelimit wiring + `prepareExternalMcpCall`
   / `confirmAction` branch + injection-guarding + tests. Defines the internal gateway
   contract it depends on.
2. **Phase 2 — gateway:** `McpServerConfig` store (Drizzle/whatever gateway uses) +
   encrypted credentials + OAuth flows + `/internal/mcp/*` (mint token, list active) +
   external `/mcp-servers/*` CRUD. Implements the contract Phase 1 mocked.
3. **Phase 3 — desktop:** types, IPC, hooks, settings UI, catalog.
4. **Phase 4 — chat wiring:** mentions + connect-prompt artifacts.

Within the slices: ship custom-URL + header auth first; enable OAuth; then populate the
rich catalog.

## Future Work

- Local/stdio MCP servers hosted by the desktop app (Claude-Desktop-extension model),
  proxied to the server-side agent. Design `McpClientManager`'s transport interface so this
  can be added without reworking the pipeline.
- Backend-managed catalog (update without an app release).
- Re-exposing connected tools through Collabute's own `/api/mcp` server endpoint.

## Open decisions deferred to implementation

- Exact encryption mechanism for `encryptedCredentials` (reuse whatever the **gateway**
  uses for existing integration tokens — Phase 2 decision).
- Exact internal contract shape for `/internal/mcp/*` (list-active + mint-token) — pinned
  in Phase 1 as the mocked interface, implemented in Phase 2.
- Whether read-vs-write classification comes from MCP tool annotations (if the server
  provides them) or a heuristic + per-tool override.

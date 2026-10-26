# Flow's agents on this Mac (Codex, Claude, Grok)

Status: plan, 2026-10-25. Owner: desktop + meeting-service.

## Goal

Flow hands real work to the agent CLIs the user already has on their Mac, the
way T3 Code drives them: Codex, Claude (Agent SDK) and Grok Build. The CLI's
model does the thinking on the user's own plan, so these runs cost us no
tokens. Flow stays the voice, the notch, the approvals, and the hands (the
user's Chrome and, later, Mac apps).

"Hey Flow, get Codex to fix the flaky upload test" → Codex runs in the repo on
the Mac → the notch shows progress and asks before anything risky → Flow says
"PR 318 is up, all checks passing."

## What we build on

- `agent_jobs` (gateway owns the schema) already has `executor = 'mac_app'`
  (unused today), plus `status`, `steps`, `approval`, `result`,
  `spokenSummary`, `usage`. Jobs show in the notch tray through
  `AgentJobsService` (desktop `src/main/services/voice/agent-jobs-service.ts`)
  and the `agent-job:updated` push.
- Notch approve/deny buttons already map to job actions
  (`agent-jobs-service.ts:323`, `src/main/index.ts:326`).
- Client tools: the server calls desktop tools over the chat stream
  (`client-tool-bridge.service.ts`, desktop `client-tool-executor.ts`). These only
  work during a live chat stream, so local agents need their own channel (below).
- Cloud coding agents (Cursor, Tembo, Devin) via gateway adapters
  (`src/implementation/adapters/`) stay as they are. Local agents become another
  executor beside them, not a replacement.
- Nothing on the desktop hosts an MCP server or spawns an agent CLI today.

## The three adapters (desktop main process)

| | Codex | Claude | Grok Build |
|---|---|---|---|
| How we drive it | `codex app-server` over stdio (newline JSON-RPC) | `@anthropic-ai/claude-agent-sdk` `query()` | `grok agent stdio`: ACP via `@agentclientprotocol/sdk` `ClientSideConnection` |
| Start | `initialize` → `initialized` → `thread/start` → `turn/start` | `query({ prompt, options })`, streaming input mode | `initialize` → `session/new` (cwd, mcpServers) → `session/prompt` |
| Progress | `item/started`, `item/completed`, `item/agentMessage/delta`, `turn/completed` | `SDKMessage` stream (assistant, partials, `result`) | `session/update` notifications |
| Steer / stop | `turn/steer`, `turn/interrupt` | `streamInput()`, `interrupt()` | new `session/prompt`, `session/cancel` |
| Approvals | server requests such as `item/permissions/requestApproval` (exact shapes from `generate-ts`) | `canUseTool` + `PreToolUse` hook | `session/request_permission` |
| Our tools | MCP server in thread config | in-process `createSdkMcpServer` | `mcpServers` in `session/new` |
| Auth | user's ChatGPT login (Codex's own) | user's Claude subscription login. Per the user, Anthropic OK'd subscription use with the Agent SDK; get that in writing and link it here | user's xAI login (Grok's own) |
| Stability | app-server is marked experimental | GA SDK | ACP is stable; Grok Build is new |

All three sit behind one interface:

```ts
interface LocalAgent {
  id: "codex" | "claude" | "grok";
  detect(): Promise<{ installed: boolean; version?: string; signedIn?: boolean; path?: string }>;
  start(run: { jobId: string; task: string; cwd: string; mode: "code" | "computer"; tools: FlowToolsHandle }): LocalRun;
}
interface LocalRun {
  events: AsyncIterable<RunEvent>; // progress | message | tool | approval | file_change | done | error
  steer(text: string): Promise<void>;
  interrupt(): Promise<void>;
  answer(approvalId: string, allow: boolean): Promise<void>;
}
```

Rules every adapter follows:

- **Clean child environment.** Spawn with an allowlisted env (PATH, HOME, LANG,
  the CLI's own config vars). Never pass ours (`AI_GATEWAY_API_KEY`, Collabute
  tokens).
- **Find the binary like a shell would.** GUI apps don't get the login shell's
  PATH. Resolve with `zsh -lc 'command -v codex'`, then the known spots
  (`~/.local/bin`, `/opt/homebrew/bin`, `~/.grok/bin`).
- **Use the user's own install for Claude.** Point
  `pathToClaudeCodeExecutable` at it so the SDK uses the user's own login.
- **Pin protocols.** Generate Codex bindings with `codex app-server generate-ts`
  for the version we test. Check versions at startup: if a CLI is older than
  the minimum we support, say "update Codex" rather than guessing.
- **Safe defaults.**
  - Codex: `workspaceWrite` sandbox, `onRequest` approvals.
  - Claude: `permissionMode: "default"`, with `disallowedTools` rules for
    destructive commands.
  - Grok: never `--always-approve`.
- **Git and network.** `git push`, opening PRs, and anything outside the
  project folder always ask first.
- **Keep the Mac awake.** Hold `powerSaveBlocker` while a run is active.
- **Concurrency.** At most two local runs at once, matching the job workflow's
  limit.

## Flow's tools for the agents ("flow-hands" MCP server)

The agents think; Flow's tools act. One MCP server in the desktop main
process, exposed to every run:

- **Browser:** `browser_open`, `browser_snapshot`, `browser_click`,
  `browser_type`, `browser_read`, through the same executor Flow in Chrome uses.
  The same policy applies: no password or payment fields, and sends and submits
  go through approval.
- **`ask_user(question, options)`:** shows a notch card, or Flow speaks it, and
  returns the answer.
- **`notify(text)`:** a progress line in the notch.
- **Later (phase 6):** Mac Accessibility tools (`ax_tree`, `ax_press`, `ax_set_value`)
  from the Swift notch helper. These never move the cursor.

How each agent connects:
- **Claude:** the in-process SDK server.
- **Codex and Grok:** a streamable-HTTP MCP endpoint on `127.0.0.1` with a random
  port and a per-run bearer token, revoked when the run ends.

## Server wiring (meeting-service, gateway)

1. **Presence.** On socket connect, and whenever it changes, the desktop reports
   `localAgents: [{ id, version, signedIn }]` plus `projects` (below). The
   meeting-service keeps this in Redis with a TTL. The chat request
   `clientCapabilities` also gets a `localAgents` field.
2. **Tool `delegateToAgent`** `{ agent: "codex"|"claude"|"grok"|"auto", task,
   project?, mode }`. It is offered only when the user's Mac is online and has a
   signed-in agent. It creates an `agent_jobs` row with `executor: 'mac_app'` and
   `detail.agent`; the jsonb `detail` field means no new column is needed. Then it
   emits `local-agent:start` to the user's desktop socket and answers right away:
   "On it, Codex has it."
3. **Desktop reports back** through `POST /api/agent-jobs/:id/events`:
   - progress
   - steps
   - `needs_you`, with the approval question
   - result (summary, PR URL, files changed)
   - usage

   The existing `agent-job:updated` push keeps the notch, chat and phone in sync.
   The finish line Flow speaks is written by the existing `jobDoneLine`.
4. **Approvals stay on the Mac.** The adapter blocks on the user's answer, so
   approvals are answered locally. The job row is only updated so other screens
   show "waiting for you". The existing notch `approve:<id>` and `deny:<id>`
   buttons resolve the adapter's pending request, then update the server.
5. **Voice steering.** "Tell Codex to add a test too" calls `steerAgentJob(jobId,
   text)`, which sends `local-agent:steer` and then `run.steer()`. "Stop it" uses
   the existing cancel, which sends `local-agent:stop` and then `run.interrupt()`.
6. **Routing.** Code work in a known repo goes to a local agent if the Mac is
   online, then to a cloud agent (Cursor, Devin). Web tasks behind a login go to
   Flow in Chrome; long or unattended work goes to boat. Record the choice and
   the reason on the job, as M6.4 already asks.

## Projects

"Fix the flaky upload test" needs a folder. On first use, Settings → Agents
on this Mac → Projects: the user adds folders. We read each folder's git remote
so Flow can match project names and repos. If only one project matches, use it.
If several match, ask in the notch. Remember the last project used per
conversation.

## Settings: "Agents on this Mac"

A new section in Integrations, next to the cloud coding-agent cards
(`integrations-settings.tsx`):

- One row per agent: installed or not, version, signed in or not, and a toggle.
- Not installed: an "Install" link to the vendor's install page. Signed out:
  "Sign in", which opens the CLI's own login.
- Preferred agent for code: Auto, Codex, Claude or Grok.
- Autonomy: "Ask before edits" or "Ask before commands, git push and PRs"
  (default). There is no "never ask" option.
- Projects list.
- Branding: show Claude as "Claude Agent" or "Claude", never "Claude Code"
  (Agent SDK branding rules).

## Notch and voice

- **Job row:** "Codex · fixing the upload test", with a progress bar and the
  latest step.
- **Approval card:** "Codex wants to run `bun test upload.spec.ts`" or "Push branch
  fix/upload-test?", with Allow and Deny buttons. Flow says it out loud when
  voice is active.
- **Done:** Flow reads the result ("PR 318 is up. All checks passing."), and the
  row links to the PR or to the changed files.
- **Errors:** "Codex hit your plan's limit, try again in 2 hours." "Claude is
  signed out." "Your Mac went to sleep." Short, true, and spoken.

## Phases

| Phase | What | Done when |
|---|---|---|
| **L0 Spikes** (2 days) | From Electron main, for each CLI: start a run, stream it, get one approval, call one flow-hands tool, interrupt. Prove subscription auth works from the dev app and from a packaged, signed build (PATH, keychain prompts). Prove the Agent SDK runs inside Electron (spawned binary, asar unpack). | A one-page note per CLI with versions, quirks and auth results |
| **L1 Desktop core** (3 days) | `LocalAgentsService`, detection, the 3 adapters, run registry, clean env, logs, powerSaveBlocker, the 2-run limit | Unit tests per adapter against recorded transcripts; a manual run per CLI |
| **L2 flow-hands MCP** (2 days) | In-process server for Claude, token-protected local HTTP endpoint for Codex and Grok; browser tools, `ask_user`, `notify` | Each CLI opens a page in Chrome through Flow and reads it back |
| **L3 Server wiring** (3 days) | Presence, `delegateToAgent`, `mac_app` jobs, `local-agent:*` socket events, `/agent-jobs/:id/events`, the line Flow speaks when done | A voice request becomes a job on the Mac, progress shows on DEV, Flow speaks the result |
| **L4 Notch and voice UX** (2 days) | Job row, approval card, steer, stop, error lines | The full "fix the flaky test" demo by voice, without touching the keyboard |
| **L5 Settings and projects** (2 days) | The "Agents on this Mac" section, projects, preferred agent, autonomy | A new user can set it up from Settings alone |
| **L6 Computer mode** (3 days) | `mode: "computer"`: the agent gets browser and Accessibility tools for non-code tasks ("fill this form in Safari", "file this expense in the Concur app") | 5 scripted tasks pass with the cursor never moving |
| **L7 Hardening** (2 days) | Crash recovery (job marked failed with a reason), CLI updates mid-run, sleep and wake, two runs at once, telemetry (runs, approvals, failures per agent), a feature flag for staged rollout | A week of dogfooding with no stuck jobs |

About 3–4 weeks in total. L0 decides whether all three CLIs make the first
release: if one CLI fails its spike, it ships later instead of blocking the
other two.

## Costs

- **Model tokens:** none from us for local runs; they use the user's plan.
- **Server:** a few job events per run, so negligible.
- **Usage display:** we record usage for display only: Claude's `total_cost_usd`
  estimate, and Codex token counts. Grok reports none.

## Risks

- **Terms.** Codex app-server is marked experimental and "not supported for
  production", so pin a tested version and fall back gracefully. Grok's
  third-party terms are unchecked. Claude's subscription OK should be in writing.
- **Protocol drift.** The CLIs update themselves often. Mitigate with
  version-pinned bindings, contract tests on recorded transcripts, and a "this
  version isn't supported yet" path.
- **Power.** These agents have a shell on the user's Mac. Mitigate with
  sandboxed and ask-first defaults, a clean env, project-scoped working
  folders, approval before push or PR, and prompt-injection-aware policy on
  browser content.
- **Reach.** Only users who have installed a CLI can use this. That's fine for
  the developer launch; consumers keep connectors, Flow in Chrome and boat.

## Open questions

1. First release: all three, or Codex + Claude first, with Grok after its
   spike?
2. Default autonomy: is "ask before commands, git push and PRs" right, or
   should edits ask too?
3. Should Flow open the PR itself (through the agent's `gh`), or only push the
   branch and let our GitHub App open it?
4. Should a local run fall back to the cloud agent (Cursor or Devin) when the
   Mac goes offline mid-run, or just pause?

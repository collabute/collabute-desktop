# Local agents L0: findings

2026-10-25. The design and phases are in `2026-10-25-local-agents-design.md`.

The code lives in `src/main/services/local-agents/`. Each adapter implements
`LocalAgent` (`types.ts`). `LocalAgentsService` caps the app at two runs at a
time and keeps the Mac awake while one is running.

## How to run the check

- **Outside Electron:** `bun scripts/local-agents-l0.ts [codex|claude|grok ...]`.
  The report is written to `/tmp/flow-l0-report.json`.
- **Inside the app:** start it with `COLLABUTE_LOCAL_AGENTS_CHECK=1`. Add
  `COLLABUTE_LOCAL_AGENTS_CHECK_AGENTS=claude,grok` to limit which agents run.
  The report is written to `~/Library/Logs/<product>/local-agents-l0.json`.
- **Scenarios:**
  1. `fix_test`: a throwaway git repo with a failing test. The agent has to
     run the test, fix `math.js`, re-run the test, and call Flow's `notify`.
  2. `interrupt`: a run of slow commands that we interrupt at the first
     command step.
- **Unit tests:** `bun test src/main/services/local-agents/`. These cover the
  JSON-RPC peer, the run channel, environment scrubbing, the Flow tools
  endpoint (token required), Grok's helpers and the service limits. They also
  include a fake `codex app-server` that speaks the generated v2 shapes, so the
  whole Codex adapter is tested without a login.

## Results

| | Codex 0.163.0 | Claude 2.1.310 (Agent SDK 0.3.310) | Grok Build 1.0.70 |
|---|---|---|---|
| Detect (installed, version, signed in) | ✅ via app-server `account/read` | ✅ via `claude auth status` | ✅ via `grok models` |
| fix_test, bun | ⏳ the user isn't signed in to Codex yet | ✅ 15s | ✅ 14–16s |
| interrupt, bun | ⏳ | ✅ 4s | ✅ 8s |
| fix_test and interrupt, dev Electron app | ⏳ | ✅ 11s / 4s | ✅ 14s / 9s |
| Signed packaged app (Developer ID, hardened runtime), launched through LaunchServices | ⏳ | ✅ 16s / 4s | ✅ 15s / 8s |
| Fake app-server (protocol, approval, MCP over HTTP with token, interrupt, signed out) | ✅ 5 tests | n/a | n/a |
| Real CLI accepts our Flow-tools config and token | ✅ connected with `Bearer <token>` from the env var | ✅ in-process SDK server | ✅ ACP `mcpServers` http |

### Codex (`codex app-server`, stdio JSON-RPC)

- **Protocol bindings.** Generated with `codex app-server generate-ts`.
  - Approvals arrive as server requests: `item/commandExecution/requestApproval`
    and `item/fileChange/requestApproval`. We answer `accept`, `acceptForSession`
    or `decline`. Legacy `execCommandApproval` and `applyPatchApproval` are
    handled too.
  - Steering uses `turn/steer`, which needs `expectedTurnId`.
  - Interrupting uses `turn/interrupt`. `turn/completed` then arrives with
    `status: "interrupted"`.
- **Flow tools.** We pass them through `-c mcp_servers.flow.url=...` plus
  `bearer_token_env_var`, so the token never appears in the process arguments.
  `tool_timeout_sec=900` covers `ask_user`, which waits on a person.
  Codex reports the server's state in `mcpServer/startupStatus/updated`.
  If our server fails, the adapter emits a `warning` event.
- **The user's own MCP servers load into the run too** (aws-mcp, graphify,
  workos). That matches how Codex behaves in their terminal.
- **Defaults.** Sandbox `workspace-write`, approval policy `untrusted`, and
  `developerInstructions` carrying Flow's rules.
- **Sign-in.** `thread/start` succeeds even when signed out, so the adapter
  checks `account/read` first and fails with "Codex is signed out".
  `CodexAgent.signIn(openUrl)` drives `account/login/start` with
  `{type: "chatgpt"}`. That returns an `authUrl` and finishes on
  `account/login/completed`; this is what the Settings "Sign in" button will call.
- **Pending:** a live run, which needs the user to run `codex login`.

### Claude (Agent SDK `query()` with the user's `claude` binary)

- **It runs on the subscription.** We set `pathToClaudeCodeExecutable` to the
  user's install and leave every provider key out of the env. The init message
  then reports `apiKeySource: "none"` and the run uses the claude.ai login.
  `total_cost_usd` is the SDK's estimate (about $0.13–0.21 per run here),
  not a charge to us.
- **Approvals.**
  - Everything goes through `canUseTool`. Read-only tools and Flow's own tools
    are allowed inside the callback, not through `allowedTools`. Bare
    `allowedTools` entries skip the callback, and the SDK warns
    `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED` about it.
  - "Allow for this run" is offered for edits but not for Bash.
- **Settings.** `settingSources` is `["user", "project", "local"]`, so the
  user's own settings and the project's CLAUDE.md apply, as in their terminal.
  We still set `permissionMode: "default"` explicitly.
- **Flow tools** use the in-process `createSdkMcpServer` and show up as
  `mcp__flow__notify` and `mcp__flow__ask_user`.
- **Steering** uses streaming input: each steer queues another user turn, and
  the run ends after the last result.
- **The ESM-only SDK works in our CJS main bundle.** The Vite SSR build bundles
  it, and the `createRequire(import.meta.url)` it uses survives.
- **Model and branding.** The model was the user's default (claude-opus-5-5).
  The UI must say "Claude" or "Claude Agent", never "Claude Code".

### Grok Build (`grok agent stdio`, ACP via `@agentclientprotocol/sdk` 2.0.2)

- **Calls.** `initialize`, then `session/new` with an http `mcpServers` entry
  (Grok advertises `mcpCapabilities.http`), then `session/prompt`. Updates
  arrive as `session/update`, and `session/cancel` interrupts.
- **ACP has no system prompt.** Flow's instructions lead the first prompt.
- **Steering is queued** for the next turn, because ACP can't add input to a
  running turn.
- **Permissions.** We never pick `allow_always`, since Grok may save that to
  the user's config. "Allow for this run" is tracked on our side per tool kind.
  Flow's own tools (`flow__*`) are auto-allowed.
- **Quirks fixed:**
  - Grok writes replies to its own internal requests (`skills-reload`,
    `workflows-reload`) to stdout. We drop responses with string ids before the
    ACP client sees them, which stops the "unknown request" log noise.
  - Tool calls carry names such as `run_terminal_command` and `search_replace`,
    often without `kind`. `stepKindOf` maps them.
- **Usage:** Grok reports no token usage.

## Packaged app

The app was built with `bun run package` using the DEV environment, signed with
the Developer ID and hardened runtime and the release entitlements (not
notarized), and launched with `open -n … --env COLLABUTE_LOCAL_AGENTS_CHECK=1`.
Through LaunchServices the app gets launchd's bare PATH, so finding the
binaries depends on the login-shell PATH lookup in `binaries.ts`.

Result: all four checks pass for Claude and Grok (`packaged: true`). The
CLIs were found through the login-shell PATH, Claude still reported
`apiKeySource: "none"` (subscription), and no keychain prompt blocked the
runs. Each CLI reads its own credentials, so our app never touches them.

## Decisions carried into L1

- One CLI process per run, stopped when the run ends. There are no
  long-lived daemons yet.
- Our keys never reach the agents: their environment is an allowlist
  (`agentEnv`). Our own processes and secrets stay with us.
- Codex: the minimum supported version is 0.163.0. Re-run `generate-ts` and
  the L0 check before raising it.

## L1: desktop core

- **Run registry (`LocalAgentsService`).**
  - The service is the single reader of each adapter's events.
  - Every run gets a `runId`, an optional `jobId`, and a `RunSnapshot` with:
    state (`running`, `needs_you`, `completed`, `interrupted`, `failed`),
    last step, step count, pending approval, summary, error, warnings and usage.
  - `stream()` replays history (last 500 events), then follows live events, so
    the notch, Settings and the job sync can each read the same run.
  - `onChange` fires with a fresh snapshot on every event.
  - `findByJob` maps a server `agent_jobs` row to its run.
  - The last 20 finished runs stay in memory.
- **Logs.** Each run writes JSONL to `<logs>/local-agents/`: a header with the
  snapshot, then one line per event. The 50 newest files are kept.
- **Detection** is cached for a minute. Concurrent callers share one check, and
  `status({ refresh: true })` forces a new one.
- **Steering, measured live:**
  - Claude folds a steer sent mid-turn into the running turn, so only one
    result comes back. Counting turns hung until the timeout. Now the run
    waits 4s after a result that followed a steer, and ends unless a new turn
    starts.
  - Grok runs steers as the next ACP turn.
- **Tests (bun):**
  - A recorded Claude SDK transcript (`fixtures/claude-fix-test.json`).
  - A fake Grok agent built on the ACP SDK's agent side: permission, Flow tool
    over MCP, cancel, foreign responses.
  - A fake Codex app-server.
  - Registry tests: snapshots, replay, two readers, logs, the detection cache,
    the concurrency limit, keep-awake.
- **Grok step titles.** The first `tool_call` is titled with the bare tool name
  (`run_terminal_command`, `read_file`, `use_tool`), and the details sit in
  `rawInput`. `grokStepTitle` turns those, and Grok's later titles such as
  "Execute `x`" or "Edit `/long/path`", into notch lines like Claude's:
  "Ran `node test.js`", "Read math.js", "Edited math.js", "Used flow notify".
  Approval titles get the same shortening ("Run …", "Edit math.js"). Updates
  without a title or kind keep what the first `tool_call` said.
- **Grok service stalls.** Twice in about ten runs, Grok finished the work
  (test fixed, notify sent) and then took 3–6 minutes to end its turn. A
  timestamped protocol log showed nothing pending on our side, and the same
  task ran in 15s right after. L7 adds a "no progress for N minutes" warning so
  Flow can tell the user rather than sit silent. The 6-minute run timeout
  already stops it in the end.
- **Debugging.** `COLLABUTE_LOCAL_AGENTS_DEBUG=1` prints every raw Grok
  `session/update`, with a timestamp, to stderr.

## L3: Flow starts jobs on the Mac

- **The loop.**
  1. The desktop reports `local-agents:presence` (agents, versions, signed in, project names and repos) on its notification socket.
  2. Flow's `delegateToAgent` makes a `mac_app` job and sends `local-agent:start`.
  3. `LocalAgentJobs` runs the agent in the project folder.
  4. The desktop reports to `POST /api/agent-jobs/:id/events`.
  5. The server writes the line Flow speaks.
  6. Approve, deny and cancel go server → Mac as `local-agent:decision` / `local-agent:stop`. A decision names the approval it answers, so a late answer can't approve the next one.
- **Check:** `COLLABUTE_LOCAL_AGENTS_L3_CHECK=claude bun run dev:develop` (or `grok`).
  - It makes a throwaway `flow-l3-demo` repo with a failing test and adds it as a project.
  - It sends the voice turn "Get Claude to fix the failing test in my flow-l3-demo project."
  - It approves through the API, as the notch does, then follows the job to its end.
  - It writes `<logs>/local-agents-l3.json`.
- **Results on DEV, 2026-10-25:**

  | Agent | Result | Time | Approvals | Flow said at the start | Flow said at the end |
  |---|---|---|---|---|---|
  | Claude | pass | 20s | 2 | "On it, Claude has it." | "Your flow-l3-demo test is fixed. The add function was subtracting instead of adding… on a new branch, not yet committed." |
  | Grok | pass | 33s | 3 | "On it. Grok has the failing test in flow-l3-demo…" | "The failing test is fixed… uncommitted on the fix-add-implementation branch." |

  Both agents worked on a new branch, as the job instructions ask.
- **Found along the way:**
  - The gateway's SSE proxy expects `done` or `error` to end a stream. Voice turns end with `reply`, so it appends "The AI response ended unexpectedly" to every voice turn. The notch stops reading at `reply` and never shows it, but the gateway logs a false error each turn. Fix it in the gateway (treat `reply` as terminal).
  - Claude asked to approve read-only commands (`cat math.js`). Fixed in L4: plain read-only commands are allowed without asking.

## L4: notch and voice

- **Fewer interruptions** (`run-policy.ts`).
  - Plain read-only shell lines (`cat`, `ls`, `rg`, `git status/diff/log`…, joined with `;`, `&&` or `|`) run without asking. Anything with redirects, substitutions or writing flags still asks.
  - Edits inside the project folder go ahead unless Autonomy is "Ask before edits". Paths are compared after resolving symlinks: macOS `/var` is `/private/var`, and Claude reports the real path.
  - Agents are told to read with their file tools, not `cat`.
  - Result: the fix check went from 3 spoken questions to 2 (create a branch, run the tests).
- **Error lines** (`friendlyRunError`):
  - "Codex hit your plan's limit. It resets in 2 hours."
  - "Claude is signed out on this Mac. Sign in again from Settings."
  - "Grok took too long, so I stopped it."
- **Lost runs.** Presence carries `activeJobs`. The server fails Mac jobs that no connected Mac is running, with a line Flow says:
  - "The Collabute app closed while Claude was working, so it stopped."
  - "Your Mac went offline while Claude was working, so it stopped." This one waits three minutes when no Mac is connected.
- **Voice reaches the run.** Each voice turn was a new chat, so "Tell Claude to also…" started a second job and "Stop Claude" found nothing. The prompt now names the runs in progress. New `answerAgentJob` takes a yes or no given in conversation.
- **Checks on DEV, 2026-10-25:**
  - `COLLABUTE_LOCAL_AGENTS_L3_SCENARIO=steer_stop`: pass in 18s. "Get Claude to add a subtract function…", then "Tell Claude to also add a multiply function with a test." (the Mac got `steer`), then "Stop Claude." (cancelled; Flow said "Stopped. Claude's run … has been cancelled"). The question was answered with "yeah, go ahead" through the notch's yes/no reader.
  - `lost_start`, then a hard kill (SIGKILL), then `lost_check`: pass. On relaunch the job failed with "The Collabute app closed while Claude was working, so it stopped."
  - `fix` re-run: pass in 32s, with 2 questions.
- **Notch.** The job row, approval card (Allow/Deny), spoken questions and the finish line come from the existing agent-jobs tray, unchanged. Flow's own `notify`/`ask_user` steps are no longer shown twice.

## L5: Settings and projects

- **Where.** Settings → Dictation, under the voice rows (next to Flow in Chrome and the cloud browser): a new "Agents on this Mac" section (`local-agents-settings.tsx`).
- **Each agent row** shows whether it is installed and signed in, the account and the version.
  - Not installed: "Install" opens the vendor's page (Codex: developers.openai.com/codex/cli, Claude: docs.claude.com setup, Grok: docs.x.ai/build).
  - Signed out: "Sign in". Codex uses its app-server browser sign-in. Claude and Grok open Terminal on `claude auth login` / `grok login`, via a `.command` file, so macOS doesn't ask to control Terminal.
  - Signed in: a toggle. Turned-off agents leave the presence, so Flow won't use them.
- **Use first for code:** Any, Claude, Codex or Grok. It is sent as `preferred` in the presence.
- **Ask me before:** "Commands, pushes and PRs" (default; edits inside the project go ahead) or "Edits and commands".
- **Projects:**
  - Found git repos (sorted; search folders themselves don't count) plus "Add folder".
  - Hover to remove; a found project stays hidden.
  - "Look in Documents" turns on searching Documents and Desktop, and macOS asks for permission then. Dev builds always search there, and the button is hidden.
- **Checked in the dev app through CDP:** the section renders with the real state: Claude and Grok signed in, Codex signed out. Toggling Grok and changing the preferred agent are saved to `local-agents-settings.json` and restored.

## L6: computer mode

- **Mac apps through Accessibility.** The notch helper answers `{"type":"ax"}` requests (`Accessibility.swift`):
  - `apps`, and `open` (an app, or a URL in it, without activating it).
  - `tree`: the front window as numbered elements.
  - `describe`, `press` (AXPress), `set_value` (AXValue).
  - `mouse` (for checks) and `trusted`.
  - Nothing moves the cursor or types into the focused app. Password fields are never read or filled.
- **Agent tools:** `mac_apps`, `mac_open`, `mac_read`, `mac_fill`, `mac_press`. A press whose label sends, pays, books or deletes waits for the user's OK. Agents are told never to use AppleScript or anything that moves the mouse.
- **Computer-mode jobs.** Server `delegateToAgent` takes `mode: "computer"`. These jobs need no project: they run in `<userData>/agent-workspace` with the browser and Mac app tools.
- **Found the hard way:**
  - With the screen locked, macOS hides every window from Accessibility. `AXWindows` returns the application element, and hit-testing fails with -25200. System Events sees no windows either. The helper now answers `SCREEN_LOCKED` so agents can say so.
  - My first test read, before the fix, walked the menu bar. Pressing "7" and "6" there hit Calculator menu items rather than keypad keys. Reads now start at a real window, skip the menu bar and never visit an element twice.
- **Check:** `COLLABUTE_LOCAL_AGENTS_L6_CHECK=claude bun run dev:develop` runs five voice tasks (Calculator 128×47, a TextEdit note, the httpbin form in Safari, the open apps, Safari's page title), checks each by reading the app, and samples the cursor every 300ms.
- **Locked-screen run on DEV, 2026-10-26: pass in 23s.** When the screen is locked, the L6 check runs the whole path instead. "Get Claude to work out 128 times 47 with the Calculator app on my Mac…" became a computer-mode job (the Mac got `start` with `mode: "computer"`; "Claude started in computer mode"). The Mac tools reached the helper, which answered `SCREEN_LOCKED`. Flow ended with: "Your Calculator check is done, but your Mac was locked, so I couldn't use its buttons. By hand, 128 times 47 is 6,016." The five real-app tasks still need an unlocked screen.
- **Real apps on DEV, 2026-10-26: pass, all five tasks, cursor never moved.** The cursor was sampled 245 times, with no software moves and no hand moves. Each task was checked by reading the app ourselves:

  | Task | Time | What Flow said at the end |
  |---|---|---|
  | Calculator 128 × 47, pressing its buttons | 19s | "128 times 47 equals 6,016 in Calculator." The display reads "128 × 47" / "6,016". |
  | TextEdit: new document with "Flow was here", unsaved | 16s | "Flow was here is in an unsaved document that's still open." |
  | Safari: httpbin form, name and size, submit | 21s | "The page confirmed the order for Flow check, medium size." It asked first: "Claude wants to press "Submit order" in Safari. Allow it?" |
  | Which apps are open | 8s | "Eight apps are open, and Safari is the one in front." |
  | Safari's page title | 11s | "It has no real title; the page address is httpbin.org/post." |

  Fixed on the way:
  - The reader hid the value of a labelled static text, so Calculator's display ("Edit field" = "6,016") was missing.
  - The cursor check now tells the user's hand from software. The helper reports the hardware mouse idle time, which software moves don't reset, and only cursor moves while the physical mouse was still count against the agent.

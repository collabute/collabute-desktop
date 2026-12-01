# Voice agent: design

Collabute as a personal, voice-first way of working. You talk, the agent does the job in the background, and it reports back by voice. "Wispr Flow, but it also does the work."

Build plan and progress log: [`../plans/2026-10-22-voice-agent.md`](../plans/2026-10-22-voice-agent.md).

## Principles

1. **Voice in, glance out.** Talking is the input. Results are a one-line spoken report plus a card in the notch. Nothing long is read aloud.
2. **Two gestures, never one magic button.** Hold `fn` to dictate (text at the cursor, nothing else ever happens). Double-tap `⌘` to talk to the agent. We already shipped one-gesture routing and turned it off because it saved ordinary dictation as memory (`src/main/services/dictation/route-transcript.ts:5`).
3. **Never take the user's mouse.** Background work runs in a hidden local browser, in a boat.dev VM, or through APIs. The foreground is only touched when the user asks.
4. **APIs before DOM before pixels.** Use connectors first, then DOM browser automation, then screenshot computer use. Each step down costs more and is less reliable. Model tokens are about 99% of job cost (a VM-minute is ~$0.0003).
5. **Risky actions ask first.** Read, search and draft run freely. Send, post, book, pay and delete need approval (voice "yes", or ⏎), with an undo window afterwards.
6. **Seamless means no clarifying questions.** Memory and context (the frontmost app, the selection, the current meeting) answer "which Ali? which deck?" before the agent would have to ask.

## Locked decisions (2026-10-22)

| Area | Decision | Why |
|---|---|---|
| Gestures | Hold `fn` = dictate, double-tap `⌘` = agent | Explicit intent; see principle 2 |
| Sandbox | **boat.dev** VMs for cloud jobs | Full Linux VMs with Chrome, fork from snapshot, 60fps desktop, per-second billing ($0.018/h small). EU regions only, so latency only matters for the live view |
| Voice out (TTS) | **ElevenLabs Eleven v4 Turbo** (`eleven_v4_turbo`), WebSocket streaming, voice **Sarah** (`EXAVITQu4vr4xnSDxMaL`) | #1 on the Artificial Analysis TTS arena (Elo 1335, Oct 2026). ~100ms inference and ~150ms to first audio. $0.04 per 1K chars. AI Gateway TTS returns whole files with no streaming, so it can't meet the latency target |
| TTS fallback | `google/gemini-3.8-flash-tts` via AI Gateway (Elo 1278, ~$16.5/1M chars) | Cheaper, already on our gateway key; used only if ElevenLabs is down |
| Dictation STT | **Keep `microsoft/mai-transcribe-2-streaming`** (AI Gateway, already wired: `api/ai/voice-token` → `experimental_streamTranscribe` in `use-composer-voice.ts`). The M0 bake-off against ElevenLabs Scribe v2 Realtime only confirms it on our own audio | MAI-Transcribe-2 is #2 on Artificial Analysis STT (2.0% AA-WER), speed factor 307, ~$1.67/1000 min. Scribe v2 Realtime: 2.2% WER, ~150ms, $0.39/h, so we'd only switch if our clips show a clear accuracy win. ZDR can be off (user decision) |
| Dictation cleanup | `anthropic/claude-haiku-5.5` via OpenRouter (the existing provider in `openrouter-provider.ts`), 400ms budget, skipped for short utterances | Removes filler, fixes self-corrections, applies app-specific style, spells names from memory |
| Agent brain | **Reuse meeting-service `ChatService.streamChat`** with a new `surface: "voice"` (a voice system-prompt block plus a spoken-summary output). The existing router, tool groups, MCP bridge, prepare/confirm approvals and desktop client-tool bridge all stay | Building a second agent loop would fork 17k lines of tool logic |
| Models | Quick turns: `anthropic/claude-haiku-5.5` (today's chat default). Delegated jobs: `anthropic/claude-opus-5.5`. Computer-use loops: `anthropic/claude-sonnet-5.5`. All via OpenRouter | Latency for spoken turns, quality for background jobs; re-measure in the M6 spike |
| Job runtime | **Inngest** (already runs schedules and implementations) with `step.waitForEvent` for needs-you pauses (approvals, desktop client tools) | Durable steps and waiting for a human are what Inngest provides; no need for BullMQ |
| Notch HUD | **Native SwiftUI `NSPanel`** in a new helper app, talking to Electron over stdio JSON (same pattern as `native/CollabuteAudio`) | 120Hz spring animations; transparent Electron windows stutter when resized |
| Audio playback | In an Electron renderer, the same one that captures the mic | Chromium echo cancellation only cancels audio played from the same renderer, so the follow-up mic can stay open while TTS plays through speakers |

## Architecture

```
            ┌───────────────────────── Desktop (Electron main) ─────────────────────────┐
 fn hold ──▶│ HotkeyService (CGEventTap: flagsChanged + fn)                              │
 ⌘⌘     ──▶│   │                                                                        │
            │   ▼                                                                        │
            │ VoiceSession (capture worklet → streaming STT via AI Gateway)              │
            │   ├─ mode=dictate ─▶ DictationFinisher (cleanup LLM) ─▶ Inserter (AX/⌘V)   │
            │   └─ mode=agent ──▶ ContextSnapshot ─▶ api/chat/voice-turn (SSE)          │
            │                                                                            │
            │ NotchBridge ◀──stdio JSON──▶ CollabuteNotch.app (SwiftUI NSPanel)          │
            │ SpeechPlayer (renderer, ElevenLabs WS via gateway token)                   │
            │ LocalExecutor (hidden browser-service, AX/AppleScript app actions)         │
            └───────────────▲──────────────────────────────────────────▲────────────────┘
                            │ REST                                     │ WebSocket (job events)
            ┌───────────────┴──── Gateway (auth, routing, schema, tokens) ─┴────────────────┐
            │ api/ai/voice-token (STT, AI Gateway) · cloud TTS (retired 2026-12)            │
            │ agent_jobs schema (Drizzle) · api/agent-jobs (list/approve/cancel)            │
            │ inbox + Socket.IO /ws push (agent-job:updated) · memory (Neo4j)               │
            └───────────────┬───────────────────────────────────────────────────────────────┘
                            │ routes.json proxy / internal calls
            ┌───────────────┴──── Meeting service (agent brain) ────────────────────────────┐
            │ ChatService.streamChat(surface:"voice") → router → TOOL_GROUPS → confirmAction │
            │ VoiceTurnController  POST api/chat/voice-turn (SSE: text, spoken, job)         │
            │ Inngest agent-job.workflow: headless streamChat + waitForEvent(needs-you)      │
            │ executors: connectors │ client-tool bridge → desktop │ boat VM (SandboxProvider)│
            └───────────────────────────────────────────────────────────────────────────────┘
```

## Gestures

| Gesture | Behaviour |
|---|---|
| Hold `fn` | Dictate while held; finish and insert on release. A tap under 200ms is ignored (that's an ordinary fn press). |
| `fn` + `space` while holding | Hands-free lock: keep dictating after release, and finish on the next `fn` tap. |
| Double-tap `⌘` | Start agent listening. It ends on 900ms of silence (VAD), on another `⌘` tap, or on `esc`. |
| `esc` during either | Cancel and discard. |
| Holding `⌘⌘` (the second tap held) | Push-to-talk agent: ends on release. |

**fn on macOS.** By default the Globe/fn key opens the emoji picker or Apple dictation. A listen-only tap can't swallow it. Onboarding checks `defaults read com.apple.HIToolbox AppleFnUsageType` and, if it isn't `0` (Do Nothing), shows a one-step guide to System Settings → Keyboard → "Press 🌐 key to: Do Nothing". The existing combo shortcut stays as a fallback for keyboards without fn.

## Dictation v2

What exists today (reuse, don't rewrite): the `SystemDictationController` (`src/main/services/dictation/system-dictation.ts:64`), the koffi CGEventTap worker (`mac-command-tap.ts`), the streaming STT hook `useComposerVoice` (24 kHz PCM worklet → `experimental_streamTranscribe`), the clipboard + ⌘V inserter that the ⌘ listener can't hear (`paste-text.ts`, `post-command-v.ts`), quota and paywall (`dictation-quota-client.ts`), history, and the `type:"panel"` overlay (`system-dictation.ts:544`). What's missing: fn support (the tap only knows ⌘/⌃/⌥/⇧), hold-to-talk (it only toggles today), cleanup, and AX insertion.

1. Key down: notch goes to `dictating`, the mic opens, and audio streams to STT. Pre-warm the STT socket when fn goes down so the first word isn't lost. Keep a 300ms ring buffer so speech that starts with the key isn't clipped.
2. While speaking: the notch shows a one-line **live caption** (the last ~8 words) under the notch. We don't type partial text into the target app.
3. Key up: STT finalizes, then the cleanup LLM runs with `{transcript, appBundleId, windowTitle, selectedText?, personalVocabulary[]}`, then text is inserted.
   - Style comes from the app: Slack/Messages are casual with no trailing period on one-liners; Mail/Docs are full sentences; editors and terminals are literal, with no rewriting.
   - It handles self-corrections ("Tuesday, no, Thursday" becomes "Thursday"), spoken punctuation, and lists.
   - Skip cleanup for 3 words or fewer. If cleanup takes longer than 400ms, insert the raw final text.
4. Insertion: first try `AXUIElementSetAttributeValue(focused, kAXSelectedTextAttribute)`, which doesn't touch the clipboard. Fall back to the existing clipboard + ⌘V path (`paste-text.ts`).
5. Latency target: key up to text inserted in **≤ 500ms at p50 and ≤ 900ms at p95**.
6. Personal vocabulary: contact names, company terms and project names from memory, sent as STT keyterms where supported, and always to the cleanup prompt.

## Agent voice loop

1. `⌘⌘`: the notch goes to `agentListening` (colour orb). Capture a `ContextSnapshot`: frontmost app, window title, URL (browsers, via AppleScript), selected text (AX), the active meeting, and a screenshot (only if the user has turned on "Let the agent see my screen").
2. When speech ends, POST `api/chat/voice-turn {transcript, context, conversationId?}` (gateway → meeting service, SSE).
3. `streamChat(surface:"voice")` adds a voice routing step to the existing router. It returns `intent ∈ {answer, remember, act_now, delegate}`.
   - `answer`: memory and connector read, then a ≤ 2 sentence reply.
   - `remember`: write to memory, then reply "Got it."
   - `act_now`: a short tool loop under 10s (draft a reply, create a ticket). Risky tools pause for approval.
   - `delegate`: create an `agent_job` and reply "On it. I'll tell you when it's done."
4. The reply streams back as text, then TTS, then playback. The notch shows `speaking`.
5. **Follow-up window:** for 5s after playback, the mic stays open with VAD (not in meetings, and only with echo cancellation on). Speech continues the same conversation. Silence closes it.
6. Barge-in: `⌘⌘`, `esc`, or the user speaking during playback stops TTS immediately.

Spoken reply style (system prompt rule): **result, one detail, an optional offer, ≤ 25 words.** Never read lists, URLs or IDs. Say "it's in your email", not the confirmation number.

## Local executors (desktop)

- **Background browser:** today `browser-service.ts` attaches each tab as a `WebContentsView` to the **main window**, sharing the `persist:collabute-browser` session, and drives it over CDP (`agent-page.ts`). For background jobs, add a hidden host `BrowserWindow` (`show:false`, never focused) that owns the agent's views, with the same session so logins carry over. The existing policy (sensitive fields, submit clicks, approved origins in `client-tool-executor.ts:76`) stays. A submit becomes a needs-you approval instead of a refusal. `browserAgentEnabled` (default false, `src/main/index.ts:187`) must be on.
- **Mac apps:** new client tools `macAppList`, `macAppRead` (AX tree snapshot of a window, by bundle id), `macAppAct` (AXPress, set value) and `macAppleScript` (allowlisted scripts per app: Notes, Reminders, Calendar, Mail, Messages, Finder). They never move the cursor or focus a window. Same risk classes as other tools.

## Jobs

`agent_jobs` (gateway schema): `id, user_id, conversation_id, title, status (queued|running|needs_you|done|failed|cancelled), executor (connector|local_browser|boat|mac_app), plan jsonb, steps jsonb[], approval jsonb, result jsonb, spoken_summary, sandbox_id, usage jsonb (tokens, vm_seconds, cost_usd), created_at, started_at, finished_at`.

- The schema lives in the gateway (`src/database/schema/agent-jobs.ts`, then `pnpm run db:generate` for a forward migration). The meeting service copies the schema file for types.
- The runner is an Inngest workflow `agent-job.workflow.ts` in the meeting service. It runs headless `streamChat` the way `ScheduleAgentRunner` does (`chat/schedule-agent-runner.service.ts`), with two additions:
  - When a `prepare*` tool needs confirmation, the job goes to `needs_you`, emits an event, and calls `step.waitForEvent("agent-job/approval", {match: "data.jobId", timeout: "24h"})`.
  - Desktop client tools (`browser*`, `macApp*`) go through the existing Redis client-tool bridge. When the desktop isn't connected, the job waits in `needs_you` with reason `desktop_offline`, or moves to boat if the site doesn't need the user's login.
- Push: on every status change the meeting service calls the gateway internal endpoint, which emits `agent-job:updated` on the Socket.IO `/ws` connection (alongside `inbox:notification`). Finished jobs also create an inbox item, so they show up in the Done feed. The desktop polls `GET api/agent-jobs?active=1` when it reconnects.
- The client-tool bridge's 60s result TTL is fine for a single step. Long local browser runs are split into steps.

### boat executor

- **Golden image per user:** a boat VM with Chrome, where the user signs into the sites they choose through the live desktop view (a one-time "Connect sites" flow). It is snapshotted and stopped.
- **Each job:** `boat fork` the golden snapshot, run, then delete the fork. Logins the job refreshes aren't written back in v1.
- **Control:** Playwright over CDP into the VM's Chrome (DOM first). Fall back to screenshot computer use (`computer_toolset_20260801`) with xdotool when the DOM isn't enough.
- **Live view:** "Watch ▸" in the notch tray opens the boat desktop stream in an Electron window.
- Limits: a 30-min TTL per job, at most 2 concurrent VMs per user, and a budget cap per job.
- **Spike findings (2026-10-22, trial account, small VM):**
  - The image is Ubuntu 24.04 with Chrome 151, Node, Python and xdotool already installed, on X display `:0`. Creating a VM takes **1.9s**.
  - Chrome with `--remote-debugging-port=9222` on `127.0.0.1`, reached through `boat forward`, works. A **CDP round trip is about 145ms** from Europe. Navigate plus read took 3.2s and a screenshot 0.7s.
  - `boat exec` round trips take **about 700ms**. That's too slow for each action, so use CDP for actions and exec only for setup.
  - `boat browser <id>` returns a token-protected 60fps **browser-only stream URL**, and `--profile` picks the Chrome user-data dir. Use it for "Watch ▸" and the "Connect sites" sign-in flow.
  - `boat stop` snapshots in about 3s. **Wait for `snapshotCompletedAt` before you fork.** A fork requested during the stop used an older background snapshot and lost the newest writes.
  - **Fork to ready takes 3.3s**, and the disk (Chrome profile) carries over. Processes don't, so relaunch Chrome in each fork.
  - Cost: 31s of a small VM was $0.0003.
- **How the server reaches CDP:** `boat forward` runs over SSH from the CLI. In production, the golden image runs a small auth proxy in front of `127.0.0.1:9222` that checks a per-job secret, exposed with `boat host <id> <port>` (stable HTTPS URL). Never expose raw CDP.
- **User VMs are created with `--no-env`** so our account's stored secrets are never injected into a user's VM. Consider `data-retention` delete-on-stop for job forks.
- Encryption at rest is still unverified; ask boat before launch.
- **1Password (optional, M6.7):** users with 1Password approve each login fill in their 1Password app (Agentic Autofill). The agent never sees the secret. Partner access is still needed.
- **M6 spike (2026-10-23), the design that works end to end:**
  - **Server side:** the `@boatdev/sdk` REST API at `https://boat.dev/api/v1` (bearer `boat_…`) replaces the CLI.
  - **Base VM:** a fresh no-env VM plus `setup.sh` (kept in the meeting service) installs two enabled systemd services. `collabute-chrome` runs Chrome with `--user-data-dir=/data/chrome-profile` and DevTools on 127.0.0.1:9222. `collabute-cdp` is a Node proxy on :9333 that checks the secret in `/opt/collabute/cdp-secret` (read per request) and rewrites `Host` to localhost, which Chrome requires. `/data` and `/opt` survive snapshots, and enabled services start again in every copy.
  - **Logins:** the user signs in on the VM's desktop stream, in our Chrome. Before saving we close Chrome with CDP `Browser.close`, because only a clean close writes cookies (`systemctl stop` lost them), and the service uses `Restart=on-failure` so it stays closed. Then: stop the VM, `saveNamedSnapshot`, and from then on create job VMs `from` that named snapshot.
  - **Job VMs:** created with `create({from, noEnv, ttl})`: **3s**, Chrome up by ~9s. The job writes a fresh secret file and calls `hostPort(9333)`, which gives a token-gated URL. The `_token` answers 302 with a `_port_auth` cookie (30 days). The server then calls Playwright `connectOverCDP(wss://…/devtools/browser/<id>?cdp_secret=…, {headers:{cookie}})`. Without the secret the proxy returns 403; a fork's old secret gets 403.
  - **Measured from Europe:** connect 0.95s, goto 0.8s, read 0.9s, click+load 1.5s, screenshot 2s. From create to a controlled browser with the saved login: **7s**.
  - **Pitfalls:** Chrome's `Singleton*` lock files from the source machine block the profile in a fork, so they're cleared in `ExecStartPre`. Don't put secrets on the command line, because boat keeps command history; write files instead.
- Put it behind a `SandboxProvider` interface (`create/fork/exec/cdpUrl/desktopUrl/stop/destroy`) so we can change provider later.

## Approvals and trust

| Class | Examples | Policy |
|---|---|---|
| read | search, read email, read calendar | auto |
| draft | create a draft, fill a form without submitting | auto, shown in the receipt |
| write-reversible | create a Linear issue, a calendar hold | auto after the user has approved this tool 3 times (ask "Do this without asking from now on?") |
| send/publish | send email or Slack, post | always ask; 10s undo when the API allows it (scheduled send) |
| money/irreversible | pay, book, delete, accept terms | always ask, by voice and on screen, and repeat back the amount |

Prompt-injection rule: content from web pages, emails and documents is wrapped as data. Only the user's own turns can approve.

## Notification policy

The user's state comes from existing detectors (meeting detector, audio activity, idle time, headphones).

| State | Job done | Needs you |
|---|---|---|
| In a meeting | Silent chip; spoken digest when the meeting ends | Pulsing chip, no sound |
| Active typing or dictating | Chip; speak after 4s idle | Soft chime and an expanded card |
| Idle with headphones, or speakers with nobody in a call | Speak the summary and open the follow-up window | Speak the question and open the follow-up window |
| Away (idle over 5 min or screen locked) | Push via the existing notification service (Slack DM / email per settings); speak the backlog when they return | Push with a deep link |
| Do Not Disturb / Focus on | Chip only | Chip only |

Batch rule: if 2 or more completions arrive within 60s, they become one spoken digest.

## Notch HUD

A native helper app `CollabuteNotch.app` (`LSUIElement`), built by `native/build.sh`.

- `NSPanel` with `.nonactivatingPanel`, `.borderless`, level `.statusBar + 1`, `collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]`. `ignoresMouseEvents` is on except over the live hit-rect.
- Geometry: `NSScreen.auxiliaryTopLeftArea/RightArea` give the notch width; `safeAreaInsets.top` gives its height. Displays without a notch never get a fake one: nothing is drawn at rest, cards float below the menu bar, and a menu bar indicator shows running jobs and opens the tray.
- Shown on the screen that contains the mouse.
- Animation: SwiftUI `.spring(response: 0.32, dampingFraction: 0.82)` and `matchedGeometryEffect` for the container. Content fades in 60ms after the shape expands. Respects Reduce Motion (crossfade only).
- Display states: `idle`, `idleWithJobs(n, progress)`, `dictating(level, caption)`, `agentListening(level, transcript)`, `working(statusLine)`, `needsYou(card)`, `speaking(level, card)`, `followUp(card, remaining)`, `meeting(elapsed)`, `tray(jobs[])`, `error(message)`.
- Interactions: hover over the notch opens the tray after 150ms; click a job to open its receipt in the main window; ⏎ / esc act on the top card only while the pointer is over it, or during the follow-up window; drag down to expand; swipe up to dismiss.
- Protocol (stdin/stdout JSON lines): Electron sends `{type:"state", state:{...}}` and `{type:"level", rms}` at 30Hz while capturing. Swift sends `{type:"action", id, action:"approve"|"edit"|"cancel"|"open"|"watch"}` and `{type:"hover", inside}`.
- Accessibility: VoiceOver labels for every state; the panel is announced with `NSAccessibility.post(.announcementRequested)` when it changes to needs-you or done.

The mockup of the eight core states is in the chat log of 2026-10-22. The state names above are the source of truth.

## Privacy

- Mic only opens on a gesture or in the follow-up window. There is no ambient listening in v1.
- Screen context is opt-in. Screenshots are never stored, only sent with that turn.
- The boat golden image holds the user's web logins: per-user VMs, encryption at rest (verify boat's guarantees), and a "Forget my cloud browser" button that destroys it.
- ZDR is off for STT/TTS by user decision. Revisit before enterprise reuse.

## Cost model (per active user per month, estimates)

| Item | Assumption | Cost |
|---|---|---|
| Dictation STT | 20 h audio | ~$2 (MAI) / ~$8 (Scribe RT) |
| Cleanup LLM | 1,500 utterances × 1.5K tok | ~$0.30 |
| TTS | 900 replies × 120 chars | ~$4.30 |
| Agent turns | 600 turns, Opus 5.5 | ~$6–10 |
| Background jobs | 60 jobs, mostly connectors, ~15 browser | ~$10–15 |
| boat | ~15 job-VMs × 5 min + golden storage | < $1 |

That's about $25–35 for a heavy user. Pricing needs included job credits; see the plan, M8.

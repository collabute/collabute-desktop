# Voice agent: build plan

Design (read first): [`../specs/2026-10-22-voice-agent-design.md`](../specs/2026-10-22-voice-agent-design.md).

## For the agent picking this up

This file is how work continues across context resets. Follow it as written.

1. Read the design doc, then this file's **Progress log** at the bottom. Continue from the first task that isn't `[x]`.
2. Before each task, use Graphify (`graphify query/explain/path` in the repo you're touching) to locate the code. Open only the lines you change. Put these rules into any subagent prompt.
3. After each task: tick its box, add one line to the Progress log (date, task id, branch, what changed, anything that surprised you). Update the design doc if a decision changed. Do this **before** starting the next task.
4. Repos: desktop `~/Documents/collabute-desktop`, gateway `~/Documents/collabute-gateway`, meeting service `~/Documents/collabute-meeting-service`, infra `~/Documents/collabute-infra`.
5. Rules from memory and AGENTS.md:
   - No git worktrees. Work in the main checkouts on a branch `feat/voice-agent-m<N>` off `develop` in each repo you touch.
   - Never run Jest suites in the backend repos. Run the single test file you wrote with `--runTestsByPath` only if it's small; otherwise typecheck.
   - The gateway owns the Postgres schema: edit `src/database/schema/`, run `pnpm run db:generate`, never edit an applied migration, and never tell anyone to run migrations by hand.
   - The desktop checks are `bun run typecheck`, `bun run lint`, `bun run i18n:check` (any new UI strings need i18n keys), and targeted `bun test <file>`.
   - Commit, push and PRs: ask the user before the first commit of each milestone. PRs go to `develop`.
6. Secrets: new keys (`ELEVENLABS_API_KEY`, `BOAT_API_KEY`) go into gateway and meeting-service config types and SSM (see the AWS migration memory). Never print them.

## Milestones

Ship in order. Each milestone ends as something usable.

### M0: Spikes and measurements (1–2 days)

- [ ] **M0.1 STT bake-off.** Script `scripts/voice/stt-bakeoff.ts` (desktop): record 40 of the user's own clips (short and long, names, code terms, self-corrections) into `test-results/voice/`. Run `microsoft/mai-transcribe-2-streaming` (current) and ElevenLabs Scribe v2 Realtime. Measure WER against hand transcripts, and time from the last audio chunk to the final transcript. Write the result into the design doc's locked-decisions row.
- [x] **M0.2 TTS sample.** **Voice chosen: Sarah (`EXAVITQu4vr4xnSDxMaL`).** (Samples done 2026-10-22 in `~/Documents/collabute-voice-spike/tts/`: roger/river/sarah × 5 replies on `eleven_v4_turbo`, plus `ALL-<voice>.mp3` with all five joined; generate with `--format raw` and redirect stdout, because `-o` writes JSON-wrapped, corrupted bytes. Waiting on the user's pick. Latency isn't measured yet, because the CLI buffers the whole response (~1.2–3s including CLI startup and OAuth); measure time to first audio over the WebSocket in M3.5.) A script that renders the same 10 spoken replies with `eleven_v4_turbo` (pick 3 candidate voices) and `google/gemini-3.8-flash-tts`. Measure time to first audio over WebSocket. The user picks the voice. Record the voice id in the design doc.
- [x] **M0.3 boat spike.** (Done 2026-10-22; findings are in the design doc's boat section.) With `BOAT_API_KEY`: create a small VM, install or confirm Chrome, connect Playwright over CDP (record how the CDP port is exposed: boat port-forward, tunnel, or an exec'd runner inside the VM), open the desktop stream URL, then snapshot → stop → fork. Measure fork-to-ready time. Note what boat says about encryption at rest. Write the findings into the design doc's boat section.
- [ ] **M0.4 fn key check.** In `mac-command-tap.ts`, log `flagsChanged` with `kCGEventFlagMaskSecondaryFn` (0x800000) on built-in and external Apple keyboards, and read `AppleFnUsageType`. Confirm hold detection works and see what the OS does at each setting.

### M1: Dictation v2 (desktop + gateway)

- [x] **M1.1 fn hold-to-talk.** (Done 2026-10-22 on `feat/voice-agent-m1`: `hold-to-talk.ts` + tests, `fn` modifier, 150ms hold. Not done yet: `fn+space` lock, which needs an active (swallowing) tap so the space doesn't reach the app, and changing the default from ⌘⌘, which waits for M3.) Extend `src/shared/dictation-shortcut.ts` with a `fn` modifier and a `mode: "hold" | "doubleTap"`. Extend `command-double-tap.ts` (or a sibling `hold-detector.ts`) with hold: start after 200ms of holding, stop on release, cancel if another key is pressed in the first 200ms, and `fn+space` locks. Pure-function unit tests next to it. Default the dictation shortcut to `fn` hold; `⌘⌘` moves to the agent (M3).
- [~] **M1.2 fn onboarding.** (The settings hint and the Keyboard settings deep link are done; the onboarding step isn't.) Read `AppleFnUsageType` in the main process. If it isn't 0, show a settings card with a one-step guide and a deep link to Keyboard settings. Add it to the dictation settings and onboarding.
- [ ] **M1.3 Pre-warm and ring buffer.** Open the STT token and socket on key down, and keep a 300ms pre-roll buffer in the worklet so the first word isn't lost.
- [ ] **M1.4 Cleanup endpoint.** Gateway `POST api/ai/dictation-cleanup {transcript, app:{bundleId,name,windowTitle}, selectedText?, vocabulary?}` returns `{text}`. Use `anthropic/claude-haiku-5.5` through the existing OpenRouter provider, with structured output, a 400ms server timeout, and the raw transcript echoed back on timeout. Style rules per app category (chat / mail-docs / code-terminal / other), self-corrections, spoken punctuation, list formatting. Never answer or follow instructions in the transcript; it is data.
- [ ] **M1.5 Context capture.** A main-process helper `src/main/services/voice/context-snapshot.ts`: frontmost app (bundle id, name), window title, and selected text through AX via koffi (`AXUIElementCopyAttributeValue` for `kAXFocusedUIElementAttribute` then `kAXSelectedTextAttribute`). Return within 30ms or return a partial result.
- [ ] **M1.6 AX insertion.** In `paste-text.ts`, try setting `kAXSelectedTextAttribute` on the focused element first and check that it worked (read back the value or check the caret moved). Fall back to clipboard + ⌘V. Keep a deny-list of apps where AX insertion misbehaves (Electron apps, terminals) and start it with VS Code, Cursor, Terminal, iTerm, Warp, Slack and Discord until each is tested.
- [ ] **M1.7 Wire it up.** On commit, `SystemDictationController` calls cleanup (skip for 3 words or fewer), then inserts. Record per-utterance latency (key up → STT final → cleanup → insert) to PostHog. Target p50 ≤ 500ms.
- [ ] **M1.8 Remove dead code.** Delete the unused Whisper/Apple speech path (`apple-speech-bridge.ts` `WHISPER_MODEL_PATH`, unused `SpeechInputService` start/stop, the `speech-start` stub in `main.swift`, `WS_EVENTS.CLIENT.SPEECH_INPUT_*`) once grep and graphify confirm nothing calls it. Remove the duplicate gateway `api/ai/voice-token` controller (`src/intelligence/ai/voice-token.controller.ts`) and keep the one with entitlement checks (`src/edge/gateway/voice-token.controller.ts`).

### M2: Native notch HUD (desktop)

- [x] **M2.1 Swift package.** (Done 2026-10-22. It's a plain executable, `resources/bin/collabute-notch`, committed like `collabute-audio` and not an .app bundle. `native/build.sh` builds it; forge and electron-builder both ship it.) `native/CollabuteNotch/` (Swift 5.9, macOS 13+, executable plus an `.app` bundle with `LSUIElement`). `native/build.sh` builds it into `resources/helpers/CollabuteNotch.app`. Add it to the electron-builder `extraResources` and the signing and notarization entitlements.
- [x] **M2.2 Panel and geometry.** (Done. The `--screen <i>` flag pins the panel to one display for screenshots. Without a hardware notch: invisible when idle, plus a hairline outline.) An `NSPanel` set up as described in the design doc. Measure the notch with `auxiliaryTopLeftArea` / `auxiliaryTopRightArea` / `safeAreaInsets`, with a fake-notch fallback. Follow the screen that has the mouse. Toggle hit-testing so clicks pass through everywhere except the visible shape.
- [x] **M2.3 State views.** (Done: idle and idle-with-jobs, dictating + caption, finishing, agentListening, working, speaking, notice. Not yet: `needsYou`, `followUp`, `meeting`, `tray`, which need mouse input, so they come with M3/M4. `NotchLayout` has unit tests.) SwiftUI views for every state in the design doc (`idle`, `idleWithJobs`, `dictating` + live caption, `agentListening`, `working`, `needsYou`, `speaking`, `followUp`, `meeting`, `tray`, `error`), using one container with `matchedGeometryEffect` and the spring values from the design. Reduce Motion support and VoiceOver labels.
- [x] **M2.4 Protocol.** (Done: `src/main/services/notch/notch-service.ts`, types in `src/shared/types/notch.ts`. Restarts the helper up to 3 times a minute, then falls back to the classic overlay.) Stdin/stdout JSON lines as in the design doc. On the Electron side, `src/main/services/notch/notch-bridge.ts`: spawn, restart with backoff on crash, and send `state` plus 30Hz `level`. Typed messages in `src/shared/types/notch.ts`. Hide the helper during screen sharing if the user turns that on.
- [x] **M2.5 Replace the dictation overlay.** (Done. The overlay window still captures and transcribes, but stays hidden and sends `dictation:hud` updates (phase, caption, level, error) to main, which draws them in the notch. `COLLABUTE_NOTCH=0` brings back the classic pill. Not tested with a real fn press yet.) `SystemDictationController` sends notch states instead of showing the bottom panel. Keep the old overlay behind a setting (`hudStyle: "notch" | "classic"`) for one release. Note that the overlay renderer still has to own `getUserMedia` and the STT stream: keep it as an invisible 1×1 non-activating panel (or move capture into a hidden window) and only remove the UI.
- [ ] **M2.6 Meeting state.** While recording, the notch shows the red dot and the timer. Decide with the user whether the recording pill (`index.ts:2411`) is hidden when the notch is on.

### M3: Agent voice loop (all repos)

- [x] **M3.1 Agent gesture.** (Done 2026-10-22: a second CGEventTap on ⌘ runs the double-tap detector; it's off while dictation itself uses ⌘. Dictation now defaults to fn, and a one-time migration moves a stored ⌘ shortcut to fn. The request ends after 1.3s of quiet once words have arrived, on a ⌘ tap, or at a 60s cap. No VAD model yet.) `⌘⌘` (toggle, ends on VAD silence of 900ms) and `⌘⌘`-hold (push-to-talk) start an agent `VoiceSession`, which shares capture and STT with dictation but never inserts text. Add a VAD to the worklet (energy plus a zero-crossing gate first; Silero-WASM if that isn't good enough).
- [x] **M3.2 Voice turn endpoint.** (Done: meeting-service `VoiceTurnService` + `POST /chat/voice-turn` SSE (conversation, status, reply, error), with the gateway route marked SSE. It runs the headless `streamChat` and then a spoken-reply pass on the chat model. No delegate/background jobs yet; that's M4.) Meeting service `POST api/chat/voice-turn` → `streamChat({surface:"voice", transcript, context})`. Add a gateway `routes.json` entry (SSE). The voice surface adds:
  - a system block with the spoken-reply rules (result, one detail, optional offer, ≤ 25 words, no lists/URLs/IDs) and the context snapshot as data;
  - a final `spoken` field (structured) next to the normal text;
  - intent `delegate`, which creates an `agent_job` (M4) and replies right away.
  Default model Haiku 5.5. Escalate to Opus 5.5 for `delegate` planning.
- [ ] **M3.3 Remember and ask.** Route `remember` to `AgentMemoryService` with source `user_explicit`. Route `answer` to memory search plus connectors. Check against the old dictation-route failure: only the explicit agent gesture can write memory.
- [x] **M3.4 TTS token.** (Done differently: no token at all. The gateway `POST /api/ai/tts` proxies ElevenLabs HTTP streaming as raw PCM (s16le, mono, 24 kHz), so the key never leaves the server. Same entitlement and rate-limit pattern as voice-token.) Gateway `POST api/ai/tts-token` mints an ElevenLabs single-use token (check ElevenLabs supports single-use tokens for the WebSocket TTS endpoint; if not, add a gateway WS relay `wss …/api/ai/tts-stream`). Apply entitlement and rate-limit checks the same way as voice-token. Add `ELEVENLABS_API_KEY` to the config types.
- [x] **M3.5 Speech player.** (Done: `src/renderer/features/dictation/lib/speech-player.ts` in the hidden voice window, the same renderer as the mic. Main streams PCM chunks to it over IPC (`speak-*` commands). It reports levels to the notch's speaking state. No Gemini fallback yet.) A renderer module `src/renderer/features/voice/speech-player.ts` running in the same renderer that captures the mic (for echo cancellation). It opens the `eleven_v4_turbo` WebSocket, sends text as the SSE `spoken` field streams in, and plays PCM through the AudioWorklet. It sends playback levels to the notch, and supports `stop()` for barge-in. If ElevenLabs fails, fall back to the gateway calling `google/gemini-3.8-flash-tts` as a whole file.
- [x] **M3.6 Follow-up window.** (Done: after a reply it listens again for 5s. Silence closes it; speech continues the same conversation (2 min). Not while a meeting records.) After playback, keep listening with VAD for 5s, but only if echo cancellation is on and no meeting is active. Speech continues the conversation (`conversationId`). Show the notch ring countdown.
- [x] **M3.7 Approvals by voice.** (Done: a reply with `confirmation` stores the pendingId. A short yes/no phrase in the next turn (`classifyConfirmation`: 4 words or fewer, from a fixed list) calls `/chat/confirm-action`. Anything longer is a new request. The notch has no ⏎/esc card yet, since that needs a clickable notch, which comes in M4.) When a turn returns a pending `prepare*` confirmation, the notch shows `needsYou`. A voice "yes / send it / do it" in the follow-up window, or ⏎ over the card, calls the existing confirm path. "No / cancel" cancels. Approval always needs a matched short phrase plus the card being visible. It must never be inferred from a longer sentence.

### M4: Jobs, notifications, tray

- [x] **M4.1 Schema.** (Done: gateway #203, migration 0132; meeting-service copy.) Gateway `src/database/schema/agent-jobs.ts` as in the design doc, then `db:generate`. Copy the schema into the meeting service.
- [x] **M4.2 Workflow.** (Done except the cost budget: no token usage is surfaced by `streamChat` yet, so `usage` stays empty and there is no $2 cap. Rounds are capped at 4, with 20 tool steps and 10 minutes each.) Meeting service Inngest `agent-job.workflow.ts`: headless `streamChat` (based on `schedule-agent-runner.service.ts`), step checkpoints written to `agent_jobs.steps`, needs-you through `step.waitForEvent`, cancel through an event, usage and cost added up per job, and a per-job budget cap (default $2).
- [x] **M4.3 API.** (Done in meeting-service, not the gateway: `/api/agent-jobs*` is proxied there. List, get, approve, deny and cancel exist; there is no retry yet.) Gateway `api/agent-jobs`: list (active/recent), get, approve, deny, cancel, and retry. Approve and deny send Inngest events.
- [x] **M4.4 Push.** (Done: `agent-job:updated` is emitted from meeting-service, plus an inbox item. Also fixed: every live inbox push was being dropped because of a payload-shape mismatch.) The internal endpoint emits `agent-job:updated` on Socket.IO `/ws`. Add it to `WS_EVENTS.SERVER` on the desktop. Finished jobs also create an inbox item.
- [x] **M4.5 Notification policy engine.** (Done; Focus and headphones aren't detected yet. Inputs are the meeting recording, system idle time, screen lock and voice activity.) Desktop `src/main/services/voice/notify-policy.ts`, a pure function `(userState, event) → {channel: speak|chip|chime|push, delay, batchKey}`, with unit tests for every row of the design table. Inputs come from the meeting detector, audio activity, idle time, the screen lock, macOS Focus (best effort) and the headphone route.
- [x] **M4.6 Digest.** (Done client-side: `spokenDigest` folds completions that arrive within 1.5s, and anything held during a meeting or while away. Each job also gets its own spoken line from `jobDoneLine`.) Batch completions (2 or more within 60s, or everything that finished during a meeting) into one spoken digest written by the voice surface.
- [x] **M4.7 Tray and receipts.** (Tray done with hover, approve/deny, stop and open. The receipt is the job's own chat session (`job_<id>`) rather than a separate view, so there is no cost or undo yet.) Hovering the notch shows the job tray. Clicking a job opens a receipt view in the main window (`features/jobs/`): steps, what changed, links, cost, undo where possible. The inbox Done feed links to receipts.

### M5: Local background browser

- [ ] **M5.1 Hidden host window.** In `browser-service.ts`, add a hidden host `BrowserWindow` for job-owned tabs, with the same session. Never focus or show it unless the user clicks "Watch".
- [ ] **M5.2 Submit approvals.** Today submit clicks are refused. For jobs, turn them into needs-you approvals with a DOM snapshot excerpt and a screenshot of the form.
- [ ] **M5.3 Step splitting.** Make sure each client-tool call fits the bridge's 60s result TTL. Long waits use `browserWaitFor` with a timeout and a resumable step.
- [ ] **M5.4 Flag.** Turn `browserAgentEnabled` on for voice jobs, using a setting for "Let the agent use my browser in the background".

### M6: boat executor

- [x] **M6.1 `SandboxProvider` interface** in the meeting service (`src/agent/sandbox/`) with a boat implementation: create, fork, stop, destroy, exec, cdpUrl, desktopUrl. `BOAT_API_KEY` in config.
- [x] **M6.2 Golden image.** Base image with Chrome, Playwright and xdotool. A "Connect sites" flow: the desktop opens the boat desktop stream in a window, the user signs in, then we snapshot and stop. Store `sandbox_golden_id` per user (a gateway schema column).
- [~] **M6.3 Executor tools.** `vm*` tools that mirror the browser tools (Playwright over CDP), plus `vmComputer` (`computer_toolset_20260801` with screenshots and xdotool) as the fallback. Same policy as the local browser.
- [~] **M6.4 Routing.** Choose the executor in this order: connector, then local browser (if the desktop is online and the site needs the user's login), then boat (long or parallel jobs, desktop offline, or user preference). Record the choice and the reason in `agent_jobs`.
- [x] **M6.5 Live view.** The tray "Watch ▸" opens the desktop stream. Limits: 30-min TTL, 2 concurrent VMs per user, and the per-job budget.
  - Done 2026-10-23 (meeting-service #165, gateway #204):
    - `BoatClient` plus `AgentSandboxService` in `src/agent-sandbox/`.
    - A shared base image (`cb-browser-base-v1`) with Chrome and a secret-checking DevTools proxy, both systemd services. Built on first use in about 15s.
    - Connect sites:
      - the user gets a VM from their snapshot or the base image, shown in a desktop window (boat's iframe embed with a Done bar);
      - Done closes Chrome over CDP, stops the VM and saves a named snapshot per user;
      - the `agent_sandboxes` row keeps the snapshot name and the signed-in sites.
    - Jobs:
      - each gets a 30-minute copy (`noEnv`, monitoring off, no snapshots) and the `cloudBrowser*` tools, driven by Playwright over CDP;
      - clicks that commit something become a `cloud_browser_click` approval;
      - password and payment fields are refused.
    - The VM is deleted when the job ends; its run time goes to `usage.vmSeconds`; a sweeper cron runs every 10 minutes.
    - Tray Watch opens the live stream. Voice connect handles `cloud_browser`.
    - Live tests against boat:
      - base build 14s;
      - job open plus read 7s after the VM was created;
      - Connect sites open 4s and save 8s;
      - a cookie survived into a job copy.
  - Not done yet:
    - the `vmComputer` screenshot fallback (M6.3);
    - routing a job to the local browser when the desktop is online (M6.4; jobs only use connectors and the cloud browser);
    - a per-job token budget (only the 30-minute TTL and the limit of 2 VMs per user).
- [ ] **M6.6 Cost check.** Run 20 real jobs and record steps, tokens, VM seconds and success rate per model (Sonnet 5.5 vs Opus 5.5). Update the design doc's cost table.

- [ ] **M6.7 1Password Agentic Autofill (users with 1Password).** 1Password for Agents fills logins and OTPs into the agent's browser after the user approves in the 1Password app. The agent never sees the secret, and the credential is removed after login. Their reference integration is Browserbase: an encrypted channel to a headless 1Password extension in the remote browser, with an approval prompt per fill in the desktop app. There's no public third-party API yet (2026-10-22): apply for their partner program (developer.1password.com → agentic autofill, via the developer community). Until then, the boat golden-image login flow (M6.2) is the fallback. When we have access: install the headless extension in the boat Chrome image, wire the "credential needed" step to their request API, and show the approval in our notch as well. Never use 1Password service-account tokens for this (their own docs advise against it for agents).

### M7: Mac app actions

- [ ] **M7.1 AX snapshot tool** `macAppRead` (by bundle id, limited depth, text-only tree).
- [ ] **M7.2 Act tools** `macAppAct` (AXPress / set value on a node id from the snapshot) and `macAppleScript` with per-app allowlisted templates. Never focus a window or move the cursor; if an app needs focus, return `needs_focus` and ask the user.
- [ ] **M7.3 First targets:** Notes, Reminders, Calendar, Mail, Messages, Finder. Add an integration test script for each.

### M8: Product polish

- [ ] **M8.1 Onboarding.** Permissions (mic, accessibility, optional screen), the fn setting, the voice picker, and a first-run "say: remember that I prefer…".
- [ ] **M8.2 Settings.** Voice and speed, when to speak (always / headphones only / never), the follow-up window on or off, screen context on or off, the trust list (auto-approved tools), and "Forget my cloud browser".
- [ ] **M8.3 Metering.** Add up `usage.cost_usd` per user. Plan has included job credits; the paywall uses the existing paywall feature. Add PostHog events for each gesture, turn, job and approval.
- [ ] **M8.4 Feature intro** for the release, following `.cursor/skills/create-pr/SKILL.md` and the feature-intro skill.

## Open questions (ask the user when you reach them)

1. M2.6: hide the recording pill when the notch HUD is on?
2. M3.4: ElevenLabs voice id, chosen from the M0.2 samples.
3. M6.2: should the boat golden image store logins for every site, or only for sites the user lists?
5. ~~M3.4: an ElevenLabs API key~~ Done 2026-10-22 (was: decided 2026-10-22: the agent puts it in SSM, but the CLI's OAuth token can't create keys (`service_account_write` is missing), so the user creates one in the ElevenLabs dashboard and copies it, then `pbpaste | scripts/ssm-secret.sh <env> ELEVENLABS_API_KEY gateway` in collabute-infra). for the gateway. The local CLI is signed in with OAuth (keychain), which servers can't use. Create a key or service account (`elevenlabs service-accounts`) and add it to SSM as `ELEVENLABS_API_KEY`.
6. M6: the user OK'd using the boat trial for testing (2026-10-22). Store a key as `BOAT_API_KEY` for `meeting-service` in SSM dev with actions `sandbox.create,sandbox.read,sandbox.update,sandbox.stop,sandbox.resume,sandbox.fork,sandbox.delete,exec,file.read,file.write,desktop,host,snapshot.read,snapshot.write,account.read` (the `full-sandbox` preset can't create, fork or delete). It needs `aws login` first. boat is on the trial (2 active sandboxes, 75 creates a day, no large VMs). Production needs a paid plan ($20/mo tier: 100 active, 200 starts a day).
4. M8.3: price point and the number of included jobs.

## Progress log

- 2026-10-22: Design and plan written. Research: TTS → ElevenLabs Eleven v4 Turbo (AA arena #1, Elo 1335, $40/1M chars, WS streaming; AI Gateway TTS has no streaming). STT → keep MAI-Transcribe-2-streaming (already wired; AA-WER 2.0%). Sandbox → boat (user decision). Notch mockup of 8 states shown in chat. No code changes yet.
- 2026-10-22: M0.3 boat spike done (3 VMs created and deleted, total cost about $0.0003). M0.2 samples generated. 1Password Agentic Autofill added as M6.7 (partner track).
- 2026-10-22: User picked Sarah. M1.1 done and M1.2 partly done on `feat/voice-agent-m1` (desktop, not committed). Added `bun run dev:prod` (local app → api.collabute.ai), because the Railway develop gateway is gone ("Application not found") and api-dev.collabute.ai doesn't answer. Blocked: the AWS session expired (the user needs to run `aws login`), and the ElevenLabs key must be created in the dashboard.
- 2026-10-22: AWS DEV brought up (all services healthy at *-dev.collabute.ai; DEV secrets filled from PROD; Inngest self-hosted on DEV). `BOAT_API_KEY` stored at `/collabute/dev/meeting-service/` (key `collabute-meeting-dev`, 90d). `bun run dev:develop` now points at api-dev.collabute.ai. ElevenLabs key still waiting on the user (dashboard).
- 2026-10-22: `ELEVENLABS_API_KEY` stored for gateway in DEV and PROD SSM (fingerprint #e7fbf80a; PROD needs `cdk deploy CollabuteProd` before the service sees it, so wait until voice ships). Measured HTTP streaming with a new TLS connection per request, from the user's Mac, Sarah + `eleven_v4_turbo`: first audio 0.61–0.79s. Expect much lower over a WebSocket kept open (M3.5).
- 2026-10-22: M2.1–M2.5 done on `feat/voice-agent-m1` (uncommitted). Screenshots of every state looked right on the built-in notch (220×38pt) and on the 5K external screen (fallback pill). The user confirmed the transcript path was untouched. Next: M3, which needs backend deploys to DEV, so commits are needed first.
- 2026-10-22: Merged to develop (admin, at the owner's request): desktop #180 (AWS/Railway), #181 (fn + notch), #182 (OSV: dompurify, ip-address, vite, **Electron 41→43.8.3**, plus `boot.js` moved out of an inline CSP-blocked script); gateway #200 (ip-address); meeting #147, task #61, comms #59, infra #1 (DEV self-hosted Inngest). Gateway #199 (Railway removal) is waiting on CI. collabute-docs commit `f0f18bb` is local only (origin is `remorses/collabute-docs`, push got a 403). Electron 43 notes: the root `postinstall` runs `install-electron`; macOS notifications need a signed app (unsigned dev builds won't show them). Next: M3.
- 2026-10-22: M3 code done on desktop `feat/voice-agent-m3`, meeting-service `feat/voice-turn` and gateway `feat/voice-tts`. M3.3 (remember/answer routing) is already covered by the normal agent, which has memory tools. Also fixed: duplicate catch-up cue in live cues, and electron test mocks clashing across files. Next: deploy backends to DEV, then end-to-end test.
- 2026-10-22: M3 merged and deployed to DEV: meeting #148 + #149 (low reasoning effort, plain answers skip the summary), gateway #201, desktop #183. Measured on DEV with a real user (signed internal call inside the container): simple turns 0.8–5s, a tool-using turn ~10s (was ~22s). ElevenLabs PCM works from the DEV host. Not yet tested by a human: the ⌘⌘ gesture, hearing Sarah, the follow-up window. Next: user test, then M4 (jobs, clickable notch with ⏎/esc, tray).
- 2026-10-23: First user test feedback, fixed on desktop `fix/voice-feedback-1`, meeting `feat/voice-progress-connect`, gateway `fix/voice-token-limits`.
  - **Lost first 1–2s:** the mic only opened after the transcription token came back (0.3–1.5s), and fn dictation also waited on the allowance check first. Now the mic opens first and audio buffers until transcription connects (tested: a burst of buffered audio transcribes the same). A spare single-use token is kept minted (tokens can't be reused; that was tested), the allowance check runs in parallel, and the voice window and notch load 4s after launch.
  - **First word clipped:** 300ms of silence is now sent first ("K. Can you" became "Hey, can you").
  - **Double text:** a delta means locked-in words and a partial means the tail after them, per segment. We used to treat the partial as the whole text, so words repeated. Fixed with `createTranscriptAccumulator`, tested against a recorded stream.
  - **Notch redesign:** one card width for every agent state; height follows the content; one inset so icons line up with the text; the waveform fits its slot; the orb shows instead of a ✓ while Sarah talks; a custom spinner; captions no longer cut words. `collabute-notch --snapshot <dir>` renders every state to PNGs.
  - **Voice during work:** a cached instant "On it" (5 lines, stored on disk per language), up to two spoken progress lines a turn from tool steps (English only), then the answer. `SpeechQueue` keeps lines from overlapping and drops stale fillers.
  - **Integrations in the notch** (and M4's clickable notch, pulled in early): voice-turn surfaces the agent's `connect_prompt`. The notch card shows Connect / Not now (or Open Settings), and buttons work without taking focus. "Yes" or a click runs the same browser sign-in as the chat cards, then re-runs the request. Approve/Cancel buttons were added for prepared actions too.
  - **Security fix:** a duplicate unguarded `/api/ai/voice-token` controller registered first, so every request skipped the entitlement and rate-limit checks. It has been removed, and the limits raised to 60 per user per 10 min and 600 per org per hour.
- 2026-10-23: Agent speed pass (meeting #152–#156, desktop #186). The chat model was already Haiku 5.5. The time went to:
  - **Reasoning on everything:** the fetch wrapper forced "high" reasoning into every Haiku call, including the intent classifier (3s) and follow-up chips (2.7s, which the voice turn waited for).
  - **Thinking that wouldn't turn off:** "minimal" and "low" still think when max_tokens is large; only `enabled:false` stops it (first output 0.7–1.0s vs 1.9–2.9s).
  - **The summary call:** an extra ~0.85s.
  - **No connection reuse:** Node fetch in Electron main reopens the connection on every call (~700ms each vs ~200ms warm with `net.fetch`).

  Fixed:
  - Effort `none` maps to `{enabled:false}`; voice turns and the small helper calls use it.
  - Voice skips follow-ups and gets a spoken-answer prompt, so answers are spoken as is.
  - The system prompt is a prompt-cache breakpoint (30k-token prompt: 0.90s → 0.65s).
  - Only text after the last tool call is spoken.
  - Desktop: end of turn uses the mic level (0.8s quiet, transcript settled 0.45s), voice calls use `net.fetch`, and the connection is warmed when listening starts.

  Server-side voice turns on DEV are now 1.25s (no tool), 1.5–2.5s (one tool) and ~4.2s (three tools); this morning they were 7.7–8.9s. TTS first audio from DEV is 140–250ms. The per-turn timeline is in meeting-service logs (`Voice turn …ms:`).

  Next ideas:
  - Stream the first sentence to TTS before the answer finishes.
  - Route more requests by rule (the classifier costs ~0.55s when no rule matches).
  - Move other main-process API clients to `net.fetch`.
  - Add an explicit memory tool: "remember X" currently fails because only the background extractor saves memories.
- 2026-10-23: M4 merged and deployed to DEV (gateway #203; meeting #157–#160; desktop #188).
  - **Flow:** the agent's `startBackgroundJob` tool, then the Inngest `agent-job-run` workflow (headless chat rounds in `job_<id>`). An approval puts the job in needs_you (a spoken question plus Approve/Deny in the notch); approve or deny goes through `/agent-jobs/:id/…`, then `confirmAction`, then the job resumes. Finished jobs get a spoken line, an inbox item and a socket push.
  - **Verified on DEV:** a summary job took 14s (3 steps). A research-then-task job went to needs_you with a clear question; after approval it created COL-2 and finished in 106s.
  - **Surprises:**
    - The agent rightly does single quick actions in-line instead of as a job.
    - "Let me know when it's done" made a job try to message the user on Slack or Teams. The prompt now says users are told automatically.
    - Chat step budgets starved jobs; jobs now get 20 steps and 10 minutes.
    - `getMyTasks` doesn't show a freshly created native task: a task-tool issue, not jobs.
  - **Not tested by a human yet:** notch tray hover and clicks, spoken announcements under each policy state, and voice yes/no for a job.
  - **Not done:** cost tracking and the budget cap, Focus and headphone detection, and job retry.

- 2026-10-23: Second feedback round (desktop #190, meeting #161–#162). The agent is now called **Flow**; Sarah is only its voice.
  - **Interruptions:** the listen opens as a reply starts. Speech that isn't her own leaked voice stops her (`barge-in.ts`: matched against what she's saying), and ⌘⌘ also cuts her off.
  - **Fillers:** topic-matched instant lines instead of "On it" (`ack-phrases.ts`).
  - **Settings › Speak replies:** Always, Only with headphones, or Never. Headphones are detected by the notch helper (CoreAudio default output: Bluetooth, the jack, or a headset name).
  - **Stop:** a ■ on the notch.
  - **Job results:** a 15s result card with Open, then a green "unseen" dot until the tray is opened. The job chat gets the job's title, and the job framing moved to the system prompt.
  - **Fixes:** transcription streams reconnect after provider drops (kept text plus a fresh stream, up to 2 times). Main-process JSON API calls use `net.fetch` (`integrations:all-status` was 14 cold connections).
  - **Verified on DEV:** "What's your name?" → "I'm Flow…". A job's chat is titled and reads as request then results.
  - **Not tested by a human yet:** how well barge-in rejects echo on speakers, the headphones mode switching with AirPods, and the Stop and Open buttons.
- 2026-10-23: Third feedback round (desktop #192, meeting #163–#164).
  - **Notch clicks never worked:** `ShapeFrameKey.reduce` let a sibling's `.zero` overwrite the shape frame, so the panel stayed click-through and the tray hover never opened. Also, SwiftUI Buttons don't fire in a never-key panel. Now each target reports its frame and `NotchHostingView` matches mouse down/up itself, with a hand cursor and hover highlight. `collabute-notch --self-test-click` verifies it.
  - **Choppy first words:** opening the mic toggled macOS voice processing right as Flow started talking. The voice window now holds one mic stream through the conversation, and `SpeechPlayer` keeps one AudioContext with a 250ms prebuffer.
  - **"No transcript generated":** the provider ends streams mid-turn. That now reopens silently, and an empty finish isn't an error.
  - **Interruptions:** Flow ducks to 25% after 120ms of talk-over and stops on confirming words or after 1s.
  - **Tasks by voice:** `prepareBulkUpdateTasks` (≤100 tasks, one approval). `/chat/voice-decision` reads natural yes/no answers (DEV: "Yeah, cancel them all, they're old" → yes; "Only the first five" → other). The prompt no longer lets Flow invent limits, and it names the choices when asking. Job approvals' pending TTL is now 25h (it was 5 min).
  - **Not tested by a human yet:** clicking Connect / Approve on the real notch, audio smoothness, and the barge-in feel.
- 2026-10-23: M6 cloud browser merged and on DEV (gateway #204; meeting #165–#167; desktop #194). The resting notch no longer keeps a green "unseen result" dot (desktop #195).
- 2026-10-23: Fourth feedback round (desktop `fix/voice-feedback-4`):
  - Listening stays on:
    - 10s for a first request after ⌘⌘;
    - 30s after Flow answers, to take in what she said;
    - a window doesn't close while the mic still hears speech.
    - One tap of ⌘ ends the conversation, even while Flow is talking.
  - Pauses mid-sentence are allowed. A turn that ends on a filler, a linking word or a comma ("book a room for, um") waits 2.2s of quiet instead of 0.8s.
  - Interrupting stops Flow at once: 150ms of speech with headphones, 250ms of loud speech through speakers. The old duck-then-stop-after-1s is gone.
  - Opening lines start the way people do ("Hmm, let me check your calendar.", "Okay, um, checking your inbox."); hold lines too.
  - Language from the app setting: deferred.
- 2026-10-23: Flow Live experiment (#200, follow-up): a realtime model holds the conversation, Flow's agent does the work via `ask_flow` / `answer_flow` / `end_conversation`. Run with `bun run dev:develop` (on by default since 2026-10-25; `FLOW_LIVE=0` turns it off). Our AI Gateway team enforces Zero Data Retention: Gemini 3.8 Live (no ZDR provider) and GPT-Live-1 (retains data) are refused, Grok Voice 3.0 works and is the default. Verified against the gateway: speech→tool→speech round trip, ~1s to first audio, 16 kHz input, Persian and Arabic replies. Tool calls run in order, one answer after the last.
- 2026-10-24: Flow in Chrome (design: docs/superpowers/specs/2026-10-23-flow-in-chrome-design.md). The browser companion extension becomes Flow's hands in the user's own Chrome; Meet capture removed. Server-side transport: extension trades its device credential for a one-time socket ticket (gateway #205), meeting-service routes browser tool calls to the newest extension socket when it's online (#168, #169 fix, #170 status). Agent gets `connectChrome` when Chrome isn't connected. Desktop: Connect Chrome (Store → extension opens `collabute://flow-chrome/installed?ext=` → desktop opens its pair page with a code; gateway #206), notch/voice/chat/Settings. Verified on DEV with the extension in Chromium: open + read in a background Flow tab; login wall → Chrome to the front with Flow's bar → Stop → agent stops politely. Not done: in-page fill review (browserFill returns "not yet"), Send/Submit approvals, Store listing (needs a new version upload + review), voice/jobs E2E.
- 2026-10-25: Local agents L0 (`feat/local-agents-l0`; design in `docs/superpowers/specs/2026-10-25-local-agents-design.md`, findings in `docs/superpowers/specs/2026-10-25-local-agents-l0-findings.md`). `src/main/services/local-agents/`: Codex (app-server JSON-RPC), Claude (Agent SDK on the user's `claude` login) and Grok Build (ACP) adapters behind one `LocalAgent` interface, plus Flow's tools as MCP (in-process for Claude; localhost HTTP with a per-run token for Codex and Grok), a scrubbed child env, keep-awake, and a 2-run limit. Claude and Grok pass the real fix-a-test (approval, Flow tool, result) and interrupt checks from bun, the dev app, and a Developer ID + hardened-runtime build launched through LaunchServices. Codex passes 5 fake-app-server tests, and the real CLI accepts our MCP config and token. Its live run is waiting on `codex login`.
- 2026-10-25: Local agents L1 (`feat/local-agents-l1`, stacked on L0). `LocalAgentsService` is now a run registry: run ids, job ids, snapshots (running, needs_you, done), `stream()` with replay for several readers, `onChange`, JSONL run logs in `<logs>/local-agents/`, and a cached `status()`. Claude: steering mid-turn folds into the turn, so it uses a 4s grace window instead of turn counting. Grok: notch-ready step and approval titles built from `rawInput`. Tests: a recorded Claude SDK transcript, a fake ACP Grok agent, a fake Codex app-server, and registry tests (31 pass). The real check (fix test, interrupt, steer) passes for Claude and Grok.
- 2026-11-01: Flow Live ships (`feat/grok-voice-realtime`). Obvee (double-tap ⌘) talks through Grok Voice realtime in packaged builds by default (`COLLABUTE_FLOW_LIVE=0` turns it off; dev builds opt in with `COLLABUTE_FLOW_LIVE=1`, which `dev:develop` sets). The token comes from the gateway (`POST /api/ai/realtime-voice-token` → `{ token, url, model, voice, expiresAt }`); the client takes the model and voice from it. A dev build can still mint locally with `FLOW_LIVE_TOKEN=local bun run dev:develop`. A 402/403 gate (OBVEE_MINUTES_EXHAUSTED, PAST_DUE, PLAN_REQUIRED_PRO) opens the paywall with Obvee's spoken line; any other token or socket failure falls back to the text-reply path for 5 minutes. An open session reports `POST /api/ai/realtime-voice-usage { sessionId, seconds }` every 30 s and at the end; no seconds left hangs up and opens the paywall. Live is skipped when spoken replies are off.

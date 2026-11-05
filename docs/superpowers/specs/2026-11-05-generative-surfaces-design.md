# Generative interfaces for the Obvee notch ("Surfaces") — Design

**Date:** 2026-11-05
**Status:** Phase 0 in build

## Correction: how email really goes out (2026-11-05)

The first draft of this plan said email was real through `prepareCreateEmail`. It isn't: that path has no callers, and confirming `create_email` returns `disabled: true` because Google access is calendar read-only.

Email goes out through the browser. Flow fills Gmail in a tab of the user's Chrome, and the click on Send pauses as a `chrome_click` confirmation. The Letter is built on that:

1. At the pause, the extension reads the compose window around that exact button and returns its recipients, subject, body and a hash.
2. The server stores the draft with the pending click and builds the Letter from the stored copy. The draft's text never reaches the model.
3. On approval, the extension re-reads the draft and refuses to press if the hash changed.
4. An older extension, or a draft that can't be read with certainty, means no Letter: the user gets the plain confirmation as before.

So Letter's source line reads "Read from mail.google.com", and it depends on the Chrome extension being connected.

## Phase 0 findings

- **Scroll reaches a panel that can't be key.** A real scroll wheel event, posted through the window server, scrolled a sheet by its full 145pt. Check again with `collabute-notch --self-test-surface-scroll`, which moves a card under the pointer on screen.
- **SwiftUI geometry doesn't update during an AppKit scroll,** so the scroll position is read from the `NSScrollView` directly.
- **The canvas can grow.** It is 640×720 and shrinks on short screens (`NotchController.canvasSize`). It stays click-through outside the shape.
- **Buttons stay outside the scrolling area,** so a scrolled-away button can't be clicked. Send stayed in place through the scroll.
- **Swift Charts is out.** It doesn't draw in `--snapshot` renders, so bars are built directly. That also gives the draw-in animation full control.
- **Design rules from the Stageshow skill now apply here:** no sparkle or purple as the AI signal, one big number per surface, say it once, and colour on the notch only when the content brings it. Shape and content animate as separate layers: grow overshoots slightly, shrink is critically damped and waits for content to clear, and numbers roll from the last digit.
- **Safety rules added while designing:** the real address always shows on a recipient chip, buttons disappear while Flow is changing what they act on, and a button never truncates because it may carry the real host.

## Context

Flow can do real work, but the notch can only show a request, a few steps, and a title with one detail line. The agent's typed results are thrown away on the way there: `VoiceTurnService` (meeting-service) keeps `spoken/title/detail`, while the email preview, calendar preview and connector preview it already produced never reach the notch.

The goal: when something is easier to see than to hear, Flow shows a beautiful, purpose-built interface. An email to approve, an order with its photo and price, last month's earnings, and a long tail of things we haven't thought of yet.

Decisions already made:

| Decision | Choice |
|---|---|
| Rendering | One JSON spec. SwiftUI draws it in the notch; a React twin draws it in Activity, chat and the Windows HUD |
| Orders | Flow finds the item and fills the cart. The user pays in the browser. The existing payment-field refusal stays |
| Earnings | Flow reads the dashboard in the user's browser tab. No new connector |
| First slice | Email compose, end to end, through the user's Gmail tab |

## The core idea

Agents never draw. They send **what** to show, and Obvee decides **how** it looks.

A surface is a small JSON document naming a template (or, for the long tail, a list of blocks) plus its data. It has no colours, fonts, sizes or code, so the model can't make it ugly and injected content can't make it dangerous. This is the same approach as [A2UI](https://a2ui.org/) and [json-render](https://github.com/vercel-labs/json-render): a fixed catalog, rendered with our own native components.

We borrow A2UI's ideas (catalog, separate data, create/update operations) but not its wire format. A2UI is still in active development and I couldn't confirm a 1.0 release, and our needs are small.

Three levels, best quality first:

1. **Templates (about 10).** Hand-designed objects: Letter, Receipt, Ledger. This is where the beauty lives, and they cover most requests.
2. **Blocks (about 20).** Hero, stat, chart, rows, timeline, media, quote, compare. Flow composes these for anything without a template. Spacing and hierarchy are fixed by the renderer, so any composition still looks designed.
3. **Stage (escape hatch).** Truly freeform work uses the existing sandboxed `createArtifact` HTML, opened in a window rather than the notch.

## How it works

```
 tool result ─┐
 showSurface ─┼─► meeting-service ─ validate ─► voice-turn SSE {type:"ui"}
 compose     ─┘                                        │
 local agent `show` ────────────────────────────┐      ▼
                                                ▼  Electron main
                                  validates, fetches images, holds the actions
                                                │
                           ┌────────────────────┴───────────────┐
                           ▼                                    ▼
                 notch helper (SwiftUI)            React twin (Activity, chat, Windows)
                           │
              click: {"type":"action","id":"surface:<id>:<revision>:<action>"}
                           └─► Electron looks the action up and runs it
```

### The spec

```ts
interface FlowSurface {
  v: 1;
  id: string;
  revision: number;              // same id + higher revision = morph in place
  template: "letter" | "receipt" | "ledger" | "day" | "approval" | "compose" /* … */;
  size: "card" | "sheet";
  state: "draft" | "waiting" | "working" | "done" | "failed" | "expired";
  data: unknown;                 // typed per template, checked with Zod
  blocks?: SurfaceBlock[];       // compose only
  accent?: "auto" | "brand" | "positive" | "negative";
  actions: SurfaceAction[];
  source?: { label: string; url?: string; readAt?: string };
  fallback: { title: string; detail?: string };  // every older client can draw this
}

type SurfaceAction =
  | { id; label; style?; kind: "confirm" | "cancel"; pendingId: string }
  | { id; label; style?; kind: "approveJob" | "denyJob"; jobId: string }
  | { id; label; style?; kind: "openUrl"; url: string }    // http(s), host shown
  | { id; label; style?; kind: "openApp"; route: string }
  | { id; label; style?; kind: "say"; text: string }       // as if the user said it
  | { id; label; style?; kind: "dismiss" };
```

The Zod schema is canonical in meeting-service and mirrored in `src/shared/surfaces.ts`, the same way `voice-agent.ts` mirrors the voice events today. Shared JSON fixtures drive the Zod tests, the Swift decode tests, the `--snapshot` review and the React twin.

### Rules for whoever sends or handles a surface

- **Clicks name a revision.** Electron refuses any click whose surface isn't showing or whose revision isn't current. Only closing is honoured from an older revision. Without this check the revision in the id protects nothing.
- **`dismiss` and `flow` are reserved** for the corner button and Flow's mark. A surface's own close button uses the `dismiss` kind with any other id. Action ids can't contain `:`. The schemas refuse both.
- **An image file is fully written before the message that names it,** because the helper caches a miss. Image paths are content-addressed, so a path never changes image.
- **A surface and state buttons don't overlap.** A state with buttons other than Stop goes in front of the surface. So a reply for a surface's own action sends no buttons in its state.

### Where it appears

| Size | Shape | Used for |
|---|---|---|
| Glance | Ears beside the notch | Live state: "Arriving Thu", "Tests 42/42" |
| Card | 420 wide, up to about 300 tall | Most surfaces |
| Sheet | About 520 wide, up to about 640 tall, scrolls | Reports, long emails |
| Stage | Normal window | Freeform HTML, large tables |

A surface is held on `NotchModel` beside `state`, the way jobs are. That lets it outlive the speech. It stays until it's answered, dismissed or times out, and stays open while the pointer is on it. It never takes keyboard focus.

### Voice stays the main input

- Flow says one line and doesn't read the screen: "Here's the draft. Send it?"
- "Make it warmer" prepares a new pending action, and the same surface morphs to the new revision with the changed words highlighted.
- "Yes" works exactly as it does today through `classifyConfirmation`.
- `SPOKEN_REPLY_PROMPT` learns when a surface is showing, so it refers to it instead of repeating it.

## How agents use it

| Route | Who uses it | How | Model cost |
|---|---|---|---|
| **Automatic** | Every `prepare*` tool | `surfaceFromToolResult()` maps typed results to a template | None, no added latency |
| **`showSurface` tool** | Flow's main loop | Picks a template and passes data, then replies in one short line | One tool call |
| **`compose`** | Long tail | Separate generator on a stronger model, streaming blocks, following the `createArtifact` pattern so the Haiku loop stays fast | One extra call |
| **`show` MCP tool** | Codex, Claude, Grok on the Mac | Added to `BASE_TOOLS` in `flow-tools.ts` beside `notify` and `ask_user`. Electron validates it | Their own plan |
| **Job surfaces** | Cloud and background jobs | Job approvals and results carry a surface, reopened from the tray | None |

Later, vendor [MCP Apps](https://blog.modelcontextprotocol.io/posts/2025-11-21-mcp-apps/) (`ui://` resources, spec revision 2026-01-26) can render in the Stage sandbox. They stay out of the notch because they are third-party HTML.

## Trust rules

Surfaces show email and web content and sit next to Send buttons, so these are requirements, not polish.

1. **What you see is what runs.** Approval surfaces are built on the server from the stored pending action, never from model text. Editing creates a new `pendingId`.
2. **Buttons are a closed list.** The helper only reports an id, and Electron looks up the action in the spec it validated. No free-form commands.
3. **The helper never touches the network.** Electron fetches images (http/https, size and type limits, no cookies, private addresses blocked) and passes a local file path. This matters because the helper holds Accessibility permission. It's also why web content stays out of it.
4. **Text is plain text.** No markdown, no hidden links. `openUrl` always shows the real host.
5. **Numbers must be grounded.** Figures on a report must appear in this turn's tool results or page reads. If not, the surface is rejected and Flow says it couldn't verify them. Report surfaces always show their source ("Read from dashboard.stripe.com, just now").
6. **Expiry is visible.** Pending actions live about 5 minutes in Redis. The surface moves to `expired`, hides Send, and offers "Prepare again".
7. **Bad data never breaks the notch.** Anything that fails validation falls back to `fallback`, which is today's text card.

## Design language

The aim is that these feel like objects, not chat cards.

- **The notch becomes the thing.** Content sits straight on the true black, with no nested cards or borders. The shape springs to fit it using the existing `NotchMotion.morph`.
- **One hero per surface.** A product photo, a big number, or a recipient. Everything else is quieter.
- **Colour comes from the content.** The accent is taken from the product image or brand and feeds the existing Voice Glow, so a Receipt for a red sneaker glows faintly red.
- **States morph, they never swap.** A Letter folds into "Sent to Ali". A Receipt stamps "Ready to pay".
- **Numbers feel alive.** Tabular digits that count up, and charts that draw in.
- **Voice and screen move together (signature, Phase 5).** As Flow says "up 12%", that figure lights up. No other assistant does this well, so it's our most distinctive idea.

Each template has its own character:

| Template | Object | Signature detail |
|---|---|---|
| Letter | Email | Serif body (New York), recipient chips, changed words shimmer on revision |
| Receipt | Order | Product hero, perforated edge, large price, "Finish in browser" |
| Ledger | Earnings | Huge number, delta against last month, bars that draw in, top sources |
| Day | Calendar | Time ribbon with a clash shown as a hot spot |
| Change | Local agent result | Files changed, tests passed, PR link. Fits the voice-driven coding focus |
| Pass | Travel, bookings | Wallet-style stub |
| Compare | Options | 2–3 columns, pick by saying "the second one" |
| Track | Live progress | Lives in the ears, like a Live Activity |
| Approval | Any other connector write | Clean before-and-after of the exact arguments |

Inspiration, for principles and never copied:

- **Apple:** Dynamic Island, Live Activities, Wallet
- **Products:** Flighty, Family, Stripe Dashboard, Mercury, Copilot Money, Linear, Things, Raycast
- **Motion:** Rauno Freiberg and Emil Kowalski's interaction writing
- **Libraries:** hand-built bars in the notch; shadcn/ui, Tremor, visx and Motion for the React twin

## Build order

Each phase ships something usable. The priority is one surface that's excellent end to end, then coverage.

### Phase 0: Direction and foundation (desktop)

1. Land `fix/no-fake-notch` first. Its uncommitted edits touch `NotchLayout`, `NotchPanel`, `NotchView` and `Snapshot`, the same files this work changes.
2. Save this plan as the spec: `docs/superpowers/specs/2026-11-05-generative-surfaces-design.md`.
3. Build static Letter, Receipt and Ledger from fixtures only. **You review the PNGs from `collabute-notch --snapshot` and sign off on the look before any plumbing.**
4. Spike the three native unknowns:
   - Does the scroll wheel reach a `canBecomeKey = false` panel?
   - Can the 640×350 canvas grow safely on small screens?
   - How do click targets behave inside a scroll view? Off-screen buttons may keep live frames, so pin actions outside the scrolling area.

### Phase 1: Email end to end (meeting-service, then desktop)

- **meeting-service:** new `src/chat/surfaces/` with the schema and `surfaceFromToolResult()` for `email_preview`, a `surface` stream event, `{type:"ui"}` in `VoiceTurnEvent`, and a surface-aware spoken reply.
- **desktop:** `src/shared/surfaces.ts`, one shared surface handler used by both voice loops in `system-dictation.ts` (the classic turn and Flow Live), and `NotchService.setSurface()` that re-sends after a helper restart, as `setJobs` does.
- **native:** a new `Surfaces/` folder, `type:"surface"` in `Protocol.swift`, `BodyKind.surface`, a `surface:` input to `NotchLayout.make`, and `updateMouseCapture` taking the mouse while a surface shows.
- **Behaviour:** Send, Cancel, voice "yes", voice edits, the morph to sent, and expiry. Behind a `COLLABUTE_SURFACES` flag, and older clients keep today's card.

### Phase 2: Cover everything Flow already does

- Automatic mapping for calendar, booking, Slack, schedules and Notion, plus Approval for `connector_action_preview`.
- The `showSurface` tool, added on spoken turns only.
- The Day template.

### Phase 3: Orders and earnings from the browser

- **Receipt:** read product, image, price and delivery from the cart page. Primary action opens checkout. Payment rules don't change. Optionally move to "Ordered" when a confirmation page is read.
- **Ledger:** read figures from the open tab, then apply the grounding check and source line. Uses the hand-built bars.
- Both add evals for page content that tries to inject text or buttons.

### Phase 4: Every agent, every screen

- The `show` MCP tool and a `surface` `RunEvent` for local agents, plus the Change template.
- Job approvals and results carry surfaces, reopened from the tray.
- React twin for Activity, chat history and the Windows HUD, built from the shared fixtures.
- Persistence: a `surface` display part first, which needs no migration. Then a gateway `flow_surfaces` table, because chat keeps only the last 3 sessions.

### Phase 5: Long tail and signature

- Blocks and the `compose` generator.
- Stage window for freeform HTML.
- Speech-synced reveals.
- Glance in the ears, and the Pass, Compare and Track templates.
- Inline typing, if voice edits prove insufficient. This means letting the panel take focus only on an explicit click.
- MCP Apps.

**Merge order for any cross-repo phase:** gateway (only when a schema changes), then meeting-service, then desktop. Backend work goes to the boat box. Notch and Swift work stays on this Mac. I verify and merge per the global rules.

## Critical files

**desktop**
- `native/CollabuteNotch/Sources/CollabuteNotch/`: `Protocol.swift`, `NotchModel.swift`, `NotchLayout.swift`, `NotchPanel.swift` (`canvas`, `updateMouseCapture`), `NotchView.swift` (`BodyKind`), `Snapshot.swift`, `SelfTest.swift`, new `Surfaces/`
- `src/shared/types/notch.ts`, `src/shared/voice-agent.ts`, new `src/shared/surfaces.ts`
- `src/main/services/notch/notch-service.ts`
- `src/main/services/dictation/system-dictation.ts` (`replyCard`, `answerConfirmation`, both turn loops)
- `src/main/services/local-agents/flow-tools.ts`, `types.ts`, `src/shared/agent-jobs.ts`
- Phase 4 twin: `src/renderer/features/chat/components/artifacts/`. Check the Windows HUD on `develop` (PR #243), which isn't on the current branch

**meeting-service**
- `src/chat/voice-turn.service.ts`, `voice-turn.helpers.ts`
- `src/chat/chat.types.ts` (`ChatStreamEvent`, `TOOL_GROUPS`), `chat.service.ts`, `pending-action.types.ts`, `src/chat/evals/`
- New `src/chat/surfaces/`

**Reuse rather than rebuild**
- `NotchMotion`, `notchBody` and `notchRow` transitions, `NotchPill`, `notchClickTarget`, `NotchGlow`
- `pendingConfirmationFrom`, `confirmPendingAction`, `classifyConfirmation`
- The `createArtifact` generator pattern and the `collabute-artifact://` sandbox

## Verification

- **Design:** every fixture through `collabute-notch --snapshot`, in both notch and no-notch layouts, plus Persian for right-to-left. You review the PNGs.
- **Native:** `swift test` in `native/CollabuteNotch` for layout and fixture decoding. `SelfTest.swift` clicks every surface action through real panel events.
- **Schema:** Bun tests for desktop parsing, targeted Jest in meeting-service on the boat box, using the same fixtures.
- **Safety evals in `src/chat/evals/`:**
  - An email or page tries to add a button or change a recipient.
  - A surface shows a figure not in the tool results.
  - A pending action expires while on screen.
- **Speed:** extend the voice-turn timeline with `surface` marks. The automatic route must add no model call, and I'll report measured time from tool result to notch.
- **End to end:** on `dev:develop`, say "email me a test note", check the Letter appears, revise it by voice, send it, and confirm it arrives. Send only to your own address, since DEV writes are real. Repeat through Flow Live.
- **Failure:** kill the helper mid-surface and confirm it comes back. Send a malformed surface and confirm the text card shows.
- **Fallback:** an older desktop against the new server still gets today's card.

## Open risks

- Scroll in a non-key panel is untested, and Sheet depends on it. Phase 0 settles it. The fallback is paging, or opening Stage.
- Reading earnings from a tab depends on what the dashboard shows, so results will vary by site. The grounding check makes that safe rather than wrong.
- Building each component twice is the real cost of the twin. Keeping templates to about 10, and sharing fixtures, keeps that bounded.
- `numericText` needs macOS 14 while the helper targets 13, so it's guarded like `Notch.hasGlow`.
- Some protocol details above come from secondary summaries. Check the A2UI and MCP Apps specs directly before relying on specifics.

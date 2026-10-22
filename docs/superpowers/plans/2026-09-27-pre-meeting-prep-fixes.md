# Pre-meeting prep — fixes 1–3

Source: [`docs/pre-meeting-prep-ux-review.md`](../../pre-meeting-prep-ux-review.md), items 1–3.
Order: **2 → 3 → 1**. Item 2 is desktop-only. Item 3 builds the prep slot that item 1 reuses.

## Status (2026-09-27)

Implemented on branch `fix/pre-meeting-prep-interactions` in desktop, gateway, meeting-service and communication-service. The answers below were chosen as defaults for the open questions at the end of this plan:

| Q | Decision |
| --- | --- |
| 1 | Removed the routine offer from the Notes tab (and its auto-run). The routine is still on the Routines page. No footer link. |
| 2 | Regenerating is limited by a 1-minute cooldown (429) rather than a per-hour count. |
| 3 | A claimed iMessage reply goes to the agent with `prepAnswer` context. Local quick replies ("hi", "thanks") are never claimed. |
| 4 | The answer stays **out of the shared summary**, because summaries are visible to participants, direct shares and the org-wide auto-share, and the answer is private to its owner. It goes into the owner's own meeting chat instead (`ChatService.buildPrepGoalPromptSection`, used by both `streamChat` and the Q&A paths in `QaService`). The Overview tab shows the owner a "What you wanted from this meeting" card with a **Did I get it?** button that asks the meeting chat. |
| 5 | Slack and Teams replies are out of scope. `delivered_via` is stored so the claim matches only the channel the question went out on. |
| 6 | Answers are visible to the owner only; every endpoint is scoped to the owner. |
| 7 | Only the owner of the calendar event can use Prepare now. |

Changes from the plan:
- Added a `delivered_via` column (migration `0116`), so an iMessage reply can't answer a question that went out on Slack.
- Orchestration moved from `CalendarNotificationService` into a new `calendar/meeting-prep.service.ts`, with the internal endpoint in `calendar/meeting-prep.internal.controller.ts`.
- The answer UI saves without an optimistic update; it shows "Saving…" and an inline error.
- There is no separate `loading` state; the slot stays hidden until the first fetch settles.

## Shared: one prep slot (desktop)

- New `features/meetings/components/meeting-prep-slot.tsx`: the only owner of the prep area above notes. Renders by state.
- New `features/meetings/lib/prep-slot-state.ts`, a pure function:
  `resolvePrepSlotState({ report, isLoading, isGenerating, error, startAt, meetingStatus, hasCalendarEvent, now })`
  → `loading | scheduled | not-ready | generating | failed | report | question | hidden`.
- Call `useMeetingPrepReport` once in `MeetingDetail`, before its early returns. Take `calendarEventId` from the `upcomingContext` prop.
- `MeetingNotesColumn` receives the slot as a prop and stops fetching on its own.

## Fix 2 — one brief

Desktop only.

- Notes tab, upcoming branch in `meeting-detail.tsx`: remove `MeetingRoutineOffer kind="prep"`. It runs the routine preview automatically on mount.
- Replace it with a small footer in the slot, "Get this before every meeting", that opens routine setup. Nothing runs automatically. See Q1.
- Test: opening the upcoming Notes tab never calls the routine preview.

## Fix 3 — states

### meeting-service

- Pull `generateAndStore(event)` out of `CalendarNotificationService.maybeSendBriefing` (facts → `MeetingBriefingService.generate` → `MeetingPrepReportService.save`). The cron job and the new endpoint both use it.
- `POST /calendar/events/:eventId/prep-report`:
  - scoped to the event owner (org + user)
  - generates now, sends no DM, returns the report
  - returns the existing report unless the body has `{ regenerate: true }`
  - rate-limited per user and event (see Q2)
- Cron: if a report already exists, skip generation and DM the stored `imessage` text. A note the user made by hand must never be overwritten.
- After every save, emit a `meeting-prep:ready` WebSocket event with `{ calendarEventId, meetingId }` through `WebsocketService.emitToUser`.

### desktop

- `user-notification-client.ts`: listen for `meeting-prep:ready`, forward it over a new IPC channel `MEETINGS_PREP_REPORT_READY`, and have the renderer invalidate `meetingKeys.prepReport`.
- Add IPC channel `MEETINGS_GENERATE_PREP_REPORT` and preload method `meetings.generatePrepReport`. The new `useGeneratePrepReport` mutation writes the result into the query cache.
- States and copy:
  - `scheduled` (more than 15 min to start, no report): "Prep lands about 10 minutes before." + **Prepare now**
  - `not-ready` (15 min or less, no report): "No prep yet." + **Prepare now**
  - `generating`: skeleton + "Reading past meetings and open work…"
  - `failed`: inline error + **Try again**
  - `hidden`: no calendar event, or the meeting is no longer scheduled or live and has no report
- Header on report and question cards: "Prepared 9:50" (from `createdAt`) + **Regenerate** in an overflow menu.
- Put the 15-minute lead window in one shared constant, matching `BRIEFING_LEAD_WINDOW_MINUTES`.

## Fix 1 — answer the question

### Schema (gateway only; applied when the gateway starts)

- `meeting_prep_reports` gets four nullable columns:
  - `answer text`
  - `answered_at timestamptz`
  - `answer_source text` (`desktop` | `imessage`)
  - `delivered_at timestamptz`
- Mirror the columns in meeting-service `database/schema/meeting-prep-reports.ts`. No migration there.

### meeting-service

- Cron: set `delivered_at` when the DM is delivered.
- `PUT /calendar/events/:eventId/prep-report/answer` with `{ answer }`:
  - scoped to the event owner
  - answers up to 2,000 characters
  - emits `meeting-prep:ready`
- `POST /internal/prep-reports/claim-answer` with `{ organizationId, userId, text, receivedAt }`:
  - Matches the latest report where `mode = 'question'`, `answer` is null, and `delivered_at ≤ receivedAt ≤ event end`.
  - On a match, saves the answer with `answer_source = 'imessage'` and emits `meeting-prep:ready`.
  - Returns `{ claimed: true, meetingTitle }` or `{ claimed: false }`.
- Use the answer as "What you wanted from this meeting" in:
  - meeting chat retrieval for that meeting
  - the summary step in `meeting-processor.workflow.ts`; the summary says whether it happened (see Q4)

### communication-service

- `MeetingServiceClient.claimPrepAnswer(...)`.
- In `imessage-runtime.service.ts`, after `recordInbound` and before the agent stream, call claim-answer. If it claims the message, pass `prepAnswer: { meetingTitle }` in `channelContext` so the agent confirms the answer is saved and still handles any request in the same text (see Q3).

### desktop

- Add `answer`, `answeredAt` and `answerSource` (all nullable) to `MeetingPrepReport` in `shared/types`.
- Question card:
  - "Before this meeting" label + the question + a "Your answer" textarea + **Save** (⌘↵)
  - once answered: "You said: …" + **Edit**; add "from iMessage" when `answerSource` is `imessage`
- `useAnswerPrepQuestion` mutation: optimistic update, inline error on failure.

## Tests

- desktop:
  - `prep-slot-state.test.ts`: every state, the 15-minute boundary, past meetings, meetings with no calendar event
  - the answer mutation's rollback on failure
- meeting-service:
  - claim-answer matching: outside the window, already answered, report mode, other user or org
  - the cron reuses an existing report
  - the generate endpoint is owner-scoped
  - the regenerate limit
- communication-service: the claimed path passes `prepAnswer`; the unclaimed path is unchanged.

## Rollout

- Deploy gateway (migration) → meeting-service → communication-service → desktop.
- Desktop treats the new fields as optional, so older backends still render.

## Unresolved questions

1. Keep the "pre-meeting brief" routine at all? It overlaps with the prep cron, which is on for everyone by default.
2. What should the regenerate limit be? Proposed: 3 per event per hour.
3. For an iMessage reply that claims the answer: should the agent confirm using that context, or should we send a fixed "Saved to {meeting}" reply and skip the agent?
4. Should the summary say whether "what you wanted" happened, or just show the goal?
5. Are Slack and Teams replies in scope? The question also goes out over those.
6. Should the answer be visible only to the owner, or also to teammates who can view the meeting?
7. Should attendees who don't own the calendar event get **Prepare now**? Prep is per owner today.

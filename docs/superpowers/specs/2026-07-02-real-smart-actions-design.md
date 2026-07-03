# Real Meeting Smart Actions — Design

**Date:** 2026-07-02
**Status:** Implementing (user directive: remove all mock code, wire real AI-backed actions)

## Problem

The Smart Actions panel (`meeting-smart-actions.tsx`) and transcript action
markers render mock data and no-op buttons. The renderer hook
`use-meeting-actions.ts` is gated behind `USE_MOCK = true`: every meeting shows
the same five hardcoded actions, "approve" flips a react-query cache flag and
nothing else, and "dismiss" is lost on refetch.

## Discovery (what already exists)

Exploration of all three repos showed the pipeline is ~95% built:

- **meeting-service** (backend, sibling repo): `ActionDetectorService`
  (Haiku via Vercel AI Gateway, `ACTION_DETECTION_MODEL`) with a post-meeting
  batch pass (`meeting-processor.workflow.ts` step `detect-smart-actions`) and
  a live 10-minute cron pass (`live-action-detection.workflow.ts`), persisting
  to `meeting_detected_actions`. HTTP routes exist and are auth-guarded:
  - `GET /meetings/:id/actions` → `MeetingActionsResponse`
  - `POST /meetings/:id/actions/detect` → `DetectedAction` (selection detect)
  - `POST /meetings/:id/actions/:actionId/dispatch` → `DetectedActionDispatchResponse`
  - Dispatcher handles all kinds for real: CREATE_TASK → task-service,
    SEND_MESSAGE → communication-service (`sendMessageFromAction`),
    LOG_DECISION/SAVE_NOTE → inbox notes, ASK_AI → returns `chatPrompt`.
- **gateway**: `/api/meetings*` wildcard-proxies to meeting-service with the
  `/api` prefix stripped and identity headers injected. No changes needed.
- **desktop main**: IPC handlers for all three channels already exist
  (`handlers.ts:4055-4163`), fail-soft, calling the gateway with the bearer
  token. Preload bridge `window.collabute.meetingActions.*` is complete and typed.

## Gaps this change closes

1. **Renderer mock** — `USE_MOCK`, `buildMockActions`, `classifySelection` in
   `src/renderer/features/meetings/hooks/use-meeting-actions.ts`. Deleted
   permanently; hooks call the preload bridge directly. This is the only mock
   data provider in the renderer (verified by exhaustive grep).
2. **ASK_AI does nothing visible** — dispatch returns `chatPrompt` but the UI
   ignores it. Fix: `MeetingSmartActions` gains `onAskAI(prompt)`; on a
   successful dispatch carrying `chatPrompt` it invokes the callback.
   `MeetingDetail` passes `onAskAI={(p) => void handleSend(p)}` — `handleSend`
   already opens the AI tab and streams the QA answer for this meeting.
3. **Silent failures** — dispatch failure currently reverts the card with no
   feedback. Fix: sonner `toast.error` with the backend error.
4. **Dismiss is not persisted** — no backend status endpoint. Fix (small
   cross-repo addition):
   - meeting-service: `PATCH /meetings/:id/actions/:actionId` with Zod body
     `{ status: 'DISMISSED' | 'PENDING' }` (deliberately excludes EXECUTED —
     only dispatch may claim execution), org-scoped update in
     `MeetingActionsService.setStatus`.
   - desktop: new `MEETING_ACTIONS_SET_STATUS` IPC channel, fail-soft main
     handler, preload `meetingActions.setStatus`, and
     `useSetMeetingActionStatus` calls it (optimistic patch kept, revert on
     failure).

## Non-goals

- No changes to detection prompts/models or the Inngest schedules.
- No gateway changes (wildcard proxy covers the new PATCH route).
- CREATE_TASK actions stay with the existing TaskSuggestion pipeline
  (filtered out of this panel by design).

## Error handling

- `list` fails soft (empty response) when offline/unauthenticated — unchanged.
- `detectSelection` throws; callers already surface inline errors.
- `dispatch` returns `{ success:false, error }`; UI reverts optimistic state
  and toasts.
- `setStatus` fails soft; UI reverts optimistic dismissal and toasts.

## Testing

- Desktop: typecheck + existing vitest suites; manual verification of the
  meeting detail flow.
- meeting-service: tsc + build (jest install is broken in that repo; known).

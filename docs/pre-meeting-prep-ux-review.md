# Pre-meeting prep — UX/UI review

**Date:** 2026-09-27
**Feature:** pre-meeting note and question ([desktop #141](https://github.com/collabute/collabute-desktop/pull/141), meeting-service #104, gateway #136)
**Reviewed at:** desktop `babb02f`, meeting-service `ea1f35e`, gateway `4b3e3da`, communication-service `develop`
**Plan for items 1–3:** [`docs/superpowers/plans/2026-09-27-pre-meeting-prep-fixes.md`](superpowers/plans/2026-09-27-pre-meeting-prep-fixes.md)

## Summary

The note itself is well grounded, but the interaction only goes one way. When the agent texts a question before a meeting, the answer goes nowhere: an iMessage reply is saved as a generic inbound message with no link to the meeting or the prep report, and the desktop shows the question as plain text with no way to reply. On top of that, an upcoming meeting's Notes tab now shows two different pre-meeting briefs, one above the other.

## What shipped

- Every 5 minutes, a cron job (`CalendarNotificationService.maybeSendBriefing`, EventBridge Scheduler on AWS) picks up events starting within 15 minutes. It builds facts, asks the model for a `report` (a markdown note) or a single `question`, stores the result in `meeting_prep_reports`, then texts the short `imessage` version to the user through iMessage, Slack or Teams.
- On desktop, `MeetingNotesColumn` renders `MeetingPrepNote` above the user's own notes.
- Selecting at least 8 characters of the note shows a floating "Ask agent" button. It quotes the selection into the composer, and replies stream inline in the Notes column through `useMeetingNotesChat`.

## Findings

### Critical: breaks what the feature promises

1. **Question mode is a dead end.**
   - The agent asks "what do you want from this meeting?", but there is nowhere to answer on desktop.
   - An iMessage reply only goes through `ImessageService.recordInbound` and the generic agent chat, which never ties it to the report.
   - Nothing shows whether the question was answered, and the answer never reaches the notes, the live meeting or the summary.
2. **Two prep briefs appear on the same screen.** For upcoming meetings, the Notes tab renders `MeetingRoutineOffer kind="prep"`, which runs the "Pre-meeting brief" routine automatically when the tab opens. `MeetingPrepNote` appears right below it, with different content and styling.
3. **There are no states before the note exists.**
   - The note only appears 5–15 minutes before the start time.
   - Before that, or when generation fails (a model failure stores nothing), the prep area shows nothing at all.
   - There is no placeholder, no "Prepare now", no loading state, no failure state and no retry.
   - There is no live push, only a 60-second query cache, so a note can arrive while the page is open and not show up.

### Important UX gaps

4. **"Ask agent" is hard to find and a bit broken.**
   - It only appears after a mouse selection of at least 8 characters, and nothing hints that it exists.
   - It can't be reached by keyboard.
   - It isn't kept inside the right edge of the window, and it disappears on any scroll.
   - The prefill replaces whatever the user had already typed.
   - `EnhancedChatInput` trims the prefill, which removes the two newlines added after the quote. The cursor lands at the end of the `> quote` line, so the user's question becomes part of the quote.
5. **The Notes tab has a second, weaker chat.**
   - `NotesChatLine` renders replies as plain text (`whitespace-pre-wrap`), so markdown shows up raw.
   - It has no tool cards, citations, copy or retry.
   - `MeetingNotesChatInput` drops attachments, slash commands and follow-up chips.
   - The same history also appears in the AI tab with the full renderer.
   - All earlier meeting chat is loaded in above the user's own notes, pushing the editor down, and it can't be collapsed.
6. **The question card has no framing.** Only report mode gets the "Before this meeting" label. A question shows as a bare paragraph, with no icon, no timestamp and no sign it was also texted to the user.
7. **The user can't see where claims come from.** The note is built only from stored facts, but it doesn't link to the meetings, tasks or open problems it drew on. Nothing says "Prepared 9:50 · sent via iMessage" or shows whether delivery failed.
8. **The note doesn't carry through the meeting.**
   - It can't be dismissed or collapsed, so it sits above the notes during the live meeting.
   - After the meeting, the default tab changes to Overview, and the summary never follows up on it (for example, whether the open problems were resolved).
9. **There's no way to give feedback or regenerate.** No "not useful" option and no way to get a new version, so there is no quality signal.

### Polish

10. **Light theme looks broken.** `prose-invert` is hard-coded in `MeetingPrepNote`, so light mode gets light text on a light background. `meeting-summary-card.tsx` handles this correctly by checking `resolvedTheme`.
11. **Logos are weak and have a privacy cost.**
    - They are 16px with no names and no tooltip (only `alt` text), and person subjects are ignored entirely.
    - The Google favicon service receives every attendee's company domain.
12. **Nothing outside the meeting page shows the note exists.** The upcoming list, home screen and 10-minute desktop reminder don't mention it. Users without iMessage, Slack or Teams get a note saved quietly and will likely never find it.
13. **Accessibility:**
    - The floating button can't be reached with the keyboard.
    - Streaming replies have no `aria-live`, so screen readers aren't told when text arrives.
    - The only streaming indicator is a trailing `…`.
14. **The setting is hard to find.** Prep can only be turned off under Sidekick's iMessage behavior settings (`sidekick-behavior-settings.tsx`). There is no desktop-level toggle for users without iMessage.

## Priority

| Order | Items | Where |
| --- | --- | --- |
| First | 1, 2, 3 | **Implemented** on `fix/pre-meeting-prep-interactions`. The answer reaches the owner's meeting chat and Overview, not the shared summary (see the plan's Status section) |
| Next | 4, 5, 10 | Desktop, small and concrete |
| Later | 6–9, 11–14 | Mostly desktop |

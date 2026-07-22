# Collabute Desktop Meeting Library Design System

## Product Context

Collabute Desktop is a macOS Electron app for recording meetings, displaying transcripts, and turning meeting outcomes into tasks. The meeting library is a dense, frequently scanned history view. A user should be able to identify a meeting, its people, its state, and whether it produced useful follow-up without opening the detail view.

## Target Surface

- Surface: desktop meeting library, dark theme by default.
- Layout: a full-width scrollable list grouped into Upcoming and Recent sections.
- Current row anatomy: circular date badge, title, metadata, optional folder control, participant avatar stack, and hover-only delete action.
- Design goal: retain compact list density while creating clear information groups and keeping every overlay within the viewport.
- Do not turn the list into oversized cards or a marketing dashboard.

## Data Available on Every Meeting List Item

- Title
- Source: Manual, Google Meet, or Zoom
- Status: Scheduled, In progress, Processing, Transcript ready, Completed, or Failed
- Scheduled and actual start/end timestamps
- Participant count and participant preview identities/avatars
- Task count
- Whether transcription exists
- Mode: standard meeting or Meeting Room
- Folder membership loaded by the row
- Viewer access and shared-by identity

Do not invent summaries, quality scores, topics, or decisions in list-row designs. Those exist only on meeting details and would require an API expansion.

## Core UX Rules

1. Participants belong with participant metadata, never as an isolated far-right action.
2. A participant hover/focus surface must use collision-aware placement. Prefer a top-aligned popover or a portal that flips left/top near viewport edges.
3. The row's primary click target remains the meeting title/content. Participant, folder, delete, and overflow controls must remain independently interactive.
4. Persistent information should not depend on hover. Destructive and secondary controls may appear on hover/focus.
5. Use progressive disclosure: show the most useful fields in the row and put lower-priority actions in an overflow menu.
6. Long titles truncate cleanly and must not push participants or status out of view.
7. Preserve keyboard focus states and reduced-motion support.
8. At narrower widths, collapse low-priority columns into metadata instead of horizontal scrolling.

## Information Priority

### Primary

- Date/time
- Meeting title
- Participant identities/count

### Secondary

- Duration
- Task count, especially when non-zero
- Transcript/processing state
- Source

### Tertiary

- Meeting Room mode
- Folder
- Shared-by identity
- Delete and more actions

## Design Tokens

### Dark Theme

| Token          | Value     |
| -------------- | --------- |
| Background     | `#1a1a1a` |
| Foreground     | `#e7e7e7` |
| Card / popover | `#232323` |
| Muted surface  | `#262626` |
| Muted text     | `#a8a8a8` |
| Accent         | `#217ce5` |
| Border         | `#333333` |
| Destructive    | `#ef4444` |
| Success        | `#22c55e` |
| Warning        | `#f59e0b` |

### Light Theme

| Token          | Value     |
| -------------- | --------- |
| Background     | `#f6f7f9` |
| Foreground     | `#0f172a` |
| Card / popover | `#ffffff` |
| Muted surface  | `#eef2f6` |
| Muted text     | `#6b7280` |
| Accent         | `#217ce5` |
| Border         | `#e2e8f0` |

### Typography

- Font: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- Section label: 11px, medium, uppercase, wide tracking, muted
- Row title: 12px, medium, foreground
- Metadata: 10px, muted
- Tooltip/popover: 10-11px, foreground on popover
- Counts/status pills: 9-10px, medium

### Spacing and Shape

- List viewport padding: 8px horizontal, 16px vertical
- Section gap: 32px
- Row vertical gap: 2px
- Row content padding: 4-8px, depending on direction
- Date badge: 40px circle, `bg-muted/80`, `border-border`
- Small avatar: 24px; overlap 10px when stacked
- Row radius: 6-8px
- Popover radius: 6-8px with border and restrained shadow

### Hover and Motion

- Row hover uses the existing subtle glass surface: translucent white at 6%, soft inset edge, and minimal shadow.
- 150-220ms transitions for hover and popover entry.
- Participant stacks may expand with restrained spring motion, but expansion must not cause the list viewport to overflow.
- Respect reduced motion by removing spring travel and retaining only immediate state changes.

## Existing Component Patterns to Preserve

- `DateBadge`: compact circular month/day marker with blue accent text.
- `ParticipantAvatarStack`: real avatars or initials with border rings and a `+N` overflow count.
- `MeetingSharedByBadge`: small outlined blue shared-by chip.
- Hugeicons for metadata and actions.
- `card-glass-hover` for row hover treatment.

## Content Examples for Drafts

Use representative rows from the attached current UI:

- Informal Persian Conversation Setup — 9:21 PM, 1h ago, 1m, 1 participant, 0 tasks, Meeting Room
- Casual Multilingual Communication Check — 6:15 PM, 4h ago, 0m, 1 participant, 0 tasks
- DFHQ Investor Series: Why MENA startups struggle with US capital, and how to win in 2026 w/ LvlUp Ventures & Cercli — 5:00 PM, 6h ago, 0 participants, 0 tasks
- Collaborate Startup Fundraising Reconnection — Jul 14, 10m, 1 participant, 0 tasks
- Intelico SaaS Management Platform Demo — Jul 10, 47m, 1 participant, 0 tasks

For redesigned rows, also demonstrate realistic non-zero states using fields already available: 4 participants, 3 tasks, Google Meet, transcript ready; and a Processing meeting with no tasks.

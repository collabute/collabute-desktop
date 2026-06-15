# Suggested-Action Chips — Design

**Date:** 2026-06-15
**Status:** Approved (pending spec review)

## Problem

When the AI chat assistant ends a message with a list of suggested next actions
(e.g. "If you want, I can next: 1. check whether the Teams app is installed,
2. search Teams for a specific topic, 3. summarize the recent thread"), those
options render as plain markdown text via Streamdown. The user must read the
option and **type** the answer to act on it.

We already have a clickable "disambiguation" UI
(`src/renderer/components/chat/artifacts/disambiguation-prompt-card.tsx`) for
structured tool calls, where the user just **selects**. We want the same
select-instead-of-type experience for these free-form suggestion lists.

## Key Constraint & Philosophy

These suggestion lists are **free-form prose** written by the backend agent
(meeting-service), not a structured tool call. We are doing **frontend-only
parsing** of the assistant's markdown — no backend change required, and it works
retroactively on messages already in history.

"Perfect" here means **fail-safe, not omniscient**:

- A **missed** suggestion is harmless — it still renders as readable text.
- A **false positive** is harmful — a factual numbered list would become one-tap
  send buttons, and a stray tap fires a message to the AI.

Therefore the detector is tuned to **never wrongly fire**. When confidence is
below threshold, we fall back to the existing plain-text render path unchanged.

## Decisions (from brainstorming)

1. **Location:** Frontend parses the text. No backend change.
2. **On tap:** Send immediately — the chip's text is sent as a new user message
   via the existing send path. No Continue button, no expiry.
3. **Detection:** Intelligent, multi-signal, fail-safe (see below).
4. **Replace, not augment:** the detected list is replaced by the chip group; the
   original list text is not duplicated.
5. **Styling:** reuse the disambiguation card's visual language so it feels native.
6. **Hierarchy:** chips are subordinate to the assistant's prose. The lead-in
   line becomes a muted, small label above the chips; chips do not visually
   out-shout the message body; original item order (1→2→3) is preserved.

## Detection Algorithm

Operate on the parsed markdown AST (mdast), not regex over raw text, so list
nodes, their position, and the preceding paragraph are reliably identified.

A list is converted to chips only when **all** of the following hold:

1. **Trailing position** — it is the last meaningful block of the message
   (nothing substantive after it but, at most, a short closing line).
2. **Offer lead-in** — the paragraph immediately before the list signals an
   offer: it ends with `:` and/or matches intent cues such as
   `I can`, `I could`, `Would you like`, `Do you want`, `If you want`,
   `Want me to`, `Next steps`, `shall I`, `let me know if you want`.
3. **Action-shaped items** — each item is short and reads like an offered action:
   starts with a verb or ends with `?`, under ~12 words, no nested lists, no
   code, no links.
4. **Stream complete** — the message has finished streaming. We never convert a
   partial message.

Signals are scored and compared against a threshold. Below threshold → render as
normal text. This is the "never wrongly fire" guarantee.

**Future-proof hook:** the parser also recognizes an explicit structured marker
(e.g. an HTML-comment fence the agent could emit later). If a one-line backend
convention is ever added, detection goes from "very good heuristic" to "exact"
with zero frontend changes.

## Components & Data Flow

- **`parseSuggestedActions(markdown)`** — a pure helper in its own file. Input:
  the assistant message markdown string. Output: either `null` (no match → render
  as today), or `{ leadIn: string, preText: string, actions: string[] }` where
  `preText` is the markdown **before the lead-in paragraph** (rendered as normal
  prose), `leadIn` is the offer sentence (rendered as the muted chip-group label),
  and `actions` is the ordered list of item texts. `preText` excludes the lead-in
  so it is never rendered twice. All heuristic logic lives here; fully
  unit-testable in isolation.

- **`SuggestedActions`** — a new component in
  `src/renderer/components/chat/suggested-actions.tsx`. Renders the muted lead-in
  label + an ordered chip group reusing the disambiguation card's chip styling.
  Each chip calls the send callback with its action text on click. Sends
  immediately; no selection/Continue step.

- **`MessageResponse`** (`src/renderer/components/chat/message.tsx`) — integration
  point. Before handing text to Streamdown, run `parseSuggestedActions`:
  - **Match:** render Streamdown for `preText`, then `<SuggestedActions />` for
    the chips.
  - **No match:** render Streamdown on the full message as today (path unchanged).

- **Send wiring:** chip tap → the same submit/`sendPrompt` callback already
  threaded into the chat input, so the chosen text becomes a new user message and
  the assistant responds. The callback is passed down to `MessageResponse` /
  `SuggestedActions`.

## Behavior Details

- **Tap sends the full item text**, not a truncated label.
- **Older-message chips stay tappable** — a suggestion is always actionable. No
  stale-disabling (YAGNI).
- **Order preserved** — chips appear in the same order as the source list.

## Edge Cases

- Streaming / partial message → no conversion (handled by signal #4).
- List in the middle of a message → not trailing → no conversion.
- Bulleted informational lists with no offer lead-in → no conversion.
- Factual numbered list at message end without an offer lead-in → no conversion.
- List items containing code, links, or nested lists → no conversion.
- The explicit structured-marker form → exact conversion.

## Testing

Table-driven unit tests on `parseSuggestedActions`:

- The exact Teams example from the screenshot → **fires**.
- A factual numbered list with no offer lead-in → **does not fire**.
- A list mid-message → does not fire.
- A bulleted info list → does not fire.
- Streaming / partial input → does not fire.
- The explicit-marker form → fires (exact).

Component-level: tapping a chip calls the send callback with the correct full
item text exactly once.

## Out of Scope

- No backend / meeting-service changes.
- No stale-chip disabling.
- No undo affordance (send is immediate).
- No change to the existing structured disambiguation tool path.

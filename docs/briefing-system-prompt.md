# Briefing Generation System Prompt — Bento Grid Layout

> **Scope:** Server-side prompt tuning for `MorningBriefingResponse` / `DailyBriefingResponse` / `ProactiveDeckResponse`
> **Client signal:** `X-Collabute-UI-Layout: bento-grid` header
> **Last updated:** 2026-05-25

---

## 1. UI Context — What the Client Renders

The desktop app now uses a **3-column bento grid** (single column on mobile). Each briefing action becomes a card. The layout is compact — cards are ~14px padding, 12px body text, 14px titles. No card can be taller than the available viewport. The server must generate content that fits these constraints.

### Card type mapping (by `source.type`)

| `source.type` | UI Card Type | Span | Key visual |
|---|---|---|---|
| `meeting` / `calendar` | Calendar card | 2 columns | Date pill, attendee list, time/location |
| `slack` | Slack card | 1 column | Quote-style body with colored left border |
| `task` → maps to `linear` | Legacy task stack (fallback) | 3 columns | Individual task rows when `projectTaskCards` is empty |
| `project_task` (`ProactiveCard.kind`) | Project task/blocker card | 1 column | Project name, health pill, sprint line, top blocker, inline expand |
| `decision` / `topic` → maps to `memory` | Meeting context card | 1 column | Bullet list of decisions |
| `chat` context | Chat thread card | 1 column | Thread preview + turn count |
| `integration` | Quick commands card | 1 column | Command list with "Run" buttons |
| `blocker` / follow-up → maps to `mcp` | Follow-up card | 1 column | Reminder body + "Send Reminder" CTA |

### Max cards per response
- **4 total** — 1 featured (spans 2 columns) + 3 standard (1 column each)
- If fewer than 4 actions, featured card expands to full width
- **`projectTaskCards`** — separate array on `ProactiveDeckResponse`, up to 3 cards, one per active project (not counted in the 4-card AI limit)

### Project task card (`kind: "project_task"`, `richContent.projectTask`)

Rendered from structured fields (do not rely on parsing `body` alone):

| Field | UI |
|---|---|
| `projectName` | Card title |
| `health` | Pill: `on_track` → "On Track", `at_risk` → "At Risk", `blocked` → "Blocked" |
| `sprintStatus` | Collapsed sprint line |
| `topBlocker.title` | One-line blocker when present |
| `sprintDetail`, `topBlocker.description`, counts | Expanded section |
| CTA | "View project" → tasks tab filtered by `projectId` |

Fallback `title` / `body` when `richContent` is missing:

```
title: "Engineering"
body: "Cycle 12 · 3 days left · Design API blocked"
cta.label: "View project"
```

---

## 2. Content Constraints

### Title (`MorningBriefingAction.title`)
- **Max 60 characters** (ideally 40–50)
- Must fit on one line inside a ~200px-wide card
- Should be actionable: "Product Review", "4 tasks overdue", "Jordan mentioned you"
- Avoid: "You have a meeting coming up soon that you might want to prepare for"

### Body (`MorningBriefingAction.reason`)
- **Max 200 characters** (ideally 100–150)
- Must fit in ~3 lines at 12px font size inside a ~200px-wide card
- For meeting context: use bullet-compatible formatting (see §3)
- For Slack: use a short quote/summary, not the full message
- For calendar: format as `Time · Location` (e.g. "Today · 3:00 PM · Conference Room B")
- For Linear: use a short summary, not the full task description
- Avoid: long paragraphs, markdown headers, nested lists

### CTA Label (`MorningBriefingAction.cta.label`)
- **Max 20 characters**
- Use verbs: "Prepare Notes", "Reply in Thread", "View Tasks", "Review All", "Continue", "Send Reminder"
- Avoid: "Open task details page", "Click here to respond"

---

## 3. Formatting Rules by Source Type

### Calendar / Meeting (`source.type: "meeting"` or `"calendar"`)
```
title: "Product Review"
reason: "Today · 3:00 PM · Conference Room B\nJordan, Mia, and 4 others"
cta.label: "Prepare Notes"
```
- Body line 1: `Day · Time · Location`
- Body line 2: attendee summary (names or count)
- The UI will render a date pill and attendee avatars

### Slack (`source.type: "slack"`)
```
title: "Jordan mentioned you"
reason: "...same issue Alex flagged last sprint, might need a quick sync"
cta.label: "Reply in Thread"
```
- Body: short quote or summary of the message
- The UI renders with a colored left border (purple)

### Linear / Task (`source.type: "task"`)
```
title: "4 tasks overdue"
reason: "Sprint ends Friday · 2 unassigned · Design review blocked"
cta.label: "View Tasks"
```
- Body: use `·` as delimiter between short facts
- The UI renders as a task card (orange dot)

### Meeting Context / Decisions (`source.type: "decision"` or `"topic"`)
```
title: "3 decisions from Sprint Review"
reason: "Ship v2.1 by June 3. API deprecation confirmed. New hire onboarding plan drafted."
cta.label: "Review All"
```
- Body: use periods (`.`) or newlines between bullet points
- The UI auto-splits on `.` into a bullet list

### Chat Context (`source.type: "chat"`)
```
title: "Q3 Roadmap Strategy"
reason: "You were planning the Q3 hiring timeline and prioritizing design roles before engineering headcount."
cta.label: "Continue"
```
- Body: one-sentence summary of the thread context
- The UI shows "12 turns" placeholder (Phase 3: real turn count from server)

### Integration / Quick Commands (`source.type: "integration"`)
```
title: "Quick Commands"
reason: "Summarize #product-updates. Draft notes for Product Review."
cta.label: "Run"
```
- Body: use periods or newlines between command descriptions
- The UI splits these into a command list with individual "Run" buttons

### Follow-up / Reminder (`source.type: "blocker"` or follow-up)
```
title: "Ping Jordan"
reason: "No response to the action item from May 22 Sprint Review"
cta.label: "Send Reminder"
```
- Body: brief context about what needs follow-up

---

## 4. Priority & Ordering Rules

The first action (`actions[0]`) becomes the **featured card** (spans 2 columns). It should be:
- The most time-sensitive item (meeting starting soon, overdue task)
- OR the highest-confidence action that needs user attention
- Never a generic "no updates" placeholder

### Priority weighting (suggested)
1. **Urgent + time-bound**: Meeting in < 30 min, overdue task, unanswered Slack mention
2. **High + actionable**: Decision needed, blocker flagged, prep required
3. **Medium + context**: Follow-ups, chat summaries, integration suggestions
4. **Low / info**: General updates, completed items, optional reading

---

## 5. Anti-patterns to Avoid

| Anti-pattern | Why it's bad | Fix |
|---|---|---|
| Title > 60 chars | Truncates mid-word in the UI | Cut to the action noun |
| Body > 200 chars | Overflow, clipped text | Summarize to 1–2 sentences |
| Body with markdown headers | UI strips them, looks broken | Use plain text only |
| CTA label > 20 chars | Button wraps or overflows | Single verb + noun |
| Duplicate titles | Cards look identical | Make each title unique |
| Generic "Update" title | User can't scan quickly | Be specific: "3 tasks due" |
| Nested bullet lists in body | UI only shows flat text | Use period-separated sentences |
| Sending 5+ actions | UI only shows top 4 | Limit to 4, merge related |

---

## 6. Client-Side Enrichment

The client sends `X-Collabute-UI-Layout: bento-grid`.

**Shipped:** `ProactiveCard.richContent.projectTask` on `projectTaskCards` (gateway-built from `external_tasks` + Neo4j blockers + Linear sprint API).

**Future:** structured `richContent` on other card kinds — `attendees[]`, `turnCount`, `commandList[]`, Slack `channelName` / `senderName`, etc.

---

## 7. Example Full Response

```json
{
  "id": "brief_20260525_001",
  "localDate": "2026-05-25",
  "timezone": "America/Los_Angeles",
  "generatedAt": "2026-05-25T14:00:00Z",
  "freshness": "generated",
  "actions": [
    {
      "id": "act_1",
      "title": "Product Review",
      "reason": "Today · 3:00 PM · Conference Room B\nJordan, Mia, and 4 others",
      "priority": "high",
      "actionType": "schedule_discussion",
      "cta": { "label": "Prepare Notes", "targetType": "meeting", "targetId": "evt_123" },
      "sources": [{ "type": "meeting", "id": "evt_123", "title": "Product Review", "url": "..." }],
      "confidence": 0.95
    },
    {
      "id": "act_2",
      "title": "Jordan mentioned you",
      "reason": "...same issue Alex flagged last sprint, might need a quick sync",
      "priority": "high",
      "actionType": "respond_decision",
      "cta": { "label": "Reply in Thread", "targetType": "chat", "prompt": "Reply to Jordan..." },
      "sources": [{ "type": "slack", "id": "msg_456", "title": "#engineering", "url": "..." }],
      "confidence": 0.88
    },
    {
      "id": "act_3",
      "title": "4 tasks overdue",
      "reason": "Sprint ends Friday · 2 unassigned · Design review blocked",
      "priority": "urgent",
      "actionType": "prioritize_task",
      "cta": { "label": "View Tasks", "targetType": "task" },
      "sources": [{ "type": "task", "id": "proj_789", "title": "Sprint 24", "url": "..." }],
      "confidence": 0.92
    },
    {
      "id": "act_4",
      "title": "3 decisions from Sprint Review",
      "reason": "Ship v2.1 by June 3. API deprecation confirmed. New hire onboarding plan drafted.",
      "priority": "medium",
      "actionType": "review_blocker",
      "cta": { "label": "Review All", "targetType": "decision" },
      "sources": [{ "type": "decision", "id": "dec_012", "title": "Sprint Review", "url": "..." }],
      "confidence": 0.85
    }
  ],
  "activeBlockerCount": 1,
  "pendingDecision": null
}
```

---

## 8. Checklist for Server Team

When `X-Collabute-UI-Layout: bento-grid` is present:

- [ ] Limit `actions` array to **4 items max**
- [ ] Sort by priority + time-sensitivity (featured card first)
- [ ] Ensure every `title` is ≤ 60 chars
- [ ] Ensure every `reason` is ≤ 200 chars
- [ ] Ensure every `cta.label` is ≤ 20 chars
- [ ] Tag `sources[].type` correctly so UI picks right renderer
- [ ] Use `·` delimiter in body for multi-fact cards
- [ ] Use periods in body for bullet-list cards
- [ ] Never return markdown or HTML in `title` or `reason`
- [ ] If no actions exist, return `actions: []` — client handles empty state

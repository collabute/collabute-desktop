# Meeting trail: plan

The trail shows what happened because of a meeting: the moment something was said, the ticket it became, the messages sent, the coding agent's run, and the pull request it ended in. It sits on the meeting page as a right rail and later feeds a "Traced to {meeting}" card on Home.

## What exists today

All services share one Postgres database. Schema and migrations live only in **collabute-gateway** (additive, forward-only, applied on deploy; see its AGENTS.md).

| Link | Today |
|---|---|
| Meeting → moment (segment, time, quote) | Stored on `task_suggestions` (`source_segment_id`, `source_start_time`) and `meeting_detected_actions` (`span_*`) |
| Suggestion → ticket | Not stored. Only in `suggestion_audit_log.metadata.result` JSON; `executed_at`/`execution_result` are never written |
| Smart action → result | Not stored. Dispatch sets `status='EXECUTED'` and drops the result. Schedules are the exception (`schedules.source_meeting_id`) |
| Ticket → meeting | Not stored. `external_tasks` has no source columns; `internal_task_id` is never written |
| Meeting → Slack/Teams follow-up | Stored (`slack_suggestions`, `slack_message_threads.meeting_id`, `teams_suggestions`) |
| Meeting → manual Share to Slack/Teams | Not stored |
| Ticket → agent run → PR URL | Stored (`implementation_runs.task_id`, `pr_url`, `branch`), but `task_id` mixes id formats |
| PR merged, diff stats | Not stored. The GitHub webhook ignores `closed`; `delivered` means "accepted in Collabute", not merged. Stats are fetched live per review |
| Decision (memory graph) → meeting moment | Stored in Neo4j: `Decision{sourceQuote, sourceSegmentId, sourceStartTime}-[:MADE_DURING]->Meeting` |
| Decision → ticket | Not stored. Approved tasks link `Task-[:CREATED_FROM]->Outcome` (the follow-up), never to the `Decision`, so the decision tracker's task list is always empty |

## Bugs to fix first

Found while mapping; the trail depends on them.

1. Smart action **Create task** always fails: meeting-service posts to `/internal/tasks` on task-service, which doesn't exist, and the error is swallowed.
2. Smart action **Send message** sends `recipientName` to `/internal/slack/messages`, which requires `channelId`, so it 400s.
3. `implementation_runs.task_id` holds an `external_tasks.id`, an external id or a key depending on the caller. Normalise to `external_tasks.id` on insert.

## Design

**Derive the trail from source rows; don't keep a separate event log.** Each step already has a home table. We add the missing foreign keys and states, then join at read time, so the trail can't disagree with what the user sees elsewhere.

A meeting can have several **threads**. Each starts at one moment and runs: moment → ticket → messages → agent run → PR. The rail shows the most advanced threads first.

**Thread origins** (decided):
- **Decisions from the memory graph.** The strongest origin; shown as the "Decided" quote.
- **Follow-ups** (task suggestions) and **smart actions**.

When a follow-up or action comes from the same moment as a decision, it joins the decision's thread instead of starting its own. "Same moment" means the same transcript segment, or a start time within 30 seconds of it. This match happens when the trail is read, not stored: decisions and follow-ups are extracted separately with their own ids, so there's no reliable moment to write a link. Reading it keeps old and new meetings on the same rule.

### Schema (gateway migrations, all nullable and additive)

- `external_tasks`: `source_meeting_id`, `source_suggestion_id`, `source_action_id`, `source_segment_id`, `source_start_time real`; index `(organization_id, source_meeting_id)`.
- `meeting_detected_actions`: `result jsonb`, `executed_at timestamptz`.
- `implementation_runs`: `pr_number int`, `pr_state text` (open, closed, merged), `pr_merged_at timestamptz`, `pr_head_sha`, `pr_additions int`, `pr_deletions int`, `pr_changed_files int`, `pr_checked_at timestamptz`; index on `pr_url`.
- New `meeting_share_events` (not `meeting_shares`, which is meeting-service's existing share-link table; a migration spec now blocks a second CREATE of any table): `id`, `organization_id`, `meeting_id`, `shared_by_user_id`, `channel` (slack, teams, email, link), `target_label`, `external_ref`, `url`, `created_at`. The channel list includes email and link from the start, but v1 only writes and shows Slack and Teams (decided). Adding email and copied links later is a writer and a UI change, with no migration.
- Backfill migration (UPDATE, not destructive): copy `metadata.result.internalTaskId` from `suggestion_audit_log` into `external_tasks.source_*` via `task_suggestions.source_meeting_id`, so existing meetings get a trail on day one.

`task_suggestions` isn't in the gateway's TypeScript schema any more; nothing here adds columns to it. We only start writing its existing `executed_at` and `execution_result`.

### Writers

| Service | Change |
|---|---|
| task-service (**done**) | On approve, pass the suggestion's meeting, id, segment and time into `cacheProviderTask`, and write `executed_at` and `execution_result` (id, key, url). Add the missing `/internal/tasks` route for smart actions, accepting `source_action_id`. |
| meeting-service (**done**) | Dispatch stores `result` and `executed_at`, and returns the stored result instead of running an executed action twice. Send message resolves the action's channel or person to a Slack channel, Slack user or Teams channel, and refuses to guess between two matches. Create task calls the new `/internal/tasks`. |
| communication-service (**done**) | Manual Share to Slack/Teams inserts a `meeting_share_events` row: recipient label, `channel:ts` or `conversation:message` ref, and a Slack permalink. Best effort; proactive sends aren't recorded twice. |
| gateway (**done**) | **Merges, checked three ways** (decided): every `pull_request` webhook, including `closed`, updates the PR snapshot on all runs sharing that `pr_url`; the 5-minute status poller re-checks open PRs from the last 30 days; and opening a trail re-checks open PRs older than 60 seconds. `getPullRequest` also returns `number`, `state`, `merged` and `merged_at`. Snapshot writes leave `updated_at` alone because the review flow relies on it. `task_id` is not normalised: the trail matches a run by ticket id, provider id or key, which avoids touching the launch paths. |

### Read API

`GET /api/meetings/:id/trail` in the **gateway** (**done**, `src/product/meeting-trail`). The gateway has the graph client, the GitHub App and the schema, and its own controllers are matched before the `/api/meetings*` proxy to meeting-service. It requires `meeting:view` and uses `buildMeetingAccessCondition` (404 for another organization's meeting, 403 when it isn't shared with you), and every query is scoped to the organization.

- **Decisions** come from `(:Decision {organizationId, sourceId: meetingId})`. If the graph is down, the trail still returns follow-up and action threads, with `decisionsAvailable: false`.
- **Fresh PR state:** open PRs checked more than 60 seconds ago are re-checked with GitHub, within a 2.5s budget. If GitHub is slower, the stored snapshot is returned and the check finishes in the background.
- **Meeting steps:** proactive follow-ups sent to Slack or Teams (`slack_suggestions` / `teams_suggestions` with status `sent`, linked with a Slack permalink), shared summaries (`meeting_share_events`), and schedules not created by a specific action.

The response shape is `MeetingTrailResponse` in the gateway's `meeting-trail.types.ts`, which the desktop mirrors:

```ts
interface MeetingTrailResponse {
  meetingId: string;
  threads: Array<{
    id: string; // the origin's source id
    origin: {
      kind: "decision" | "follow_up" | "action";
      sourceId: string;
      title: string;
      quote: string | null;
      speaker: string | null;
      segmentId: string | null;
      startTime: number | null; // seconds into the meeting
    };
    steps: MeetingTrailStep[]; // ticket, message, schedule, agent_run, pull_request; each has `at`
  }>;
  meetingSteps: Array<MessageStep | ScheduleStep>; // about the meeting as a whole, oldest first
  decisionsAvailable: boolean;
  generatedAt: string;
}
```

The assembler (rows in, threads out) is a pure function with its own unit tests. Threads with only an origin are left out. Threads are ordered by how far they got, then by recency.

### Desktop

- Types in `src/shared/types`, an IPC handler and a preload method, and a `useMeetingTrail` hook. It refetches on focus, and every 30 seconds while any run is queued or running or a PR is open.
- `MeetingTrail` on the meeting page:
  - Right rail at 1280px and wider; below Follow-ups on narrower windows.
  - Each step is a node on one lavender line: the moment (quote and time; click jumps to the transcript), ticket (opens task detail), message (opens Slack), agent run (opens the agent), PR (opens GitHub). The last step turns mint when merged.
  - Diffs show as "4 files · +38 −12". We don't store patches.
  - Hidden when there are no threads, and also when the endpoint returns 404, so the desktop can ship before or after the services.
- Later: a "Traced to {meeting}" card on Home for the most recent merged thread.

## Rollout

1. Gateway (**done** on `feat/meeting-trail`): migrations and backfill, PR tracking, the `/trail` endpoint. It deploys first.
2. task-service, meeting-service, communication-service (**done**): writers and bug fixes. Deploy task-service before meeting-service so Create task finds `/internal/tasks`.
3. Desktop: panel behind the 404-safe check.

Checks: typecheck, lint and build per service, plus CI. No local Jest runs in the backend repos. The desktop gets a preview fixture and screenshots, as the other redesign pages do.

## Decisions

1. **Origins:** decisions from the memory graph, plus follow-ups and smart actions.
2. **Merge detection:** GitHub webhook *and* a live GitHub check (poller plus a cached check when the trail is opened). Repos without the Collabute GitHub App show the PR but can't show "merged".
3. **Messages:** Slack and Teams in v1. Email and copied links are designed in and come next.

## Risks

- Graph decisions have a TTL (`expiresAt`). Old meetings may lose their decision origin, leaving their follow-up threads in place. Option: copy the decision's id, quote and time onto the trail rows when the link is written.
- `task_suggestions` isn't in the gateway's TypeScript schema; the writes go through task-service, which still defines it.

## Coverage added after v1 (done)

- **One ticket per action:** meeting-service claims the action (`DISPATCHING`) before any side effect, and a stale claim (2 min) can be retaken. Gateway migration 0123 adds a partial unique index on `external_tasks (organization_id, source_action_id)` as a backstop, and task-service returns the winning ticket if it hits it.
- **Teams DMs:** Send message also matches people in the Teams directory and DMs them by Microsoft id. Teams requires them to have the app; otherwise the action stays pending with that reason. When someone is in both Slack and Teams, Slack wins because its messages can be linked.
- **Slack DM links:** the internal send returns the real DM conversation and Slack's permalink.
- **Assignee by name:** `/internal/tasks` matches a spoken name to the Linear default team with the follow-up resolver, using confident matches only and never fuzzy ones; otherwise the ticket is filed unassigned.
- **Email and links:** a Gmail draft opened from the app is recorded through `POST /api/meetings/:id/share-events` and shown as "Gmail draft to …", since we can't know whether it was sent. Share links come straight from meeting-service's `meeting_shares` (token never read) as "Shared a private/public link".
- **Desktop panel:** done (`test-results/meeting-trail`).

Still open: link open counts (share links don't record views yet), Teams DMs to people without the app, Jira assignee matching, and Asana/Monday ticket creation.

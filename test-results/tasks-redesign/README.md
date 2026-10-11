# Tasks and task detail redesign

**Tasks page**
- **Header:** serif "Tasks. / *Nothing falls through.*" with real counts (action items to review, tasks, sync source).
- **Tabs:** pill tabs for Action items and Tasks.
- **Toolbar:** shared toolbar (`components/ui/filter-chips.tsx`, also used by Meetings) with pill chips, an always-visible search, and removable filter pills. The task count and Sync now sit on one quiet line.
- **Status groups:** one framed list per status, with hairline rows. Tone dots: in progress sand, in review lilac, to do sky, done mint. Keys show verbatim ("COL-184", not "Col-184"). Badges are pills in brand tones, and assignees get per-person tints.
- **Action items:** review cards keep their shape but get pill actions (Edit, Dismiss, Approve) and a "To review — Drafted by Collabute" header. Loading shows skeleton cards; empty, error and paid-plan states use the serif headline style.

**Task detail**
- **Title:** an editable serif title.
- **Labels:** Properties and Description become eyebrows.
- **Status and priority:** same tones as the list, with sentence-case labels.
- **Actions:** Copy key and Open in Linear are pill buttons.
- **Description:** headings are serif, and quotes become lavender pull quotes. The assignee picker uses tinted avatars.

Preview: `/test-results/tasks-redesign/index.html`, with `?view=detail`, `?theme=light` and `?state=empty|loading`.

[Action items](tasks-review.png) · [Tasks](tasks-list.png) · [Tasks, scrolled](tasks-list-scroll.png) · [Paper](tasks-light.png) · [Paper review](tasks-light-review.png) · [Empty](tasks-empty.png) · [Loading](tasks-loading.png) · [Narrow](tasks-narrow.png) · [Task detail](task-detail.png) · [Task detail, paper](task-detail-light.png) · [Task detail, narrow](task-detail-narrow.png)

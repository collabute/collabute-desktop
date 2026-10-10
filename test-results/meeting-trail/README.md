# Meeting trail

The right rail on the meeting page: one moment from the meeting followed to everything that came of it.

- **Thread:** the furthest-along thread is open. Its first node is the moment itself (Decided, Follow-up or Smart action): the quote in serif italic, its time in the call, and the speaker. Clicking it jumps to that moment in the transcript.
- **Steps:** a ticket (opens task detail), Slack or Teams messages, routines, the coding agent run, and the pull request. Each shows its provider label and time after the moment ("+12 min"). A merged PR turns mint and shows "PR #212 · 4 files · +38 −12". There are no diffs, because we don't store patches.
- **Live:** a running agent's node pulses, and the rail refreshes every 30s while an agent works or a PR is open.
- **Other threads:** listed under "Also from this meeting"; clicking one opens it.
- **Sent about the meeting:** proactive follow-ups and shared summaries.
- **Layout:** a sticky right rail at 1280px and wider; below that, it sits under Follow-ups and Smart actions at reading width. It's hidden when there's nothing to show, or when the gateway doesn't have the endpoint yet.

Preview: `/test-results/meeting-trail/index.html`, with `?theme=light` and `?state=single|running|open|empty|nograph`.

[Trail](trail.png) · [Agent running](running.png) · [PR open](open.png) · [Another thread](other.png) · [Paper](light.png) · [Narrow](narrow.png) · [Memory graph down](nograph.png)

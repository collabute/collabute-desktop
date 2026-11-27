import { describe, expect, it } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type { DetectedAction, MeetingActionsResponse } from "@shared/types";
import { meetingActionKeys } from "@renderer/features/meetings/hooks/use-meeting-actions";
import { MeetingSmartActions } from "./meeting-smart-actions";

function action(
  overrides: Partial<DetectedAction> & Pick<DetectedAction, "id">
): DetectedAction {
  return {
    meetingId: "meeting-1",
    intent: "COMMITMENT",
    confidence: 0.9,
    routing: "DIRECT",
    status: "PENDING",
    span: { segmentId: null, startTime: null, endTime: null, quote: "quote" },
    proposal: { kind: "CREATE_TASK", title: "Send the deck" },
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function render(actions: DetectedAction[]): string {
  const queryClient = new QueryClient();
  const data: MeetingActionsResponse = {
    meetingId: "meeting-1",
    detectedAt: "2026-01-01T00:00:00.000Z",
    model: null,
    actions,
  };
  queryClient.setQueryData(meetingActionKeys.list("meeting-1"), data);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MeetingSmartActions meetingId="meeting-1" />
    </QueryClientProvider>
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("MeetingSmartActions", () => {
  it("lists CREATE_TASK commitments once, collapsing duplicates", () => {
    const html = render([
      action({ id: "a", createdAt: "2026-01-01T00:00:01.000Z" }),
      action({
        id: "b",
        createdAt: "2026-01-01T00:00:02.000Z",
        proposal: { kind: "CREATE_TASK", title: "send the deck." },
      }),
      action({
        id: "c",
        intent: "DECISION",
        proposal: { kind: "LOG_DECISION", title: "Ship on Friday" },
      }),
    ]);

    expect(count(html, "<h4")).toBe(2);
    expect(html).toContain("Send the deck");
    expect(html).not.toContain("send the deck.");
    expect(html).toContain("Ship on Friday");
    expect(html).toContain("Create task");
  });

  it("shows a pending duplicate even if an earlier copy was dismissed", () => {
    const html = render([
      action({
        id: "a",
        status: "DISMISSED",
        createdAt: "2026-01-01T00:00:01.000Z",
      }),
      action({
        id: "b",
        createdAt: "2026-01-01T00:00:02.000Z",
        proposal: { kind: "CREATE_TASK", title: "Send the deck!" },
      }),
    ]);
    expect(count(html, "<h4")).toBe(1);
    expect(html).toContain("Send the deck!");
  });

  it("hides a group whose members are all dismissed", () => {
    const html = render([
      action({ id: "a", status: "DISMISSED" }),
      action({ id: "b", status: "DISMISSED" }),
    ]);
    expect(html).toBe("");
  });
});

import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@renderer/lib/theme/theme-provider";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { MeetingPrepReport } from "@shared/types";
import { MeetingPrepSlot } from "./meeting-prep-slot";
import { MeetingPrepGoalRecap } from "./meeting-prep-goal-recap";

const MINUTE_MS = 60 * 1000;

const question: MeetingPrepReport = {
  id: "prep-1",
  calendarEventId: "event-1",
  meetingId: "meeting-1",
  mode: "question",
  imessage: "What do you most want out of the Acme renewal call?",
  note: "",
  subjects: [],
  answer: null,
  answeredAt: null,
  answerSource: null,
  createdAt: "2026-09-27T09:50:00.000Z",
};

function renderWithReport(
  report: MeetingPrepReport | null,
  element: React.ReactElement,
  calendarEventId: string | null = "event-1"
): string {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(
    meetingKeys.prepReport("meeting-1", calendarEventId),
    report
  );
  return renderToStaticMarkup(
    <ThemeProvider>
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </ThemeProvider>
  );
}

function slot(options: { startsInMinutes?: number; isUpcoming?: boolean } = {}) {
  const startAt = new Date(
    Date.now() + (options.startsInMinutes ?? 60) * MINUTE_MS
  ).toISOString();
  return (
    <MeetingPrepSlot
      meetingId="meeting-1"
      calendarEventId="event-1"
      startAt={startAt}
      isUpcoming={options.isUpcoming ?? true}
      onAsk={() => {}}
    />
  );
}

describe("MeetingPrepSlot", () => {
  it("offers Prepare now while the meeting is more than 15 minutes out", () => {
    const html = renderWithReport(null, slot({ startsInMinutes: 60 }));

    expect(html).toContain("Before this meeting");
    expect(html).toContain("Prep lands about 10 minutes before it starts.");
    expect(html).toContain("Prepare now");
  });

  it("says there is no prep yet inside the lead window", () => {
    const html = renderWithReport(null, slot({ startsInMinutes: 5 }));

    expect(html).toContain("No prep yet.");
    expect(html).toContain("Prepare now");
  });

  it("renders nothing for a finished meeting without a report", () => {
    expect(renderWithReport(null, slot({ isUpcoming: false }))).toBe("");
  });

  it("asks the question with an answer field, a disabled Save and Regenerate", () => {
    const html = renderWithReport(question, slot());

    expect(html).toContain(question.imessage);
    expect(html).toContain("Prepared");
    expect(html).toContain("Not sent");
    expect(html).toContain("Not useful");
    expect(html).toContain("Select text to ask");
    expect(html).toContain("Regenerate");
    expect(html).toContain('aria-label="Your answer"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Save<\/button>/);
  });

  it("shows a saved iMessage answer with Edit instead of the form", () => {
    const html = renderWithReport(
      { ...question, answer: "Agree on the pricing tier", answerSource: "imessage" },
      slot()
    );

    expect(html).toContain("You said (from iMessage)");
    expect(html).toContain("Agree on the pricing tier");
    expect(html).toContain("Edit");
    expect(html).not.toContain('aria-label="Your answer"');
  });

  it("hides Regenerate once the meeting is over and starts collapsed", () => {
    const html = renderWithReport(question, slot({ isUpcoming: false }));

    expect(html).toContain("Before this meeting");
    expect(html).toContain("Show");
    expect(html).not.toContain(question.imessage);
    expect(html).not.toContain("Regenerate");
  });

  it("shows a company as a monogram and links stored sources", () => {
    const html = renderWithReport(
      {
        ...question,
        deliveredAt: "2026-09-27T09:51:00.000Z",
        deliveredVia: "imessage",
        subjects: [{ kind: "company", label: "Acme", domain: "acme.com" }],
        sources: [{ meetingId: "meet-2", title: "Kickoff" }],
      },
      slot()
    );

    expect(html).toContain("Sent via iMessage");
    expect(html).toContain("Acme");
    expect(html).toContain('title="acme.com"');
    expect(html).toContain(">A<");
    expect(html).toContain("Kickoff");
    expect(html).not.toContain("google.com");
  });

  it("renders a report note without an answer field", () => {
    const html = renderWithReport(
      { ...question, mode: "report", note: "Ask Ada about the **Q4 start date**." },
      slot()
    );

    expect(html).toContain("Q4 start date");
    expect(html).not.toContain('aria-label="Your answer"');
  });
});

describe("MeetingPrepGoalRecap", () => {
  const recap = (
    <MeetingPrepGoalRecap
      meetingId="meeting-1"
      calendarEventId={null}
      onAskOutcome={() => {}}
    />
  );

  it("shows the owner's goal with a Did I get it? action", () => {
    const html = renderWithReport(
      { ...question, answer: "Agree on pricing", answerSource: "desktop" },
      recap,
      null
    );

    expect(html).toContain("What you wanted from this meeting");
    expect(html).toContain("Agree on pricing");
    expect(html).toContain("Did I get it?");
  });

  it("renders nothing without an answer", () => {
    expect(renderWithReport(question, recap, null)).toBe("");
    expect(renderWithReport(null, recap, null)).toBe("");
  });
});

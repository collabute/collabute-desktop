import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createDefaultMeetingViewerAccess,
  type MeetingListItem,
} from "@shared/types";
import { MeetingLibraryRow } from "./meeting-library-row";

const meeting: MeetingListItem = {
  id: "meeting-1",
  title: "Acme renewal",
  source: "GOOGLE_MEET",
  status: "SCHEDULED",
  scheduledStart: "2026-09-27T10:00:00.000Z",
  actualStart: null,
  actualEnd: null,
  createdAt: "2026-09-27T09:00:00.000Z",
  participantCount: 0,
  taskCount: 0,
  hasTranscription: false,
  mode: "STANDARD",
  viewerAccess: createDefaultMeetingViewerAccess(),
};

function renderRow(item: MeetingListItem): string {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MeetingLibraryRow meeting={item} onClick={() => {}} />
    </QueryClientProvider>
  );
}

describe("MeetingLibraryRow prep badge", () => {
  it("shows Prep when the meeting has a note", () => {
    const html = renderRow({ ...meeting, prep: { mode: "question" } });
    expect(html).toContain("Prep");
    expect(html).toContain("Acme renewal");
  });

  it("omits the badge when there is no note", () => {
    const html = renderRow(meeting);
    expect(html).not.toContain(">Prep<");
  });
});

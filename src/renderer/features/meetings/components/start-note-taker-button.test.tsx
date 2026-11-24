import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RecordingStatus } from "@shared/types";
import { StartNoteTakerButton } from "./start-note-taker-button";

function render(status: RecordingStatus, withOpenLive = true): string {
  return renderToStaticMarkup(
    <StartNoteTakerButton
      recordingStatus={status}
      onStart={() => undefined}
      onOpenLive={withOpenLive ? () => undefined : undefined}
    />
  );
}

describe("StartNoteTakerButton", () => {
  it("offers to start the note taker when nothing is recording", () => {
    for (const status of ["idle", "processing"] as const) {
      const html = render(status);
      expect(html).toContain("Start note taker");
      expect(html).not.toContain('disabled=""');
    }
  });

  it("shows a disabled starting state while the recording spins up", () => {
    const html = render("starting");
    expect(html).toContain("Starting…");
    expect(html).toContain('disabled=""');
  });

  it("links to the live meeting while recording instead of starting another", () => {
    for (const status of ["recording", "paused", "stopping"] as const) {
      const html = render(status);
      expect(html).toContain("Taking notes");
      expect(html).not.toContain("Start note taker");
      expect(html).not.toContain('disabled=""');
    }
  });

  it("is disabled while recording when there is no live meeting to open", () => {
    expect(render("recording", false)).toContain('disabled=""');
  });
});

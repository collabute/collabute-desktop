import { describe, expect, it, mock } from "bun:test";
import type { TranscriptSegment } from "../../shared/types";

const noop = () => undefined;
mock.module("electron", () => ({
  app: { getPath: () => "/tmp", isPackaged: false, getVersion: () => "0.0.0", on: noop },
  BrowserWindow: class {
    static getAllWindows() {
      return [];
    }
  },
  desktopCapturer: { getSources: async () => [] },
  ipcMain: { handle: noop, on: noop, removeHandler: noop },
  nativeImage: { createEmpty: noop, createFromPath: noop },
  powerMonitor: { on: noop },
  screen: { getPrimaryDisplay: noop },
  session: {},
  shell: { openExternal: noop },
  systemPreferences: { getMediaAccessStatus: () => "granted" },
}));

const { RecordingService } = await import("./recording");
const { AudioStreamClient } = await import("./websocket/audio-stream-client");

type Internals = {
  streamClient: InstanceType<typeof AudioStreamClient> | null;
  state: { meetingId: string | null };
  setupStreamClientHandlers(): void;
  cleanup(): void;
};

function listening(meetingId = "m1") {
  const service = new RecordingService();
  const internals = service as unknown as Internals;
  const client = new AudioStreamClient();
  internals.streamClient = client;
  internals.state.meetingId = meetingId;
  internals.setupStreamClientHandlers();
  return { service, internals, client };
}

function segment(overrides: Partial<TranscriptSegment>): TranscriptSegment {
  return {
    id: "s1",
    meetingId: "m1",
    text: "hello",
    speaker: "me",
    startTime: 0,
    endTime: 1,
    confidence: 0.9,
    isFinal: true,
    source: "microphone",
    ...overrides,
  };
}

describe("RecordingService stream events", () => {
  it("counts only final lines with words as speech", () => {
    const { service, client } = listening();
    client.emit("transcription", segment({ isFinal: false, text: "uh" }));
    client.emit("transcription", segment({ isFinal: true, text: "  " }));
    expect(service.getState().lastMicSpeechAt).toBeNull();

    client.emit("transcription", segment({ isFinal: true, text: "hello" }));
    expect(service.getState().lastMicSpeechAt).not.toBeNull();
  });

  it("keeps the latest live names for the current meeting until the recording ends", () => {
    const { service, internals, client } = listening("m1");
    expect(service.getLiveSpeakerNames()).toBeNull();

    client.emit("speakerNames", { meetingId: "m1", names: { "them-1": "Ana" } });
    client.emit("speakerNames", { meetingId: "other", names: { "them-1": "Bo" } });
    client.emit("speakerNames", {
      meetingId: "m1",
      names: { "them-1": "Ana", "them-2": "Cy" },
    });
    expect(service.getLiveSpeakerNames()).toEqual({
      meetingId: "m1",
      names: { "them-1": "Ana", "them-2": "Cy" },
    });

    internals.cleanup();
    expect(service.getLiveSpeakerNames()).toBeNull();
  });
});

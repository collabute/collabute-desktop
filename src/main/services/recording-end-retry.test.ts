import { describe, expect, it, mock } from "bun:test";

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
const { MeetingApiError } = await import("./api/meeting-api-client");
const { timerRegistry } = await import("../utils/timer-registry");

type Retry = (
  meetingId: string,
  client: unknown,
  tokenProvider: unknown
) => void;

async function runRetries(endMeeting: () => Promise<unknown>) {
  const original = timerRegistry.setTimeout;
  const waits: Array<() => void> = [];
  (timerRegistry as { setTimeout: unknown }).setTimeout = (fn: () => void) => {
    waits.push(fn);
    return 0 as unknown as NodeJS.Timeout;
  };
  try {
    const service = new RecordingService();
    const client = { endMeeting: mock(endMeeting), updateToken: mock(noop) };
    (service as unknown as { retryEndMeeting: Retry }).retryEndMeeting(
      "m1",
      client,
      async () => "fresh-token"
    );
    for (let i = 0; i < 20 && waits.length > 0; i += 1) {
      waits.shift()!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return client;
  } finally {
    (timerRegistry as { setTimeout: unknown }).setTimeout = original;
  }
}

describe("RecordingService meeting end retry", () => {
  it("keeps trying to end a meeting until the server answers", async () => {
    let calls = 0;
    const client = await runRetries(async () => {
      calls += 1;
      if (calls < 3) throw new Error("offline");
      return {};
    });
    expect(client.endMeeting).toHaveBeenCalledTimes(3);
    expect(client.updateToken).toHaveBeenCalledWith("fresh-token");
  });

  it("stops when the server says the meeting can't be ended", async () => {
    const client = await runRetries(async () => {
      throw new MeetingApiError(409, "CONFLICT", "already ended");
    });
    expect(client.endMeeting).toHaveBeenCalledTimes(1);
  });

  it("gives up after its last retry", async () => {
    const client = await runRetries(async () => {
      throw new Error("offline");
    });
    expect(client.endMeeting).toHaveBeenCalledTimes(7);
  });
});

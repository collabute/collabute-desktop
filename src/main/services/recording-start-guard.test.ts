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

describe("RecordingService.start", () => {
  it("runs one start at a time, so a double click can't create two meetings", async () => {
    const service = new RecordingService();
    let calls = 0;
    (service as unknown as { startOnce: () => Promise<unknown> }).startOnce =
      () => {
        calls += 1;
        return new Promise((resolve) =>
          setTimeout(() => resolve({ success: true, meetingId: "m1" }), 10)
        );
      };

    const [first, second] = await Promise.all([service.start(), service.start()]);
    expect(first).toEqual({ success: true, meetingId: "m1" });
    expect(second).toMatchObject({ success: false, code: "RECORDING_STARTING" });
    expect(calls).toBe(1);

    // Once the first start settles, a new one runs again.
    await service.start();
    expect(calls).toBe(2);
  });
});

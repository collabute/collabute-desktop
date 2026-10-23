import { describe, expect, it } from "bun:test";
import { CloudBrowserService } from "./cloud-browser-service";
import type { StreamWindowOutcome } from "./stream-window";

function setup(options: {
  states: Array<Record<string, unknown>>;
  outcome: StreamWindowOutcome;
}) {
  const calls: string[] = [];
  const statuses: string[] = [];
  const windows: string[] = [];
  const queue = [...options.states];
  const service = new CloudBrowserService({
    request: async (method, path) => {
      calls.push(`${method} ${path}`);
      return queue.length > 1 ? queue.shift() : queue[0];
    },
    openWindow: (window) => {
      windows.push(window.url);
      return { outcome: Promise.resolve(options.outcome), close: () => undefined };
    },
    onStatus: (status) => {
      statuses.push(status.state);
      expect(status).not.toHaveProperty("desktopUrl");
    },
    sleep: async () => undefined,
  });
  return { service, calls, statuses, windows };
}

const open = {
  available: true,
  state: "open",
  desktopUrl: "https://desk.example/stream.html#token=x",
};

describe("CloudBrowserService.connect", () => {
  it("opens the stream, then saves on Done", async () => {
    const { service, calls, windows } = setup({
      states: [
        { available: true, state: "starting" },
        open,
        { available: true, state: "saving" },
        { available: true, state: "ready", sites: ["github.com"] },
      ],
      outcome: "done",
    });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(windows).toEqual([open.desktopUrl]);
    expect(calls).toContain("POST /api/agent-sandbox/connect/finish");
  });

  it("cancels the session when the window is closed", async () => {
    const { service, calls } = setup({
      states: [open, { available: true, state: "none" }],
      outcome: "closed",
    });
    expect(await service.connect()).toEqual({ status: "cancelled" });
    expect(calls.at(-1)).toBe("POST /api/agent-sandbox/connect/cancel");
  });

  it("reports a start that failed", async () => {
    const { service, windows } = setup({
      states: [
        { available: true, state: "starting" },
        { available: true, state: "failed", error: "Couldn't start" },
      ],
      outcome: "done",
    });
    expect(await service.connect()).toEqual({
      status: "failed",
      error: "Couldn't start",
    });
    expect(windows).toEqual([]);
  });

  it("joins a connect that is already running", async () => {
    const { service, windows } = setup({ states: [open, { available: true, state: "ready" }], outcome: "done" });
    const [a, b] = await Promise.all([service.connect(), service.connect()]);
    expect(a).toEqual(b);
    expect(windows.length).toBe(1);
  });
});

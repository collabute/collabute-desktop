import { describe, expect, it, mock } from "bun:test";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { spawn } from "node:child_process";
import type {
  SpeakerObserverObservation,
  SpeakerObserverStatus,
} from "./speaker-observer-bridge";

mock.module("electron", () => ({ app: {} }));

const { SpeakerObserverBridge, speakerObserverAppFromUrl } =
  await import("./speaker-observer-bridge");

class FakeHelper extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  pid = 4242;
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  commands: Array<{ action: string; hint?: unknown }> = [];

  constructor() {
    super();
    this.stdin.on("data", (data: Buffer) => {
      for (const line of data.toString().split("\n").filter(Boolean)) {
        this.commands.push(JSON.parse(line));
      }
    });
  }

  say(value: unknown): void {
    this.stdout.write(`${JSON.stringify(value)}\n`);
  }

  crash(): void {
    this.exitCode = 1;
    this.emit("exit", 1, null);
  }

  kill(signal: NodeJS.Signals): boolean {
    this.signalCode = signal;
    return true;
  }
}

function harness(restartDelaysMs = [5]) {
  const helpers: FakeHelper[] = [];
  const fakeSpawn = (() => {
    const helper = new FakeHelper();
    helpers.push(helper);
    return helper;
  }) as unknown as typeof spawn;
  const bridge = new SpeakerObserverBridge({
    binaryPath: "/fake/collabute-speakers",
    spawnProcess: fakeSpawn,
    restartDelaysMs,
    stopTimeoutMs: 200,
  });
  return { bridge, helpers };
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const hint = {
  app: "zoom" as const,
  meetingUrl: "https://zoom.us/j/1",
  selfName: "Behrooz",
};

describe("SpeakerObserverBridge", () => {
  it("starts the helper with the hint and relays its lines, even split mid-line", async () => {
    const { bridge, helpers } = harness();
    const observations: SpeakerObserverObservation[] = [];
    const statuses: SpeakerObserverStatus[] = [];
    bridge.on("observation", (observation) => observations.push(observation));
    bridge.on("status", (status) => statuses.push(status));

    bridge.start(hint);
    await tick();
    expect(helpers[0].commands).toEqual([{ action: "start", hint }]);

    helpers[0].say({
      type: "status",
      state: "watching",
      app: "zoom",
      method: "vision",
      windowTitle: "Zoom Meeting",
    });
    const line = JSON.stringify({
      type: "observation",
      app: "zoom",
      method: "vision",
      event: {
        type: "ACTIVE_SPEAKERS",
        observedAt: 7,
        names: ["Sara"],
        confidence: 0.9,
      },
    });
    helpers[0].stdout.write(line.slice(0, 20));
    helpers[0].stdout.write(`${line.slice(20)}\n`);
    await tick();

    expect(statuses.map((status) => status.state)).toEqual(["watching"]);
    expect(observations).toEqual([JSON.parse(line)]);
    bridge.destroy();
  });

  it("restarts a crashed helper and starts it again with the same hint", async () => {
    const { bridge, helpers } = harness();
    bridge.start(hint);
    await tick();
    helpers[0].crash();
    await tick(30);

    expect(helpers).toHaveLength(2);
    expect(helpers[1].commands).toEqual([{ action: "start", hint }]);
    bridge.destroy();
  });

  it("stops cleanly: asks the helper to stop, waits for it, and never restarts it", async () => {
    const { bridge, helpers } = harness();
    bridge.start(hint);
    await tick();

    const stopping = bridge.stop();
    await tick();
    expect(helpers[0].commands.at(-1)).toEqual({ action: "stop" });
    helpers[0].say({
      type: "status",
      state: "stopped",
      app: null,
      method: "vision",
      windowTitle: null,
    });
    await stopping;

    expect(helpers[0].signalCode).toBe("SIGKILL");
    helpers[0].crash();
    await tick(30);
    expect(helpers).toHaveLength(1);
    expect(bridge.isRunning()).toBe(false);
  });

  it("gives up waiting for a helper that never answers stop", async () => {
    const { bridge, helpers } = harness();
    bridge.start(hint);
    await tick();
    const started = Date.now();
    await bridge.stop();
    expect(Date.now() - started).toBeGreaterThanOrEqual(150);
    expect(helpers[0].signalCode).toBe("SIGKILL");
  });
});

describe("speakerObserverAppFromUrl", () => {
  it("names the app a meeting link opens in", () => {
    expect(
      speakerObserverAppFromUrl("https://meet.google.com/abc-defg-hij")
    ).toBe("meet");
    expect(speakerObserverAppFromUrl("https://acme.zoom.us/j/123")).toBe(
      "zoom"
    );
    expect(
      speakerObserverAppFromUrl("https://teams.microsoft.com/l/meetup-join/x")
    ).toBe("teams");
    expect(speakerObserverAppFromUrl("https://teams.live.com/meet/1")).toBe(
      "teams"
    );
    expect(speakerObserverAppFromUrl("https://acme.webex.com/meet/sara")).toBe(
      "webex"
    );
    expect(
      speakerObserverAppFromUrl("https://app.slack.com/huddle/T1/C1")
    ).toBe("slack");
    expect(speakerObserverAppFromUrl("https://example.com/call")).toBeNull();
    expect(speakerObserverAppFromUrl("not a url")).toBeNull();
    expect(speakerObserverAppFromUrl(null)).toBeNull();
  });
});

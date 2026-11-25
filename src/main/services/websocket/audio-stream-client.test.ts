import { describe, expect, it, jest, mock, spyOn } from "bun:test";
import { EventEmitter } from "node:events";

class FakeManager extends EventEmitter {
  opts: Record<string, unknown> = {};
  attempts: number;

  constructor(attempts: number) {
    super();
    this.attempts = attempts;
  }

  reconnectionAttempts(value: number): this {
    this.attempts = value;
    return this;
  }
}

class FakeSocket extends EventEmitter {
  connected = false;
  auth: unknown;
  io: FakeManager;
  emitted: Array<{ event: string; payload: unknown }> = [];

  constructor(options: { reconnectionAttempts: number; auth: unknown }) {
    super();
    this.io = new FakeManager(options.reconnectionAttempts);
    this.auth = options.auth;
  }

  override emit(event: string, ...args: unknown[]): boolean {
    if (event !== "connect" && event !== "disconnect" && event !== "connect_error") {
      this.emitted.push({ event, payload: args[0] });
    }
    return super.emit(event, ...args);
  }

  acked: string[] = [];

  emitWithAck(event: string, payload: unknown): Promise<unknown> {
    this.emitted.push({ event, payload });
    // The server answers each chunk a moment later.
    return new Promise((resolve) =>
      setTimeout(() => {
        this.acked.push(event);
        resolve({ success: true });
      }, 1)
    );
  }

  serverEmit(event: string, ...args: unknown[]): void {
    super.emit(event, ...args);
  }

  connect(): this {
    return this;
  }

  disconnect(): this {
    this.connected = false;
    return this;
  }
}

const sockets: FakeSocket[] = [];

mock.module("socket.io-client", () => ({
  io: (_url: string, options: { reconnectionAttempts: number; auth: unknown }) => {
    const socket = new FakeSocket(options);
    sockets.push(socket);
    return socket;
  },
}));

const { AudioStreamClient, buildSpeakerObservationBatches } = await import(
  "./audio-stream-client"
);

async function connectedClient(appVersion?: string) {
  const client = new AudioStreamClient();
  const connecting = client.connect({
    serverUrl: "http://localhost:8080",
    wsBaseUrl: "http://localhost:8080",
    token: "token",
    meetingId: "meeting-1",
    appVersion,
  });
  await Promise.resolve();
  await Promise.resolve();
  const socket = sockets.at(-1)!;
  socket.connected = true;
  socket.serverEmit("connect");
  await connecting;
  return { client, socket };
}

function connectError(message = "websocket error") {
  return Object.assign(new Error(message), { type: "TransportError" });
}

function audioChunk() {
  return {
    chunk: {
      source: "microphone",
      duration: 0.5,
      sampleRate: 16000,
      channels: 1,
      samples: 8000,
    },
    data: Buffer.from([0, 0, 0, 0]),
  } as unknown as Parameters<InstanceType<typeof AudioStreamClient>["sendChunk"]>[0];
}

describe("AudioStreamClient reconnects", () => {
  it("keeps reconnecting for the rest of the meeting once it has connected", async () => {
    const client = new AudioStreamClient();
    const errors: Error[] = [];
    client.on("error", (error) => errors.push(error));

    const connecting = client.connect({
      serverUrl: "http://localhost:8080",
      wsBaseUrl: "http://localhost:8080",
      token: "token",
      meetingId: "meeting-1",
    });
    await Promise.resolve();
    await Promise.resolve();
    const socket = sockets.at(-1)!;
    socket.connected = true;
    socket.serverEmit("connect");
    await connecting;

    expect(socket.io.attempts).toBe(Infinity);

    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    for (let attempt = 0; attempt < 12; attempt++) {
      socket.serverEmit("connect_error", connectError());
    }

    expect(errors).toHaveLength(0);
    client.sendChunk(audioChunk());
    expect(client.getSequenceNumber()).toBe(1);

    socket.connected = true;
    socket.serverEmit("connect");
    expect(client.getIsConnected()).toBe(true);
    expect(
      socket.emitted.filter((entry) => entry.event === "meeting:join")
    ).toHaveLength(2);

    client.destroy();
  });

  it("stops after repeated auth rejections instead of rotating tokens forever", async () => {
    const client = new AudioStreamClient();
    const errors: Error[] = [];
    client.on("error", (error) => errors.push(error));

    const connecting = client.connect({
      serverUrl: "http://localhost:8080",
      wsBaseUrl: "http://localhost:8080",
      token: "token",
      meetingId: "meeting-1",
    });
    await Promise.resolve();
    await Promise.resolve();
    const socket = sockets.at(-1)!;
    socket.connected = true;
    socket.serverEmit("connect");
    await connecting;

    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    for (let attempt = 0; attempt < 5; attempt++) {
      socket.serverEmit(
        "connect_error",
        Object.assign(new Error("Unauthorized"), { type: "UnauthorizedError" })
      );
    }

    expect(errors).toHaveLength(1);
    // The recording reads this to tell the user audio isn't arriving.
    expect(client.isGivenUp()).toBe(true);
    client.destroy();
  });

  it("holds about three minutes of audio while offline before dropping the oldest", () => {
    const client = new AudioStreamClient();
    (client as unknown as { config: unknown }).config = { meetingId: "m1" };
    const chunk = {
      chunk: {
        source: "microphone" as const,
        duration: 0.5,
        sampleRate: 16000,
        channels: 1,
        samples: 8000,
        timestamp: 0,
      },
      data: Buffer.alloc(4),
    };
    for (let i = 0; i < 800; i += 1) client.sendChunk(chunk as never);
    const queue = (client as unknown as { chunkQueue: Array<{ payload: { sequenceNumber: number } }> }).chunkQueue;
    expect(queue).toHaveLength(720);
    expect(queue[0].payload.sequenceNumber).toBe(80);
    client.destroy();
  });

  it("still gives up when the first connection never succeeds", async () => {
    const client = new AudioStreamClient();
    const errors: Error[] = [];
    client.on("error", (error) => errors.push(error));

    const connecting = client.connect({
      serverUrl: "http://localhost:8080",
      wsBaseUrl: "http://localhost:8080",
      token: "token",
      meetingId: "meeting-1",
    });
    await Promise.resolve();
    await Promise.resolve();
    const socket = sockets.at(-1)!;
    for (let attempt = 0; attempt < 5; attempt++) {
      socket.serverEmit("connect_error", connectError());
    }

    await expect(connecting).rejects.toThrow("websocket error");
    expect(errors).toHaveLength(1);
    expect(socket.io.attempts).toBe(5);

    client.destroy();
  });

  it("sends audio queued during a drop before ending the stream", async () => {
    const client = new AudioStreamClient();
    const connecting = client.connect({
      serverUrl: "http://localhost:8080",
      wsBaseUrl: "http://localhost:8080",
      token: "token",
      meetingId: "meeting-1",
    });
    await Promise.resolve();
    await Promise.resolve();
    const socket = sockets.at(-1)!;
    socket.connected = true;
    socket.serverEmit("connect");
    await connecting;

    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    for (let i = 0; i < 30; i += 1) client.sendChunk(audioChunk());
    socket.connected = true;
    socket.emitted = [];

    let ackedBeforeEnd = -1;
    const originalEmit = socket.emit.bind(socket);
    socket.emit = ((event: string, ...args: unknown[]) => {
      if (event === "audio:end") ackedBeforeEnd = socket.acked.length;
      return originalEmit(event, ...args);
    }) as typeof socket.emit;
    // socket.io fires "disconnect" inside disconnect().
    socket.disconnect = function (this: FakeSocket) {
      this.connected = false;
      this.serverEmit("disconnect", "io client disconnect");
      return this;
    };
    await client.disconnect();

    const events = socket.emitted.map((entry) => entry.event);
    expect(events.filter((event) => event === "audio:chunk")).toHaveLength(30);
    expect(events.indexOf("audio:end")).toBe(30);
    // The server took every queued chunk before being told the audio ended.
    expect(ackedBeforeEnd).toBe(30);
  });

  it("waits for a reconnect when stopped mid-drop, then hands over the backlog", async () => {
    const { client, socket } = await connectedClient();
    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    for (let i = 0; i < 12; i += 1) client.sendChunk(audioChunk());
    socket.emitted = [];

    let ackedBeforeEnd = -1;
    const originalEmit = socket.emit.bind(socket);
    socket.emit = ((event: string, ...args: unknown[]) => {
      if (event === "audio:end") ackedBeforeEnd = socket.acked.length;
      return originalEmit(event, ...args);
    }) as typeof socket.emit;
    socket.disconnect = function (this: FakeSocket) {
      this.connected = false;
      this.serverEmit("disconnect", "io client disconnect");
      return this;
    };

    const stopping = client.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(socket.emitted.map((entry) => entry.event)).not.toContain("audio:end");

    socket.connected = true;
    socket.serverEmit("connect");
    await stopping;

    const events = socket.emitted.map((entry) => entry.event);
    expect(events[0]).toBe("meeting:join");
    // Every chunk went out once, with an ack, before audio:end.
    expect(events.filter((event) => event === "audio:chunk")).toHaveLength(12);
    expect(ackedBeforeEnd).toBe(12);
    expect(events.indexOf("audio:end")).toBe(13);
  });

  it("ends the stream and reports the lost audio when the link never comes back", async () => {
    const { client, socket } = await connectedClient();
    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    for (let i = 0; i < 7; i += 1) client.sendChunk(audioChunk());
    socket.emitted = [];
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);

    jest.useFakeTimers();
    try {
      const stopping = client.disconnect();
      jest.advanceTimersByTime(7_999);
      await Promise.resolve();
      expect(socket.emitted).toHaveLength(0);
      jest.advanceTimersByTime(1);
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
      expect(socket.emitted.map((entry) => entry.event)).toEqual([
        "audio:end",
        "meeting:leave",
      ]);
      jest.advanceTimersByTime(2_000);
      await stopping;
    } finally {
      jest.useRealTimers();
    }

    expect(warn.mock.calls.flat().join(" ")).toContain("Discarding 7 queued audio chunks");
    warn.mockRestore();
  });
});

describe("AudioStreamClient meeting join", () => {
  it("asks for interim lines and names its build", async () => {
    const { client, socket } = await connectedClient("1.2.3");
    expect(socket.emitted.find((entry) => entry.event === "meeting:join")?.payload).toEqual({
      meetingId: "meeting-1",
      capabilities: ["transcript-interim"],
      appVersion: "1.2.3",
    });
    client.destroy();
  });
});

describe("AudioStreamClient audio clock", () => {
  it("stamps each chunk with the capture time of its first sample", async () => {
    const { client, socket } = await connectedClient();
    const chunk = audioChunk();
    chunk.chunk.timestamp = 1_764_000_000_123;
    client.sendChunk(chunk);
    await new Promise((resolve) => setTimeout(resolve, 80));
    const sent = socket.emitted.find((entry) => entry.event === "audio:chunk");
    expect((sent?.payload as { timestamp: number }).timestamp).toBe(1_764_000_000_123);
    client.destroy();
  });
});

describe("AudioStreamClient speaker observations", () => {
  const detector = { app: "zoom", method: "vision", version: "1.0.0" } as const;

  it("holds observations through a drop and sends them sorted on reconnect", async () => {
    const { client, socket } = await connectedClient();
    socket.connected = false;
    socket.serverEmit("disconnect", "transport close");
    client.sendSpeakerObservation(detector, {
      type: "ACTIVE_SPEAKERS",
      observedAt: 20,
      names: ["Sara"],
      confidence: 0.9,
    });
    client.sendSpeakerObservation(detector, {
      type: "PARTICIPANTS",
      observedAt: 10,
      names: ["Omid", "Sara"],
      selfName: null,
    });
    socket.emitted = [];

    socket.connected = true;
    socket.serverEmit("connect");

    expect(
      socket.emitted.filter((entry) => entry.event === "speaker:observations")
    ).toEqual([
      {
        event: "speaker:observations",
        payload: {
          meetingId: "meeting-1",
          detector,
          events: [
            { type: "PARTICIPANTS", observedAt: 10, names: ["Omid", "Sara"], selfName: null },
            { type: "ACTIVE_SPEAKERS", observedAt: 20, names: ["Sara"], confidence: 0.9 },
          ],
        },
      },
    ]);
    client.destroy();
  });

  it("sends a second's observations as one batch", async () => {
    const { client, socket } = await connectedClient();
    for (let i = 0; i < 3; i += 1) {
      client.sendSpeakerObservation(detector, {
        type: "ACTIVE_SPEAKERS",
        observedAt: i,
        names: [],
        confidence: 1,
      });
    }
    expect(socket.emitted.some((entry) => entry.event === "speaker:observations")).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const sent = socket.emitted.filter((entry) => entry.event === "speaker:observations");
    expect(sent).toHaveLength(1);
    expect((sent[0].payload as { events: unknown[] }).events).toHaveLength(3);
    client.destroy();
  });

  it("sends what is queued before ending the stream", async () => {
    const { client, socket } = await connectedClient();
    client.sendSpeakerObservation(detector, {
      type: "ACTIVE_SPEAKERS",
      observedAt: 5,
      names: ["Lena"],
      confidence: 0.8,
    });
    socket.emitted = [];
    socket.disconnect = function (this: FakeSocket) {
      this.connected = false;
      this.serverEmit("disconnect", "io client disconnect");
      return this;
    };
    await client.disconnect();

    const events = socket.emitted.map((entry) => entry.event);
    expect(events.indexOf("speaker:observations")).toBeGreaterThan(-1);
    expect(events.indexOf("speaker:observations")).toBeLessThan(events.indexOf("audio:end"));
  });

  it("packs batches by detector, sorted, at most 200 events each", () => {
    const meet = { app: "meet", method: "vision", version: "1.0.0" } as const;
    const queued = Array.from({ length: 450 }, (_, i) => ({
      detector: i % 9 === 0 ? meet : detector,
      event: {
        type: "ACTIVE_SPEAKERS" as const,
        observedAt: 1000 - i,
        names: [],
        confidence: 1,
      },
    }));
    const batches = buildSpeakerObservationBatches("m1", queued);
    expect(batches.map((batch) => [batch.detector.app, batch.events.length])).toEqual([
      ["meet", 50],
      ["zoom", 200],
      ["zoom", 200],
    ]);
    for (const batch of batches) {
      const times = batch.events.map((event) => event.observedAt);
      expect(times).toEqual([...times].sort((a, b) => a - b));
    }
  });
});

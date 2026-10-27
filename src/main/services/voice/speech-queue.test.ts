import { describe, expect, it } from "bun:test";
import { SpeechQueue, type SpeechSink } from "./speech-queue";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function setup(canPlay = true) {
  const log: string[] = [];
  const sink: SpeechSink = {
    start: () => {
      log.push("start");
      return canPlay;
    },
    chunk: (data) => log.push(`chunk:${data[0]}`),
    end: () => log.push("end"),
    stop: () => log.push("stop"),
  };
  const pending = new Map<
    string,
    { push: (n: number) => void; done: () => void }
  >();
  const queue = new SpeechQueue({
    sink,
    synthesize: (text, onChunk) => {
      const gate = deferred();
      pending.set(text, {
        push: (n) => onChunk(new Uint8Array([n])),
        done: gate.resolve,
      });
      return gate.promise;
    },
  });
  return { queue, log, pending };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("speech queue", () => {
  it("plays cached audio straight away", () => {
    const { queue, log } = setup();
    queue.say("ack", { pcm: new Uint8Array([7]) });
    expect(log).toEqual(["start", "chunk:7", "end"]);
  });

  it("buffers the next line while one plays, then plays it without a refetch", async () => {
    const { queue, log, pending } = setup();
    const heard: string[] = [];
    queue.say("ack", { pcm: new Uint8Array([1]) }, () => heard.push("ack"));
    queue.say("reply", { text: "answer" }, () => heard.push("reply"));
    pending.get("answer")!.push(2);
    pending.get("answer")!.done();
    await tick();
    expect(log).toEqual(["start", "chunk:1", "end"]);

    queue.played();
    expect(heard).toEqual(["ack"]);
    expect(log.slice(3)).toEqual(["start", "chunk:2", "end"]);
    queue.played();
    expect(heard).toEqual(["ack", "reply"]);
    expect(queue.busy).toBe(false);
  });

  it("streams a playing line as it arrives", async () => {
    const { queue, log, pending } = setup();
    queue.say("reply", { text: "answer" });
    pending.get("answer")!.push(3);
    expect(log).toEqual(["start", "chunk:3"]);
    pending.get("answer")!.done();
    await tick();
    expect(log).toEqual(["start", "chunk:3", "end"]);
  });

  it("drops progress that hasn't started once the answer is in", () => {
    const { queue, log } = setup();
    queue.say("ack", { pcm: new Uint8Array([1]) });
    queue.say("progress", { text: "Checking your calendar." });
    expect(queue.has("progress")).toBe(true);
    queue.dropPending(["ack", "progress"]);
    expect(queue.has("progress")).toBe(false);
    // The ack already playing keeps going.
    expect(queue.has("ack")).toBe(true);
    queue.played();
    expect(log).toEqual(["start", "chunk:1", "end"]);
  });

  it("stops everything without running onDone", () => {
    const { queue, log } = setup();
    let done = false;
    queue.say("reply", { pcm: new Uint8Array([1]) }, () => {
      done = true;
    });
    queue.stop();
    queue.played();
    expect(done).toBe(false);
    expect(log.at(-1)).toBe("stop");
    expect(queue.busy).toBe(false);
  });

  it("skips lines when nothing can play, and moves on", () => {
    const { queue } = setup(false);
    let done = false;
    queue.say("reply", { pcm: new Uint8Array([1]) }, () => {
      done = true;
    });
    expect(queue.busy).toBe(false);
    expect(done).toBe(true);
  });

  it("tells when a line starts playing", () => {
    const { queue } = setup();
    const events: string[] = [];
    queue.say("ack", { pcm: new Uint8Array([1]) }, undefined, () =>
      events.push("ack")
    );
    queue.say("reply", { pcm: new Uint8Array([2]) }, undefined, () =>
      events.push("reply")
    );
    expect(events).toEqual(["ack"]);
    queue.played();
    expect(events).toEqual(["ack", "reply"]);
  });
});

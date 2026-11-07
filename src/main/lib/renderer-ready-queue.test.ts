import { describe, expect, it } from "bun:test";
import { createRendererReadyQueue } from "./renderer-ready-queue";

describe("createRendererReadyQueue", () => {
  it("holds messages until the page is ready, then delivers them in order", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];

    queue.send(() => sent.push("tray navigation"));
    queue.send(() => sent.push("connector callback"));
    expect(sent).toEqual([]);
    expect(queue.isReady()).toBe(false);

    queue.markReady();
    expect(sent).toEqual(["tray navigation", "connector callback"]);
    expect(queue.isReady()).toBe(true);
  });

  it("delivers right away once the page is ready", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    queue.markReady();

    queue.send(() => sent.push("now"));
    expect(sent).toEqual(["now"]);
  });

  it("holds messages again after a reset until the next ready signal", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    queue.markReady();
    queue.send(() => sent.push("before reload"));

    queue.reset();
    queue.send(() => sent.push("during reload"));
    expect(sent).toEqual(["before reload"]);

    queue.markReady();
    expect(sent).toEqual(["before reload", "during reload"]);
  });

  it("delivers each message once, even if the page signals ready twice", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    queue.send(() => sent.push("once"));

    queue.markReady();
    queue.markReady();
    expect(sent).toEqual(["once"]);
  });

  it("keeps delivering after one delivery throws", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    const originalError = console.error;
    console.error = () => undefined;
    try {
      queue.send(() => {
        throw new Error("window gone");
      });
      queue.send(() => sent.push("next"));
      queue.markReady();
    } finally {
      console.error = originalError;
    }
    expect(sent).toEqual(["next"]);
  });

  it("stops delivering if a delivery resets the queue, keeping the rest", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    queue.send(() => {
      sent.push("reloads the page");
      queue.reset();
    });
    queue.send(() => sent.push("after reload"));

    queue.markReady();
    expect(sent).toEqual(["reloads the page"]);

    queue.markReady();
    expect(sent).toEqual(["reloads the page", "after reload"]);
  });

  it("drops waiting messages when cleared", () => {
    const queue = createRendererReadyQueue();
    const sent: string[] = [];
    queue.send(() => sent.push("for a closed window"));

    queue.clear();
    queue.markReady();
    expect(sent).toEqual([]);
  });
});

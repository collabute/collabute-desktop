import { EventEmitter } from "node:events";
import { describe, expect, it } from "bun:test";
import {
  attachRendererReadyQueue,
  createRendererReadyQueue,
  isReadySignalFromMainFrame,
  type RendererReadyQueue,
} from "./renderer-ready-queue";

const silenceWarnings = (run: () => void) => {
  const originalWarn = console.warn;
  console.warn = () => undefined;
  try {
    run();
  } finally {
    console.warn = originalWarn;
  }
};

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

describe("createRendererReadyQueue limit", () => {
  it("drops the oldest waiting message past the limit", () => {
    const queue = createRendererReadyQueue(2);
    const sent: string[] = [];
    silenceWarnings(() => {
      queue.send(() => sent.push("first"));
      queue.send(() => sent.push("second"));
      queue.send(() => sent.push("third"));
    });

    queue.markReady();
    expect(sent).toEqual(["second", "third"]);
  });

  it("doesn't limit messages delivered right away", () => {
    const queue = createRendererReadyQueue(1);
    const sent: number[] = [];
    queue.markReady();
    for (let i = 0; i < 5; i++) queue.send(() => sent.push(i));
    expect(sent).toEqual([0, 1, 2, 3, 4]);
  });
});

/**
 * A stand-in for Electron's WebContents. It emits the events Electron does,
 * in the order observed in the app.
 */
class FakeWebContents extends EventEmitter {
  mainFrame: object = { id: "main-frame-1" };

  /** The app's will-navigate handler cancels it: nothing commits. */
  startCancelledNavigation() {
    this.emit("did-start-navigation", {
      isMainFrame: true,
      isSameDocument: false,
    });
    this.emit("will-navigate", { preventDefault: () => undefined });
  }

  /** Reload or navigation that commits a new document. */
  commitNavigation() {
    this.emit("did-start-navigation", {
      isMainFrame: true,
      isSameDocument: false,
    });
    this.emit("did-navigate", {}, "app://index.html", 200, "OK");
    // A new document gets a new main frame (cross-site), or keeps it.
    this.mainFrame = { id: "main-frame-2" };
  }

  /** The page's preload sends WINDOW_RENDERER_READY. */
  readyFrom(queue: RendererReadyQueue, senderFrame: unknown = this.mainFrame) {
    if (isReadySignalFromMainFrame({ sender: this, senderFrame }, this)) {
      queue.markReady();
    }
  }
}

const setup = () => {
  const queue = createRendererReadyQueue();
  const webContents = new FakeWebContents();
  attachRendererReadyQueue(queue, webContents);
  const sent: string[] = [];
  return { queue, webContents, sent };
};

describe("attachRendererReadyQueue", () => {
  it("holds messages until the first page is ready", () => {
    const { queue, webContents, sent } = setup();
    queue.send(() => sent.push("tray navigation"));
    expect(sent).toEqual([]);

    webContents.readyFrom(queue);
    expect(sent).toEqual(["tray navigation"]);
  });

  it("keeps delivering right away after a cancelled navigation", () => {
    const { queue, webContents, sent } = setup();
    webContents.readyFrom(queue);

    webContents.startCancelledNavigation();
    queue.send(() => sent.push("tray navigation"));
    queue.send(() => sent.push("connector callback"));

    expect(queue.isReady()).toBe(true);
    expect(sent).toEqual(["tray navigation", "connector callback"]);
  });

  it("holds messages after a reload until the new page is ready", () => {
    const { queue, webContents, sent } = setup();
    webContents.readyFrom(queue);

    webContents.commitNavigation();
    queue.send(() => sent.push("after reload"));
    expect(sent).toEqual([]);

    webContents.readyFrom(queue);
    expect(sent).toEqual(["after reload"]);
  });

  it("ignores a late ready from the old document after a reload", () => {
    const { queue, webContents, sent } = setup();
    const oldFrame = webContents.mainFrame;
    webContents.readyFrom(queue);

    webContents.commitNavigation();
    queue.send(() => sent.push("after reload"));
    webContents.readyFrom(queue, oldFrame);
    expect(sent).toEqual([]);

    webContents.readyFrom(queue);
    expect(sent).toEqual(["after reload"]);
  });

  it("drops waiting messages when the renderer dies, then holds new ones", () => {
    const { queue, webContents, sent } = setup();
    queue.send(() => sent.push("for the dead page"));

    webContents.emit("render-process-gone", {}, { reason: "crashed" });
    queue.send(() => sent.push("after crash"));
    expect(sent).toEqual([]);

    webContents.commitNavigation();
    webContents.readyFrom(queue);
    expect(sent).toEqual(["after crash"]);
  });
});

describe("isReadySignalFromMainFrame", () => {
  const webContents = new FakeWebContents();

  it("accepts the main frame of the same webContents", () => {
    expect(
      isReadySignalFromMainFrame(
        { sender: webContents, senderFrame: webContents.mainFrame },
        webContents,
      ),
    ).toBe(true);
  });

  it("rejects a subframe, a missing frame, or another webContents", () => {
    expect(
      isReadySignalFromMainFrame(
        { sender: webContents, senderFrame: { id: "iframe" } },
        webContents,
      ),
    ).toBe(false);
    expect(
      isReadySignalFromMainFrame(
        { sender: webContents, senderFrame: null },
        webContents,
      ),
    ).toBe(false);
    expect(
      isReadySignalFromMainFrame(
        { sender: new FakeWebContents(), senderFrame: webContents.mainFrame },
        webContents,
      ),
    ).toBe(false);
  });
});

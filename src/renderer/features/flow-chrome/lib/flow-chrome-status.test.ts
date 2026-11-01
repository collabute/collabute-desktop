import { describe, expect, it } from "bun:test";
import type { FlowChromeStatus } from "@shared/flow-chrome";
import {
  FLOW_CHROME_NOT_CONNECTED,
  flowChromeConnectionState,
  watchFlowChromeStatus,
  type FlowChromeStatusSource,
} from "./flow-chrome-status";

const ONLINE: FlowChromeStatus = {
  connected: true,
  online: true,
  installUrl: "https://chromewebstore.google.com/detail/x",
};
const CLOSED: FlowChromeStatus = { ...ONLINE, online: false };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A fake preload API: one pending read, and a way to push live updates. */
function fakeSource() {
  const read = deferred<FlowChromeStatus>();
  const listeners = new Set<(status: FlowChromeStatus) => void>();
  const source: FlowChromeStatusSource = {
    getStatus: () => read.promise,
    onStatus: (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
  };
  return {
    source,
    read,
    push: (status: FlowChromeStatus) => listeners.forEach((l) => l(status)),
    listenerCount: () => listeners.size,
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("watchFlowChromeStatus", () => {
  it("reports the first read", async () => {
    const fake = fakeSource();
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(fake.source, (status) => seen.push(status));
    fake.read.resolve(ONLINE);
    await flush();
    expect(seen).toEqual([ONLINE]);
  });

  it("treats a failed read as not connected instead of staying silent", async () => {
    const fake = fakeSource();
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(fake.source, (status) => seen.push(status));
    fake.read.reject(new Error("401"));
    await flush();
    expect(seen).toEqual([FLOW_CHROME_NOT_CONNECTED]);
  });

  it("treats a read that throws synchronously as not connected", () => {
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(
      {
        getStatus: () => {
          throw new Error("no IPC");
        },
        onStatus: () => () => {},
      },
      (status) => seen.push(status)
    );
    expect(seen).toEqual([FLOW_CHROME_NOT_CONNECTED]);
  });

  it("treats a missing preload API as not connected", () => {
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(undefined, (status) => seen.push(status));
    expect(seen).toEqual([FLOW_CHROME_NOT_CONNECTED]);
  });

  it("follows live updates after the first read", async () => {
    const fake = fakeSource();
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(fake.source, (status) => seen.push(status));
    fake.read.reject(new Error("offline"));
    await flush();
    fake.push(CLOSED);
    fake.push(ONLINE);
    expect(seen).toEqual([FLOW_CHROME_NOT_CONNECTED, CLOSED, ONLINE]);
  });

  it("keeps a live update over an older first read that lands after it", async () => {
    const fake = fakeSource();
    const seen: FlowChromeStatus[] = [];
    watchFlowChromeStatus(fake.source, (status) => seen.push(status));
    fake.push(ONLINE);
    fake.read.resolve(FLOW_CHROME_NOT_CONNECTED);
    await flush();
    expect(seen).toEqual([ONLINE]);
  });

  it("stops reporting once unsubscribed", async () => {
    const fake = fakeSource();
    const seen: FlowChromeStatus[] = [];
    const stop = watchFlowChromeStatus(fake.source, (status) =>
      seen.push(status)
    );
    stop();
    expect(fake.listenerCount()).toBe(0);
    fake.read.resolve(ONLINE);
    await flush();
    fake.push(ONLINE);
    expect(seen).toEqual([]);
  });
});

describe("flowChromeConnectionState", () => {
  it("is connected only when paired and Chrome is up", () => {
    expect(flowChromeConnectionState(ONLINE)).toBe("connected");
  });

  it("is chrome-closed when paired but Chrome isn't running", () => {
    expect(flowChromeConnectionState(CLOSED)).toBe("chrome-closed");
  });

  it("is not-connected when never paired", () => {
    expect(flowChromeConnectionState(FLOW_CHROME_NOT_CONNECTED)).toBe(
      "not-connected"
    );
  });
});

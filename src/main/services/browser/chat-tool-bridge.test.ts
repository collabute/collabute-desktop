import { describe, expect, it } from "bun:test";
import type { ChatRequest, ChatStreamEvent } from "../../../shared/types";
import type { ClientToolCall, ClientToolResult } from "../../../shared/types/browser";
import { macControlAvailable, setMacControlProbe } from "../mac-control/availability";
import { ChatToolBridge, capResultSize, MAX_RESULT_BYTES } from "./chat-tool-bridge";

const call: ClientToolCall = { callId: "c1", toolCallId: "t1", name: "browserFill", arguments: {}, timeoutMs: 600_000 };
const event: ChatStreamEvent = { type: "client_tool_call", clientToolCall: call };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function setup(execute: (signal?: AbortSignal) => Promise<ClientToolResult>, statuses: number[] = [200]) {
  const posts: ClientToolResult[] = [];
  const bridge = new ChatToolBridge({
    executor: { execute: (_call, ctx) => execute(ctx.signal) },
    service: { hasWindow: () => true, getState: () => ({ tabs: [], activeTabId: null, agent: { active: false, tabId: null, action: null } }), isPaneVisible: () => false },
    isEnabled: () => true,
    fetchWithAuth: async (_url, init) => {
      posts.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: statuses.shift() ?? 200 });
    },
    baseUrl: () => "https://api.test",
    keepaliveMs: 10,
  });
  return { bridge, posts };
}

// Resolves when the stream's signal aborts, like a review waiting on the user.
const untilAborted = (signal?: AbortSignal) =>
  new Promise<ClientToolResult>((resolve) =>
    signal?.addEventListener("abort", () =>
      resolve({ callId: "c1", ok: false, error: { code: "STOPPED_BY_USER", message: "stopped" } })
    )
  );

describe("ChatToolBridge", () => {
  it("sends keepalives while a call is in flight and stops after", async () => {
    let finish: (r: ClientToolResult) => void = () => undefined;
    const { bridge, posts } = setup(() => new Promise((resolve) => (finish = resolve)));
    let keepalives = 0;
    const stream = bridge.observe("conv", new AbortController().signal, () => (keepalives += 1));
    stream.onEvent(event);
    await sleep(45);
    expect(keepalives).toBeGreaterThanOrEqual(2);
    finish({ callId: "c1", ok: true, result: {} });
    await sleep(5);
    const after = keepalives;
    await sleep(30);
    expect(keepalives).toBe(after);
    expect(posts).toEqual([{ callId: "c1", ok: true, result: {} }]);
  });

  it("stops in-flight calls when the stream ends and posts nothing", async () => {
    const { bridge, posts } = setup(untilAborted);
    const stream = bridge.observe("conv", new AbortController().signal, () => undefined);
    stream.onEvent(event);
    await sleep(5);
    stream.end();
    await sleep(5);
    expect(posts).toEqual([]);
  });

  it("stops in-flight calls when the chat request aborts", async () => {
    const { bridge, posts } = setup(untilAborted);
    const controller = new AbortController();
    const stream = bridge.observe("conv", controller.signal, () => undefined);
    stream.onEvent(event);
    controller.abort();
    await sleep(5);
    expect(posts).toEqual([]);
  });

  it("falls back to a small INTERNAL error when the server rejects the result", async () => {
    const { bridge, posts } = setup(async () => ({ callId: "c1", ok: true, result: { x: 1 } }), [413, 200]);
    bridge.observe("conv", new AbortController().signal, () => undefined).onEvent(event);
    await sleep(10);
    expect(posts).toHaveLength(2);
    expect(posts[1]).toMatchObject({ callId: "c1", ok: false, error: { code: "INTERNAL" } });
  });

  it("caps oversized results by truncating snapshot text", () => {
    const big: ClientToolResult = { callId: "c1", ok: true, result: { snapshot: "x\"é".repeat(60_000), truncated: false } };
    const capped = capResultSize(big);
    expect(Buffer.byteLength(JSON.stringify(capped))).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(capped).toMatchObject({ ok: true, result: { truncated: true } });
    const opaque: ClientToolResult = { callId: "c1", ok: true, result: { tabs: "y".repeat(200_000).split("") } };
    expect(capResultSize(opaque)).toMatchObject({ ok: false, error: { code: "INTERNAL" } });
  });
});

describe("ChatToolBridge request capabilities", () => {
  const tab = { tabId: "t1", url: "https://a.test", title: "A", loading: false, canGoBack: false, canGoForward: false };
  function bridge(browser: boolean, mac: boolean) {
    return new ChatToolBridge({
      executor: { execute: async () => ({ callId: "c", ok: true, result: {} }) },
      service: {
        hasWindow: () => true,
        getState: () => ({ tabs: [tab], activeTabId: "t1", agent: { active: false, tabId: null, action: null } }),
        isPaneVisible: () => true,
      },
      isEnabled: () => browser,
      fetchWithAuth: async () => new Response(null),
      baseUrl: () => "https://api.test",
      macControl: () => mac,
    });
  }
  const request = { message: "hi" } as ChatRequest;

  it("adds mac next to browser, keeping both", () => {
    expect(bridge(true, true).decorateRequest(request).clientCapabilities).toEqual({
      browser: { version: 1, activeTab: { tabId: "t1", url: "https://a.test", title: "A" }, paneOpen: true },
      mac: { version: 1 },
    });
    expect(bridge(false, true).decorateRequest(request).clientCapabilities).toEqual({ mac: { version: 1 } });
    expect(bridge(true, false).decorateRequest(request).clientCapabilities).toEqual({
      browser: { version: 1, activeTab: { tabId: "t1", url: "https://a.test", title: "A" }, paneOpen: true },
    });
    expect("clientCapabilities" in bridge(false, false).decorateRequest(request)).toBe(false);
  });

  it("never passes the renderer's capabilities through: main decides browser and mac", () => {
    const given = {
      ...request,
      clientCapabilities: {
        browser: { version: 1, activeTab: null, paneOpen: false, extra: "x" },
        mac: { version: 1 },
        other: { x: 1 },
      },
    } as unknown as ChatRequest;
    expect("clientCapabilities" in bridge(false, false).decorateRequest(given)).toBe(false);
    expect(bridge(false, true).decorateRequest(given).clientCapabilities).toEqual({ mac: { version: 1 } });
    expect(bridge(true, false).decorateRequest(given).clientCapabilities).toEqual({
      browser: { version: 1, activeTab: { tabId: "t1", url: "https://a.test", title: "A" }, paneOpen: true },
    });
  });

  it("never says mac on Windows", () => {
    try {
      setMacControlProbe(() => true);
      expect(macControlAvailable("win32")).toBe(false);
      expect(macControlAvailable("darwin")).toBe(true);
    } finally {
      setMacControlProbe(() => false);
    }
  });
});

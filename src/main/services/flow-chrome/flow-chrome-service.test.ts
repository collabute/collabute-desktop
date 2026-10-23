import { describe, expect, it } from "bun:test";
import { FlowChromeService, type FlowChromeHooks } from "./flow-chrome-service";

type Companion = { connected: boolean; installUrl?: string | null };

function setup(options: { companion: Companion[]; online: boolean[]; pairing?: Record<string, unknown> }) {
  const opened: (string | undefined)[] = [];
  const calls: string[] = [];
  let companionIndex = 0;
  let onlineIndex = 0;
  const hooks: FlowChromeHooks = {
    request: async (method, path) => {
      calls.push(`${method} ${path}`);
      if (path === "/api/browser-companion") {
        const value = options.companion[Math.min(companionIndex, options.companion.length - 1)];
        companionIndex += 1;
        return value;
      }
      if (path === "/api/chat/browser-status") {
        const online = options.online[Math.min(onlineIndex, options.online.length - 1)];
        onlineIndex += 1;
        return { chrome: { online } };
      }
      return options.pairing ?? { code: "CODE", installUrl: "https://chromewebstore.google.com/detail/flow/x", extensionId: null };
    },
    openInChrome: async (url) => {
      opened.push(url);
    },
    sleep: async () => undefined,
  };
  return { service: new FlowChromeService(hooks), opened, calls };
}

describe("FlowChromeService.connect", () => {
  it("is done at once when Chrome is paired and online", async () => {
    const { service, opened, calls } = setup({ companion: [{ connected: true }], online: [true] });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(opened).toEqual([]);
    expect(calls).not.toContain("POST /api/browser-companion/agent/pairings");
  });

  it("just opens Chrome when it's paired but closed", async () => {
    const { service, opened, calls } = setup({ companion: [{ connected: true }], online: [false, true] });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(opened).toEqual([undefined]);
    expect(calls).not.toContain("POST /api/browser-companion/agent/pairings");
  });

  it("sends a new user to the Store, then pairs the extension once it's installed", async () => {
    const { service, opened } = setup({
      companion: [{ connected: false }, { connected: false }, { connected: true }],
      online: [false],
    });
    const result = service.connect();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(opened[0]).toBe("https://chromewebstore.google.com/detail/flow/x");

    await service.installedFrom("abcdefghijklmnopabcdefghijklmnop");
    expect(opened[1]).toBe("chrome-extension://abcdefghijklmnopabcdefghijklmnop/pair.html?code=CODE");
    expect(await result).toEqual({ status: "connected" });
  });

  it("says so when there's no Store listing to send them to", async () => {
    const { service } = setup({
      companion: [{ connected: false }],
      online: [false],
      pairing: { code: "CODE", installUrl: null, extensionId: null },
    });
    const result = await service.connect();
    expect(result.status).toBe("failed");
  });
});

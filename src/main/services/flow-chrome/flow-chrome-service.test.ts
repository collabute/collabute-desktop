import { describe, expect, it } from "bun:test";
import {
  FlowChromeService,
  PAIR_PAGE_TIMEOUT_ERROR,
  PAIRED_BUT_GONE_ERROR,
  PAIRED_BUT_OFFLINE_ERROR,
  type FlowChromeHooks,
} from "./flow-chrome-service";

type Companion = { connected: boolean; installUrl?: string | null };

const STORE = "https://chromewebstore.google.com/detail/flow/x";
const KNOWN = "emiepmnpobfnmgcggnnfhbneioibabln";
const STORE_ID = "mlhflfahkfehdbnlmpdfpimfcomiamfk";

function setup(options: {
  companion: Companion[];
  online: boolean[];
  pairing?: Record<string, unknown>;
  knownId?: string | null;
  confirm?: boolean;
  /** Each poll waits a macrotask, so a test can act mid-connect. */
  yieldingSleep?: boolean;
}) {
  const opened: (string | undefined)[] = [];
  const remembered = { id: options.knownId ?? null };
  const asked = { count: 0 };
  const calls: string[] = [];
  const published: { connected: boolean; online: boolean }[] = [];
  let companionIndex = 0;
  let onlineIndex = 0;
  const hooks: FlowChromeHooks = {
    request: async (method, path, body) => {
      calls.push(`${method} ${path}${body ? ` ${JSON.stringify(body)}` : ""}`);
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
      return options.pairing ?? { code: "CODE", installUrl: STORE, extensionId: STORE_ID };
    },
    openInBrowser: async (url) => {
      opened.push(url);
    },
    onStatus: (status) => {
      published.push({ connected: status.connected, online: status.online });
    },
    extensionId: {
      get: () => remembered.id,
      set: (id) => {
        remembered.id = id;
      },
    },
    confirmPairing: async () => {
      asked.count += 1;
      return options.confirm ?? true;
    },
    sleep: options.yieldingSleep
      ? () => new Promise<void>((resolve) => setTimeout(resolve, 0))
      : async () => undefined,
  };
  return { service: new FlowChromeService(hooks), opened, calls, remembered, asked, published };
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
    expect(opened[0]).toBe(STORE);

    await service.installedFrom("abcdefghijklmnopabcdefghijklmnop", null);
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

  it("pairs any Chromium browser by nonce, without opening a page", async () => {
    const { service, opened, calls } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false],
    });
    await service.installedFrom("abcdefghijklmnopabcdefghijklmnop", "N".repeat(43));
    expect(opened).toEqual([]);
    expect(calls).toContain(`POST /api/browser-companion/agent/pairings {"nonce":"${"N".repeat(43)}"}`);
  });
});

/** Runs `run` with a clock that jumps 10s per read, so waits time out at once. */
async function withFastClock<T>(run: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => (now += 10_000);
  try {
    return await run();
  } finally {
    Date.now = realNow;
  }
}

describe("FlowChromeService reconnect and pair pages", () => {
  const PAIRINGS = "POST /api/browser-companion/agent/pairings";

  it("never pairs again when a paired browser doesn't come back", async () => {
    const { service, opened, calls } = setup({ companion: [{ connected: true }], online: [false] });
    expect(await withFastClock(() => service.connect())).toEqual({
      status: "failed",
      error: PAIRED_BUT_OFFLINE_ERROR,
    });
    // Only the bare browser bring-up: no pair page, no new pairing code.
    expect(opened).toEqual([undefined]);
    expect(calls).not.toContain(PAIRINGS);
  });

  it("opens the pair page of the extension the user actually has, never the Store ID", async () => {
    const { service, opened } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false],
      knownId: KNOWN,
    });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(opened).toEqual([`chrome-extension://${KNOWN}/pair.html?code=CODE`]);
    expect(opened.join(" ")).not.toContain(STORE_ID);
  });

  it("sends a browser it has never heard from to the Store, not to a guessed pair page", async () => {
    const { service, opened } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false],
    });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(opened).toEqual([STORE]);
  });

  it("remembers the ID the extension reports when it asks to be paired", async () => {
    const { service, remembered } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false],
    });
    await service.installedFrom(KNOWN, "N".repeat(43));
    expect(remembered.id).toBe(KNOWN);
  });

  it("forgets a remembered ID whose pair page never connects, so next time is the Store", async () => {
    const { service, opened, remembered } = setup({
      companion: [{ connected: false }],
      online: [false],
      knownId: KNOWN,
    });
    expect(await withFastClock(() => service.connect())).toEqual({
      status: "failed",
      error: PAIR_PAGE_TIMEOUT_ERROR,
    });
    expect(opened).toEqual([`chrome-extension://${KNOWN}/pair.html?code=CODE`]);
    expect(remembered.id).toBeNull();
  });
});

describe("FlowChromeService after pairing", () => {
  it("waits for the browser to show as online, so the app doesn't offer Reconnect", async () => {
    // Paired on the 2nd read; presence catches up two reads later.
    const { service, published } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false, false, false, true],
      knownId: KNOWN,
    });
    expect(await service.connect()).toEqual({ status: "connected" });
    expect(published.at(-1)).toEqual({ connected: true, online: true });
    expect(published.filter((s) => s.connected && s.online)).toHaveLength(1);
  });

  it("does the same when the extension asked to be paired from the Store install", async () => {
    const { service, published } = setup({
      companion: [{ connected: false }, { connected: false }, { connected: true }],
      online: [false, false, false, true],
    });
    const result = service.connect();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await service.installedFrom(KNOWN, "N".repeat(43));
    expect(await result).toEqual({ status: "connected" });
    expect(published.at(-1)).toEqual({ connected: true, online: true });
  });

  it("is still connected when the browser takes longer to show up", async () => {
    const { service, published } = setup({
      companion: [{ connected: false }, { connected: true }],
      online: [false],
      knownId: KNOWN,
    });
    expect(await service.connect()).toEqual({ status: "connected" });
    // Gave up after a bounded number of checks.
    expect(published.length).toBeLessThan(15);
  });
});

describe("FlowChromeService safety", () => {
  const PAIRINGS = "POST /api/browser-companion/agent/pairings";

  it("sends a paired browser that never comes back to the Store, still without pairing", async () => {
    const { service, opened, calls } = setup({
      companion: [{ connected: true, installUrl: STORE }],
      online: [false],
    });
    expect(await withFastClock(() => service.connect())).toEqual({
      status: "failed",
      error: PAIRED_BUT_GONE_ERROR,
    });
    expect(opened).toEqual([undefined, STORE]);
    expect(calls.some((call) => call.startsWith(PAIRINGS))).toBe(false);
  });

  it("ignores a pairing link the user didn't confirm (any web page can open one)", async () => {
    const { service, calls, remembered, asked } = setup({
      companion: [{ connected: false }],
      online: [false],
      confirm: false,
    });
    await service.installedFrom(KNOWN, "N".repeat(43));
    expect(asked.count).toBe(1);
    expect(calls.some((call) => call.startsWith(PAIRINGS))).toBe(false);
    expect(remembered.id).toBeNull();
  });

  it("doesn't ask while the user is connecting from the app", async () => {
    const { service, asked } = setup({
      companion: [{ connected: false }, { connected: false }, { connected: false }, { connected: true }],
      online: [false],
      confirm: false,
      yieldingSleep: true,
    });
    const result = service.connect();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await service.installedFrom(KNOWN, "N".repeat(43));
    expect(await result).toEqual({ status: "connected" });
    expect(asked.count).toBe(0);
  });
});

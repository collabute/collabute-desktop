import { describe, expect, it } from "bun:test";
import type { WebContents } from "electron";
import { CdpAgentPage, type PressLimits } from "./agent-page";
import { ClientToolError } from "./errors";

type Op = { op: string; arg: Record<string, unknown> | null };
type Handler = (arg: Record<string, unknown> | null) => unknown;

/**
 * A webContents whose debugger answers page-script ops from `handlers` and
 * records every op and mouse event in `log`, in order.
 */
function fakePage(handlers: Record<string, Handler>, onMouse: (type: string) => void = () => undefined) {
  const log: string[] = [];
  const ops: Op[] = [];
  let attached = false;
  const dbg = {
    on: () => undefined,
    removeListener: () => undefined,
    isAttached: () => attached,
    attach: () => {
      attached = true;
    },
    detach: () => {
      attached = false;
    },
    sendCommand: async (method: string, params?: Record<string, unknown>) => {
      if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "f1" } } };
      if (method === "Page.createIsolatedWorld") return { executionContextId: 1 };
      if (method === "Input.dispatchMouseEvent") {
        const type = String(params?.type);
        log.push(type);
        onMouse(type);
        return {};
      }
      if (method === "Runtime.evaluate") {
        const match = /\)\("(\w+)", (.*)\)$/s.exec(String(params?.expression));
        if (!match) throw new Error("unexpected expression");
        const op = match[1];
        const arg = JSON.parse(match[2]) as Record<string, unknown> | null;
        ops.push({ op, arg });
        log.push(op);
        const handler = handlers[op];
        return { result: { value: handler ? handler(arg) : null } };
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  const wc = {
    isDestroyed: () => false,
    getURL: () => "https://example.com/",
    getTitle: () => "Example",
    on: () => undefined,
    removeListener: () => undefined,
    insertCSS: async () => "css",
    debugger: dbg,
  } as unknown as WebContents;
  return { page: new CdpAgentPage(wc), log, ops };
}

/** Limits as the executor builds them: the signal first, then the deadline. */
function limitsFor(signal: AbortSignal, expired: () => boolean = () => false): PressLimits {
  return {
    canPress: () => {
      if (signal.aborted) throw signal.reason;
      if (expired()) throw new ClientToolError("TIMEOUT", "Out of time before the click; nothing was pressed.");
    },
  };
}

const pressed = (log: string[]) => log.filter((e) => e === "mousePressed" || e === "domClick");

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof ClientToolError ? error.code : String(error);
  }
}

describe("CdpAgentPage presses", () => {
  it("presses nothing once the call was stopped before the press", async () => {
    const controller = new AbortController();
    const { page, log } = fakePage({
      target: () => {
        // Stop lands while the page works out where to click.
        controller.abort(new ClientToolError("STOPPED_BY_USER", "Stopped by the user."));
        return { found: true, x: 10, y: 20 };
      },
      clickSeen: () => ({ seen: false }),
    });
    expect(await codeOf(page.click("e1", undefined, limitsFor(controller.signal)))).toBe("STOPPED_BY_USER");
    expect(pressed(log)).toEqual([]);
    expect(log).not.toContain("mouseMoved");
  });

  it("does not click through the DOM on a covered element once stopped", async () => {
    const controller = new AbortController();
    const { page, log } = fakePage({
      target: () => {
        controller.abort(new ClientToolError("USER_TOOK_OVER", "The user took over the tab."));
        return { found: true, x: 10, y: 20, obscured: true };
      },
      domClick: () => ({ ok: true }),
    });
    expect(await codeOf(page.click("e1", undefined, limitsFor(controller.signal)))).toBe("USER_TOOK_OVER");
    expect(pressed(log)).toEqual([]);
  });

  it("does not press when the deadline passes during the pointer move", async () => {
    let expired = false;
    const { page, log } = fakePage(
      { target: () => ({ found: true, x: 10, y: 20 }), clickSeen: () => ({ seen: false }), domClick: () => ({ ok: true }) },
      (type) => {
        if (type === "mouseMoved") expired = true;
      }
    );
    const limits = limitsFor(new AbortController().signal, () => expired);
    expect(await codeOf(page.click("e1", undefined, limits))).toBe("TIMEOUT");
    expect(log).toContain("mouseMoved");
    expect(pressed(log)).toEqual([]);
  });

  it("passes pressBy to the page's DOM click as its deadline", async () => {
    const { page, ops } = fakePage({
      target: () => ({ found: true, x: 10, y: 20, obscured: true }),
      domClick: () => ({ ok: true }),
    });
    await page.click("e1", undefined, { pressBy: Date.now() + 60_000 });
    expect(ops.find((o) => o.op === "domClick")?.arg).toMatchObject({ ref: "e1", deadline: expect.any(Number) });
  });

  it("refuses the check retry's DOM click once stopped after the pointer click", async () => {
    const controller = new AbortController();
    const { page, log } = fakePage(
      {
        // The widget swallows the pointer click: still unchecked.
        target: () => ({ found: true, x: 10, y: 20, checked: false }),
        clickSeen: () => ({ seen: true }),
        domClick: () => ({ ok: true }),
        readValue: () => ({ value: "false" }),
      },
      (type) => {
        if (type === "mouseReleased") controller.abort(new ClientToolError("STOPPED_BY_USER", "Stopped by the user."));
      }
    );
    expect(await codeOf(page.check("e1", true, limitsFor(controller.signal)))).toBe("STOPPED_BY_USER");
    expect(pressed(log)).toEqual(["mousePressed"]);
  });

  it("still retries a check through the DOM while presses are allowed", async () => {
    let clicked = false;
    const { page, log } = fakePage({
      target: () => ({ found: true, x: 10, y: 20, checked: clicked }),
      clickSeen: () => ({ seen: true }),
      domClick: () => {
        clicked = true;
        return { ok: true };
      },
      readValue: () => ({ value: String(clicked) }),
    });
    expect(await page.check("e1", true, limitsFor(new AbortController().signal))).toBe("true");
    expect(pressed(log)).toEqual(["mousePressed", "domClick"]);
  });

  it("refuses a radio's fallback DOM click once out of time", async () => {
    let expired = false;
    const { page, log } = fakePage(
      {
        target: () => ({ found: true, optionFound: true, x: 10, y: 20, checked: false }),
        // The pointer click never arrived: the fallback would click through the DOM.
        clickSeen: () => ({ seen: false }),
        domClick: () => ({ ok: true }),
      },
      (type) => {
        if (type === "mouseReleased") expired = true;
      }
    );
    const limits = limitsFor(new AbortController().signal, () => expired);
    expect(await codeOf(page.chooseRadio("e1", "M", limits))).toBe("TIMEOUT");
    expect(pressed(log)).toEqual(["mousePressed"]);
  });

  it("refuses the radio retry's DOM click once the user took over", async () => {
    const controller = new AbortController();
    const { page, log } = fakePage(
      {
        target: () => ({ found: true, optionFound: true, x: 10, y: 20, checked: false }),
        clickSeen: () => {
          controller.abort(new ClientToolError("USER_TOOK_OVER", "The user took over the tab."));
          return { seen: true };
        },
        domClick: () => ({ ok: true }),
      }
    );
    expect(await codeOf(page.chooseRadio("e1", "M", limitsFor(controller.signal)))).toBe("USER_TOOK_OVER");
    expect(pressed(log)).toEqual(["mousePressed"]);
  });
});

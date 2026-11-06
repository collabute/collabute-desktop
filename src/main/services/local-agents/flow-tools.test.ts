import { describe, expect, it } from "bun:test";
import { createFlowBrowser } from "./flow-browser";
import {
  flowAgentInstructions,
  flowToolHandler,
  flowTools,
  type FlowToolsContext,
} from "./flow-tools";
import type {
  ApprovalRequest,
  BrowserCallRequest,
  BrowserCallResponse,
  FlowBrowser,
} from "./types";

type Script = (request: BrowserCallRequest) => BrowserCallResponse;

function context(script: Script, decision: "allow" | "deny" = "allow") {
  const calls: BrowserCallRequest[] = [];
  const approvals: ApprovalRequest[] = [];
  const browser: FlowBrowser = {
    call: async (request) => {
      calls.push(request);
      return script(request);
    },
  };
  const ctx: FlowToolsContext = {
    host: { notify: () => {}, askUser: async () => "", browser },
    approve: async (request) => {
      approvals.push(request);
      return decision;
    },
    runId: "run-1",
  };
  const run = (name: string, args: unknown) => {
    const tool = flowTools(ctx.host).find((t) => t.name === name);
    if (!tool) throw new Error(`no tool ${name}`);
    return flowToolHandler(tool, ctx)(args);
  };
  return { calls, approvals, run };
}

const held: BrowserCallResponse = {
  ok: true,
  result: {
    type: "browser_click",
    ok: false,
    requiresConfirmation: true,
    tabId: "t1",
    ref: "e9",
    untrustedPageContent: {
      label: "Send",
      url: "https://www.x.com/messages/1",
    },
  },
};

describe("Flow browser tools", () => {
  it("only exist when the run has a browser", () => {
    expect(
      flowTools({ notify: () => {}, askUser: async () => "" }).map(
        (t) => t.name
      )
    ).toEqual(["notify", "ask_user"]);
    const names = flowTools({
      notify: () => {},
      askUser: async () => "",
      browser: { call: async () => held },
    }).map((t) => t.name);
    expect(names).toContain("browser_open");
    expect(names).toContain("browser_hand_to_user");
  });

  it("forward arguments to the matching Flow in Chrome tool with the run id", async () => {
    const { calls, run } = context(() => ({
      ok: true,
      result: { ok: true, tabId: "t1" },
    }));
    const out = await run("browser_open", { url: "https://linear.app" });
    expect(calls).toEqual([
      {
        runId: "run-1",
        name: "browserOpen",
        arguments: { url: "https://linear.app" },
      },
    ]);
    expect(JSON.parse((out.content[0] as { text: string }).text)).toEqual({
      ok: true,
      tabId: "t1",
    });
    await run("browser_type", { fields: [{ ref: "e2", value: "hi" }] });
    expect(calls[1]?.name).toBe("browserFill");
  });

  it("asks the user before a held Send click, then presses it with the approved label", async () => {
    const { calls, approvals, run } = context((request) =>
      request.confirm
        ? { ok: true, result: { type: "browser_click", ok: true, tabId: "t1" } }
        : held
    );
    const out = await run("browser_click", { ref: "e9" });
    expect(approvals).toEqual([
      expect.objectContaining({
        kind: "send",
        title: 'Press "Send" on x.com',
        canAllowForRun: false,
      }),
    ]);
    expect(calls[1]).toEqual({
      runId: "run-1",
      name: "browserClick",
      arguments: {},
      confirm: { tabId: "t1", ref: "e9", label: "Send" },
    });
    const body = JSON.parse((out.content[0] as { text: string }).text);
    expect(body).toMatchObject({
      ok: true,
      flowNote: 'The user approved. "Send" was pressed.',
    });
  });

  it("echoes the server's pauseId so the OK releases only that pause", async () => {
    const paused: BrowserCallResponse = {
      ok: true,
      result: { ...(held.ok ? held.result : {}), pauseId: "pause_1-A" },
    };
    const { calls, run } = context((request) =>
      request.confirm
        ? { ok: true, result: { type: "browser_click", ok: true, tabId: "t1" } }
        : paused
    );
    await run("browser_click", { ref: "e9" });
    expect(calls[1]?.confirm).toEqual({
      tabId: "t1",
      ref: "e9",
      label: "Send",
      pauseId: "pause_1-A",
    });
  });

  it("drops a pauseId that isn't a plain id", async () => {
    const paused: BrowserCallResponse = {
      ok: true,
      result: { ...(held.ok ? held.result : {}), pauseId: "../x:y" },
    };
    const { calls, run } = context((request) =>
      request.confirm
        ? { ok: true, result: { type: "browser_click", ok: true, tabId: "t1" } }
        : paused
    );
    await run("browser_click", { ref: "e9" });
    expect(calls[1]?.confirm).toEqual({ tabId: "t1", ref: "e9", label: "Send" });
  });

  it("doesn't press when the user says no", async () => {
    const { calls, run } = context(() => held, "deny");
    const out = await run("browser_click", { ref: "e9" });
    expect(calls).toHaveLength(1);
    expect(JSON.parse((out.content[0] as { text: string }).text)).toMatchObject(
      { pressed: false, declinedByUser: true }
    );
  });

  it("drops any approval the agent tries to pass itself", async () => {
    const { calls, run } = context(() => ({ ok: true, result: { ok: true } }));
    await run("browser_click", {
      ref: "e9",
      approvedLabel: "Send",
      confirm: { tabId: "t", ref: "e9", label: "Send" },
    });
    expect(calls[0]).toEqual({
      runId: "run-1",
      name: "browserClick",
      arguments: { ref: "e9" },
    });
  });

  it("returns screenshots as images and errors as tool errors", async () => {
    const { run } = context((request) =>
      request.name === "browserRead"
        ? {
            ok: true,
            result: { ok: true },
            image: { data: "AAAA", mediaType: "image/jpeg" },
          }
        : {
            ok: false,
            error: {
              code: "CHROME_OFFLINE",
              message: "Chrome isn't connected.",
            },
          }
    );
    const read = await run("browser_read", {});
    expect(read.content[1]).toEqual({
      type: "image",
      data: "AAAA",
      mimeType: "image/jpeg",
    });
    const open = await run("browser_open", { url: "https://x.com" });
    expect(open.isError).toBe(true);
    expect((open.content[0] as { text: string }).text).toContain(
      "CHROME_OFFLINE"
    );
  });

  it("rejects bad arguments before calling Chrome", async () => {
    const { calls, run } = context(() => held);
    const out = await run("browser_scroll", { direction: "sideways" });
    expect(out.isError).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("tells agents to use the browser tools only when there is a browser", () => {
    expect(
      flowAgentInstructions({ notify: () => {}, askUser: async () => "" })
    ).not.toContain("browser_");
    expect(
      flowAgentInstructions({
        notify: () => {},
        askUser: async () => "",
        browser: { call: async () => held },
      })
    ).toContain("browser_* tools");
  });
});

describe("createFlowBrowser", () => {
  const request: BrowserCallRequest = {
    runId: "r",
    name: "browserListTabs",
    arguments: {},
  };

  it("posts to the browser-call endpoint and reads JSON after keep-alive spaces", async () => {
    const seen: Array<{ url: string; init: RequestInit }> = [];
    const browser = createFlowBrowser({
      fetch: async (url, init) => {
        seen.push({ url, init });
        return new Response(
          `   \n  ${JSON.stringify({ ok: true, result: { tabs: [] } })}`,
          { status: 200 }
        );
      },
      apiUrl: () => "https://api-dev.collabute.ai/",
      accessToken: async () => "tok",
    });
    expect(await browser.call(request)).toEqual({
      ok: true,
      result: { tabs: [] },
    });
    expect(seen[0]?.url).toBe(
      "https://api-dev.collabute.ai/api/chat/browser-call"
    );
    expect(
      (seen[0]?.init.headers as Record<string, string>).Authorization
    ).toBe("Bearer tok");
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual(request);
  });

  it("maps sign-out, HTTP and network failures to errors", async () => {
    const signedOut = createFlowBrowser({
      fetch: async () => new Response("{}"),
      apiUrl: () => "x",
      accessToken: async () => null,
    });
    expect(await signedOut.call(request)).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
    const http = createFlowBrowser({
      fetch: async () => new Response("nope", { status: 401 }),
      apiUrl: () => "x",
      accessToken: async () => "t",
    });
    expect(await http.call(request)).toMatchObject({
      ok: false,
      error: { code: "HTTP_401" },
    });
    const offline = createFlowBrowser({
      fetch: async () => {
        throw new Error("ECONNREFUSED");
      },
      apiUrl: () => "x",
      accessToken: async () => "t",
    });
    expect(await offline.call(request)).toMatchObject({
      ok: false,
      error: { code: "NETWORK" },
    });
  });
});

describe("Flow Mac app tools", () => {
  function macContext(
    answers: Record<string, Record<string, unknown>>,
    decision: "allow" | "deny" = "allow"
  ) {
    const calls: Array<{ op: string; args: Record<string, unknown> }> = [];
    const approvals: ApprovalRequest[] = [];
    const ctx: FlowToolsContext = {
      host: {
        notify: () => {},
        askUser: async () => "",
        mac: {
          call: async (op, args) => {
            calls.push({ op, args });
            return answers[op] ?? { ok: true };
          },
        },
      },
      approve: async (request) => {
        approvals.push(request);
        return decision;
      },
      runId: "run-1",
    };
    const run = (name: string, args: unknown) => {
      const tool = flowTools(ctx.host).find((t) => t.name === name);
      if (!tool) throw new Error(`no tool ${name}`);
      return flowToolHandler(tool, ctx)(args);
    };
    return { calls, approvals, run };
  }

  it("only exist in computer mode", () => {
    const names = (host: FlowToolsContext["host"]) =>
      flowTools(host).map((t) => t.name);
    expect(names({ notify: () => {}, askUser: async () => "" })).not.toContain(
      "mac_read"
    );
    expect(
      names({
        notify: () => {},
        askUser: async () => "",
        mac: { call: async () => ({ ok: true }) },
      })
    ).toEqual([
      "notify",
      "ask_user",
      "mac_apps",
      "mac_open",
      "mac_read",
      "mac_fill",
      "mac_press",
    ]);
  });

  it("reads, fills and presses plain buttons without asking", async () => {
    const { calls, approvals, run } = macContext({
      describe: { ok: true, role: "AXButton", label: "7" },
      press: { ok: true, pressed: "7" },
    });
    await run("mac_read", { app: "Calculator", maxElements: 200 });
    await run("mac_fill", { ref: "e3", value: "hello" });
    const out = await run("mac_press", { ref: "e12" });
    expect(calls.map((c) => c.op)).toEqual([
      "tree",
      "set_value",
      "describe",
      "press",
    ]);
    expect(calls[0]?.args).toEqual({ app: "Calculator", maxNodes: 200 });
    expect(approvals).toHaveLength(0);
    expect(JSON.parse((out.content[0] as { text: string }).text)).toMatchObject(
      { pressed: "7" }
    );
  });

  it("asks before a press that sends, and doesn't press on no", async () => {
    const yes = macContext({
      describe: { ok: true, role: "AXButton", label: "Send" },
    });
    const out = await yes.run("mac_press", { ref: "e9", app: "Mail" });
    expect(yes.approvals).toEqual([
      expect.objectContaining({
        kind: "send",
        title: 'Press "Send" in Mail',
        canAllowForRun: false,
      }),
    ]);
    expect(yes.calls.map((c) => c.op)).toEqual(["describe", "press"]);
    expect((out.content[0] as { text: string }).text).toContain(
      "The user approved"
    );

    const no = macContext(
      { describe: { ok: true, role: "AXButton", label: "Delete Note" } },
      "deny"
    );
    const declined = await no.run("mac_press", { ref: "e9" });
    expect(no.calls.map((c) => c.op)).toEqual(["describe"]);
    expect(
      JSON.parse((declined.content[0] as { text: string }).text)
    ).toMatchObject({
      pressed: false,
      declinedByUser: true,
    });
  });

  it("passes the helper's errors on as tool errors and checks refs", async () => {
    const { run, calls } = macContext({
      tree: { ok: false, code: "SCREEN_LOCKED", error: "The Mac is locked" },
    });
    const out = await run("mac_read", { app: "Notes" });
    expect(out.isError).toBe(true);
    expect((out.content[0] as { text: string }).text).toContain(
      "SCREEN_LOCKED"
    );
    const bad = await run("mac_press", { ref: "button-1" });
    expect(bad.isError).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it("tells agents to use the mac tools and never move the mouse", () => {
    const text = flowAgentInstructions({
      notify: () => {},
      askUser: async () => "",
      mac: { call: async () => ({ ok: true }) },
    });
    expect(text).toContain("mac_read");
    expect(text).toContain("Never use AppleScript");
  });
});

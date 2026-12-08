import { describe, expect, it } from "bun:test";
import { MAC_TOOL_NAMES } from "../mac-control/catalogue";
import { MacControl, type MacControlResponse } from "../mac-control/executor";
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
      apiUrl: () => "https://api.collabute.ai/",
      accessToken: async () => "tok",
    });
    expect(await browser.call(request)).toEqual({
      ok: true,
      result: { tabs: [] },
    });
    expect(seen[0]?.url).toBe(
      "https://api.collabute.ai/api/chat/browser-call"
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
    answers: Record<string, MacControlResponse | MacControlResponse[]>,
    decision: "allow" | "deny" = "allow"
  ) {
    const calls: Array<{
      tool: string;
      args: Record<string, unknown>;
      approved: boolean;
      callId?: string;
      session?: string;
    }> = [];
    const approvals: ApprovalRequest[] = [];
    const ctx: FlowToolsContext = {
      host: {
        notify: () => {},
        askUser: async () => "",
        mac: {
          call: async (tool, args, options) => {
            calls.push({
              tool,
              args,
              approved: options?.approved === true,
              callId: options?.callId,
              session: options?.session,
            });
            const answer = answers[tool];
            const next = Array.isArray(answer) ? answer.shift() : answer;
            return next ?? { ok: true, result: {} };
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

  const held: MacControlResponse = {
    ok: false,
    error: { code: "NEEDS_APPROVAL", message: "Ask first." },
    approval: { title: 'Press "Send" in Mail', preview: "Lunch at 1?" },
  };

  it("only exist in computer mode, and are Flow's own mac tools", () => {
    const names = (host: FlowToolsContext["host"]) =>
      flowTools(host).map((t) => t.name);
    expect(names({ notify: () => {}, askUser: async () => "" })).not.toContain(
      "mac_read"
    );
    expect(
      names({
        notify: () => {},
        askUser: async () => "",
        mac: { call: async () => ({ ok: true, result: {} }) },
      })
    ).toEqual(["notify", "ask_user", ...MAC_TOOL_NAMES]);
  });

  it("passes calls through and returns results", async () => {
    const { calls, approvals, run } = macContext({
      mac_click: { ok: true, result: { clicked: "7", app: "Calculator" } },
    });
    await run("mac_read", { app: "Calculator", maxElements: 200 });
    const out = await run("mac_click", { ref: "e12" });
    expect(calls).toEqual([
      {
        tool: "mac_read",
        args: { app: "Calculator", maxElements: 200 },
        approved: false,
        callId: expect.stringMatching(/^mac-/),
        session: "run-1",
      },
      {
        tool: "mac_click",
        args: { ref: "e12" },
        approved: false,
        callId: expect.stringMatching(/^mac-/),
        session: "run-1",
      },
    ]);
    // Each call is its own: a yes for one can never run another.
    expect(calls[0].callId).not.toBe(calls[1].callId);
    expect(approvals).toHaveLength(0);
    expect(JSON.parse((out.content[0] as { text: string }).text)).toEqual({
      ok: true,
      clicked: "7",
      app: "Calculator",
    });
  });

  it("returns a screenshot as an image", async () => {
    const { run } = macContext({
      mac_screenshot: {
        ok: true,
        result: { image: "aGk=", mimeType: "image/jpeg", width: 10, height: 8, scale: 1 },
      },
    });
    const out = await run("mac_screenshot", {});
    expect(out.content).toEqual([
      { type: "text", text: JSON.stringify({ ok: true, width: 10, height: 8, scale: 1 }) },
      { type: "image", data: "aGk=", mimeType: "image/jpeg" },
    ]);
  });

  it("asks the user when the Mac holds an action, and only goes on after a yes", async () => {
    const yes = macContext({
      mac_click: [held, { ok: true, result: { clicked: "Send" } }],
    });
    const out = await yes.run("mac_click", { ref: "e9" });
    expect(yes.approvals).toEqual([
      expect.objectContaining({
        id: yes.calls[0].callId,
        kind: "send",
        title: 'Press "Send" in Mail',
        detail: "Lunch at 1?",
        canAllowForRun: false,
      }),
    ]);
    expect(yes.calls.map((c) => c.approved)).toEqual([false, true]);
    // The yes goes back under the held call's id, for the same run.
    expect(yes.calls[1].callId).toBe(yes.calls[0].callId);
    expect(yes.calls[1].session).toBe("run-1");
    expect((out.content[0] as { text: string }).text).toContain("The user approved");

    const no = macContext({ mac_click: [held] }, "deny");
    const declined = await no.run("mac_click", { ref: "e9" });
    expect(no.calls).toHaveLength(1);
    expect(JSON.parse((declined.content[0] as { text: string }).text)).toMatchObject({
      ok: false,
      declinedByUser: true,
    });
  });

  function realRails(decision: "allow" | "deny", onApprove: () => void = () => {}) {
    const state = { label: "Delete Note", pressed: 0 };
    const control = new MacControl({
      helper: async (op) => {
        if (op === "trusted") return { ok: true, trusted: true, screenRecording: true, locked: false };
        if (op === "describe")
          return {
            ok: true,
            role: "AXButton",
            label: state.label,
            app: "Notes",
            frame: { x: 0, y: 0, width: 10, height: 10 },
          };
        if (op === "hit") return { ok: true, found: true, labels: [state.label], app: "Notes" };
        if (op === "press") state.pressed += 1;
        return { ok: true, app: "Notes", windowTitle: "Notes" };
      },
      appleScript: async () => ({ code: 0, stdout: "", stderr: "", timedOut: false }),
      shortcut: async () => ({ code: 0, stdout: "", stderr: "", timedOut: false }),
      log: () => {},
      sleep: async () => {},
    });
    const approvals: ApprovalRequest[] = [];
    const ctx: FlowToolsContext = {
      host: {
        notify: () => {},
        askUser: async () => "",
        mac: { call: (tool, args, options) => control.call(tool, args, options) },
      },
      approve: async (request) => {
        approvals.push(request);
        onApprove();
        return decision;
      },
      runId: "run-1",
    };
    const tool = flowTools(ctx.host).find((t) => t.name === "mac_click")!;
    const click = async () => {
      const out = await flowToolHandler(tool, ctx)({ ref: "e4" });
      return JSON.parse((out.content[0] as { text: string }).text);
    };
    return { state, approvals, click };
  }

  it("goes through the real rails end to end", async () => {
    const no = realRails("deny");
    expect(await no.click()).toMatchObject({ declinedByUser: true });
    expect(no.approvals.map((a) => a.title)).toEqual(['Press "Delete Note" in Notes']);
    expect(no.state.pressed).toBe(0);

    const yes = realRails("allow");
    expect(await yes.click()).toMatchObject({ ok: true, clicked: "Delete Note" });
    expect(yes.state.pressed).toBe(1);
  });

  it("re-checks the target after the user's yes", async () => {
    const changed = realRails("allow", () => {
      changed.state.label = "Delete All Notes";
    });
    expect(await changed.click()).toMatchObject({
      ok: false,
      error: { code: "TARGET_CHANGED" },
    });
    expect(changed.state.pressed).toBe(0);
  });

  it("passes errors on as tool errors and checks arguments", async () => {
    const { run, calls } = macContext({
      mac_read: {
        ok: false,
        error: { code: "SCREEN_LOCKED", message: "The Mac is locked" },
      },
    });
    const out = await run("mac_read", { app: "Notes" });
    expect(out.isError).toBe(true);
    expect((out.content[0] as { text: string }).text).toContain("SCREEN_LOCKED");
    const bad = await run("mac_click", { ref: "button-1" });
    expect(bad.isError).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it("tells agents to use the mac tools, not the shell", () => {
    const text = flowAgentInstructions({
      notify: () => {},
      askUser: async () => "",
      mac: { call: async () => ({ ok: true, result: {} }) },
    });
    expect(text).toContain("mac_read");
    expect(text).toContain("mac_applescript");
    expect(text).toContain("Don't run osascript");
  });
});

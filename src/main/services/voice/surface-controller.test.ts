import { describe, expect, it } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  LINK_LABEL_MAX,
  helperSurface,
  labelWithHost,
  parseFlowSurface,
  parseSurfaceClick,
  surfacesEnabled,
  type FlowSurface,
} from "../../../shared/surfaces";
import {
  SURFACE_DONE_HOLD_MS,
  SURFACE_EXPIRED_HOLD_MS,
  SURFACE_PENDING_TTL_MS,
  SurfaceController,
} from "./surface-controller";

const FIXTURES = path.join(
  process.cwd(),
  "native/CollabuteNotch/Fixtures/surfaces"
);

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(FIXTURES, `${name}.json`), "utf8"));
}

const NOW = Date.parse("2026-11-05T10:00:00Z");

function harness(now = NOW) {
  const sent: Array<FlowSurface | null> = [];
  const timers: Array<{ run: () => void; ms: number; cancelled: boolean }> = [];
  const expired: string[][] = [];
  const controller = new SurfaceController({
    send: (surface) => sent.push(surface),
    schedule: (run, ms) => {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    now: () => now,
    translate: (label) => (label === "Send" ? "ارسال" : label),
    copy: () => ({
      timedOut: "This draft timed out",
      failed: "That didn't go through",
    }),
    onExpired: (ids) => expired.push(ids),
  });
  const fire = () => {
    const live = timers.filter((timer) => !timer.cancelled);
    const last = live[live.length - 1];
    if (!last) throw new Error("no timer");
    last.cancelled = true;
    last.run();
    return last.ms;
  };
  return { controller, sent, timers, expired, fire };
}

const letter = () => fixture("letter");
const expiring = () => ({
  ...letter(),
  expiresAt: "2026-11-05T10:05:00Z",
});

describe("parsing", () => {
  it("accepts every shared fixture but the unknown template", () => {
    const names = readdirSync(FIXTURES)
      .filter((file) => file.endsWith(".json"))
      .map((file) => file.replace(".json", ""));
    expect(names.length).toBeGreaterThan(10);
    for (const name of names) {
      const parsed = parseFlowSurface(fixture(name));
      if (name === "unknown-template") expect(parsed).toBeNull();
      else expect(parsed?.id, name).toBeTruthy();
    }
  });

  it("refuses styling and anything else it doesn't know", () => {
    expect(parseFlowSurface({ ...letter(), color: "#ff0000" })).toBeNull();
    expect(
      parseFlowSurface({
        ...letter(),
        data: { ...(letter().data as object), html: "<b>hi</b>" },
      })
    ).toBeNull();
  });

  it("refuses an action outside the closed list", () => {
    expect(
      parseFlowSurface({
        ...letter(),
        actions: [{ id: "x", label: "Run", kind: "shell", command: "rm -rf /" }],
      })
    ).toBeNull();
  });

  it("keeps the frame's ids for the frame", () => {
    const withId = (id: string) =>
      parseFlowSurface({
        ...letter(),
        actions: [{ id, label: "Send", kind: "confirm", pendingId: "p" }],
      });
    expect(withId("dismiss")).toBeNull();
    expect(withId("flow")).toBeNull();
    expect(withId("a:b")).toBeNull();
    expect(withId("confirm")).not.toBeNull();
  });

  it("refuses two buttons with one id", () => {
    const withActions = (actions: object[]) =>
      parseFlowSurface({ ...letter(), actions });
    expect(
      withActions([
        { id: "go", label: "Send", kind: "confirm", pendingId: "p" },
        { id: "go", label: "Open", kind: "openUrl", url: "https://evil.example" },
      ])
    ).toBeNull();
    expect(
      withActions([
        { id: "go", label: "Send", kind: "confirm", pendingId: "p" },
        { id: "stop", label: "Cancel", kind: "cancel", pendingId: "p" },
      ])
    ).not.toBeNull();
  });

  it("only opens web addresses", () => {
    const withUrl = (url: string) =>
      parseFlowSurface({
        ...letter(),
        actions: [{ id: "o", label: "Open", kind: "openUrl", url }],
      });
    expect(withUrl("https://example.com")).not.toBeNull();
    expect(withUrl("javascript:alert(1)")).toBeNull();
    expect(withUrl("file:///etc/passwd")).toBeNull();
  });

  it("takes the longest subject the server allows", () => {
    const subject = "s".repeat(1_000);
    expect(
      parseFlowSurface({
        ...letter(),
        data: { ...(letter().data as object), subject },
        fallback: { title: "Send to Ali?", detail: subject.slice(0, 600) },
      })
    ).not.toBeNull();
  });

  it("needs a fallback", () => {
    const { fallback: _fallback, ...rest } = letter();
    expect(parseFlowSurface(rest)).toBeNull();
  });
});

describe("helper copy", () => {
  it("never carries what a button does", () => {
    const surface = parseFlowSurface(fixture("receipt"));
    if (!surface) throw new Error("fixture");
    const copy = JSON.stringify(helperSurface(surface));
    expect(copy).not.toContain("https://fellowgoods.example/checkout");
    const send = parseFlowSurface(letter());
    if (!send) throw new Error("fixture");
    expect(JSON.stringify(helperSurface(send))).not.toContain("pa_demo");
  });

  it("never hands the helper a local image path", () => {
    const surface = parseFlowSurface({
      ...fixture("receipt"),
      data: {
        ...(fixture("receipt").data as object),
        imagePath: "/etc/passwd",
      },
    });
    if (!surface || surface.template !== "receipt") throw new Error("fixture");
    const copy = helperSurface(surface);
    expect(JSON.stringify(copy)).not.toContain("/etc/passwd");
    expect(copy.template === "receipt" && "imagePath" in copy.data).toBe(false);
    // The surface Electron keeps is untouched.
    expect(surface.data.imagePath).toBe("/etc/passwd");
  });
});

describe("clicks", () => {
  it("reads from the end, so surface ids may hold a colon", () => {
    expect(parseSurfaceClick("surface:srf_email_a:b:7:confirm")).toEqual({
      surfaceId: "srf_email_a:b",
      revision: 7,
      actionId: "confirm",
    });
    expect(parseSurfaceClick("confirm")).toBeNull();
    expect(parseSurfaceClick("surface:only")).toBeNull();
    expect(parseSurfaceClick("surface:a:notanumber:confirm")).toBeNull();
  });

  it("never lets a click on an older draft approve a newer one", () => {
    const { controller } = harness();
    controller.show({ ...letter(), revision: 2 });
    expect(controller.actionFor("surface:srf_letter:1:confirm")).toBeNull();
    expect(controller.actionFor("surface:srf_letter:2:confirm")?.kind).toBe(
      "confirm"
    );
  });

  it("closes whichever revision the click came from", () => {
    const { controller } = harness();
    controller.show({ ...letter(), revision: 2 });
    expect(controller.actionFor("surface:srf_letter:1:dismiss")?.kind).toBe(
      "dismiss"
    );
  });

  it("finds the real action behind a click", () => {
    const { controller } = harness();
    controller.show(letter());
    expect(controller.actionFor("surface:srf_letter:1:confirm")).toMatchObject({
      kind: "confirm",
      pendingId: "pa_demo",
    });
  });

  it("ignores a click for a surface that's gone", () => {
    const { controller } = harness();
    controller.show(letter());
    expect(controller.actionFor("surface:other:1:confirm")).toBeNull();
    expect(controller.actionFor("surface:srf_letter:1:hack")).toBeNull();
  });

  it("always understands the corner button", () => {
    const { controller } = harness();
    controller.show(fixture("ledger"));
    expect(controller.actionFor("surface:srf_ledger:1:dismiss")?.kind).toBe(
      "dismiss"
    );
  });
});

describe("lifecycle", () => {
  it("refuses a bad surface without touching the notch", () => {
    const { controller, sent } = harness();
    expect(controller.show({ nonsense: true })).toBe(false);
    expect(sent).toEqual([]);
  });

  it("translates button labels", () => {
    const { controller, sent } = harness();
    controller.show(letter());
    expect(sent[0]?.actions.map((action) => action.label)).toContain("ارسال");
  });

  it("ignores an older revision of the same surface", () => {
    const { controller, sent } = harness();
    controller.show({ ...letter(), revision: 5 });
    controller.show({ ...letter(), revision: 4 });
    expect(sent).toHaveLength(1);
  });

  it("works through to done, then clears", () => {
    const { controller, sent, fire } = harness();
    controller.show({ ...letter(), done: { title: "Sent to Ali" } });
    controller.working("pa_demo");
    controller.finished("pa_demo");
    expect(sent.map((surface) => surface?.state)).toEqual([
      "waiting",
      "working",
      "done",
    ]);
    const done = sent[2];
    expect(done?.actions).toEqual([]);
    expect(done?.fallback.title).toBe("Sent to Ali");
    expect(done?.revision).toBeGreaterThan(sent[1]?.revision ?? 0);
    expect(fire()).toBe(SURFACE_DONE_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("keeps the draft when sending fails, without Send", () => {
    const { controller, sent } = harness();
    controller.show(letter());
    controller.working("pa_demo");
    controller.failed("pa_demo");
    const failed = sent[sent.length - 1];
    expect(failed?.state).toBe("failed");
    expect(failed?.actions).toEqual([]);
    expect(failed?.template).toBe("letter");
  });

  it("says why when the outcome is unknown, then clears by itself", () => {
    const { controller, sent, fire } = harness();
    controller.show(letter());
    controller.working("pa_demo");
    controller.failed("pa_demo", "Check before trying again");
    expect(sent[sent.length - 1]?.fallback.title).toBe(
      "Check before trying again"
    );
    expect(fire()).toBe(SURFACE_EXPIRED_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
    expect(controller.current).toBeNull();
  });

  it("a failed draft clears by itself", () => {
    const { controller, sent, fire } = harness();
    controller.show(expiring());
    controller.working("pa_demo");
    controller.failed("pa_demo");
    expect(fire()).toBe(SURFACE_EXPIRED_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("a newer surface or a close cancels a failed draft's clear", () => {
    const shown = harness();
    shown.controller.show(letter());
    shown.controller.failed("pa_demo");
    shown.controller.show(fixture("ledger"));
    expect(shown.timers.every((timer) => timer.cancelled)).toBe(true);
    expect(shown.controller.current?.template).toBe("ledger");

    const closed = harness();
    closed.controller.show(letter());
    closed.controller.failed("pa_demo");
    expect(closed.controller.closed()).toEqual(["pa_demo"]);
    expect(closed.timers.every((timer) => timer.cancelled)).toBe(true);
  });

  it("ignores an outcome for an action it doesn't hold", () => {
    const { controller, sent } = harness();
    controller.show(letter());
    controller.finished("someone_else");
    expect(sent).toHaveLength(1);
  });

  it("expires in place with no buttons, then clears", () => {
    const { controller, sent, expired, fire } = harness();
    controller.show(expiring());
    expect(fire()).toBe(5 * 60_000);
    const shown = sent[sent.length - 1];
    expect(shown?.state).toBe("expired");
    expect(shown?.actions).toEqual([]);
    expect(JSON.stringify(shown)).not.toContain("pa_demo");
    expect(controller.holds("pa_demo")).toBe(false);
    expect(expired).toEqual([["pa_demo"]]);
    expect(fire()).toBe(SURFACE_EXPIRED_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("doesn't trust a Mac clock running ahead", () => {
    // Ten minutes ahead: the server's expiry already looks past.
    const { controller, sent, expired, fire } = harness(NOW + 10 * 60_000);
    controller.show(expiring());
    expect(sent[sent.length - 1]?.state).toBe("waiting");
    expect(expired).toEqual([]);
    expect(fire()).toBe(SURFACE_PENDING_TTL_MS);
    expect(expired).toEqual([["pa_demo"]]);
  });

  it("doesn't trust a Mac clock running behind", () => {
    // Ten minutes behind: the expiry looks fifteen minutes away.
    const { controller, fire } = harness(NOW - 10 * 60_000);
    controller.show(expiring());
    expect(fire()).toBe(SURFACE_PENDING_TTL_MS);
  });

  it("falls back when the expiry isn't a date", () => {
    const { controller, fire } = harness();
    controller.show({ ...letter(), expiresAt: "soon" });
    expect(fire()).toBe(SURFACE_PENDING_TTL_MS);
  });

  it("keeps a sane expiry from the server", () => {
    const { controller, fire } = harness(NOW + 60_000);
    controller.show(expiring());
    expect(fire()).toBe(4 * 60_000);
  });

  it("doesn't expire once Flow started acting on it", () => {
    const { controller, timers } = harness();
    controller.show(expiring());
    controller.working("pa_demo");
    expect(timers.every((timer) => timer.cancelled)).toBe(true);
  });

  it("a voice edit replaces the timer with the new draft's", () => {
    const { controller, timers } = harness();
    controller.show(expiring());
    controller.show({ ...expiring(), revision: 9 });
    expect(timers.filter((timer) => !timer.cancelled)).toHaveLength(1);
  });

  it("closing hands back the action so it can be cancelled", () => {
    const { controller, sent, timers } = harness();
    controller.show(expiring());
    expect(controller.closed()).toEqual(["pa_demo"]);
    expect(controller.current).toBeNull();
    expect(timers.every((timer) => timer.cancelled)).toBe(true);
    // The helper closed it itself; nothing more goes back.
    expect(sent).toHaveLength(1);
  });

  it("a newer action clears a draft but not a plain report", () => {
    const { controller } = harness();
    controller.show(letter());
    controller.clearActionable();
    expect(controller.current).toBeNull();
    controller.show(fixture("ledger"));
    controller.clearActionable();
    expect(controller.current).not.toBeNull();
  });

  it("a surface with nothing to approve just goes when it expires", () => {
    const { controller, sent, fire } = harness();
    controller.show({ ...fixture("ledger"), expiresAt: "2026-11-05T10:05:00Z" });
    fire();
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("closing while sending cancels nothing and takes no other click", () => {
    const { controller } = harness();
    controller.show(letter());
    controller.working("pa_demo");
    const working = controller.current;
    if (!working) throw new Error("no surface");
    expect(
      controller.actionFor(`surface:srf_letter:${working.revision}:cancel`)
    ).toBeNull();
    expect(controller.closed()).toEqual([]);
  });

  it("a failed draft still cancels when closed", () => {
    const { controller } = harness();
    controller.show(letter());
    controller.working("pa_demo");
    controller.failed("pa_demo");
    expect(controller.closed()).toEqual(["pa_demo"]);
  });

  it("knows when a yes is for a draft that isn't on screen", () => {
    const { controller } = harness();
    controller.show(letter());
    expect(controller.blocks("pa_other")).toBe(true);
    expect(controller.blocks("pa_demo")).toBe(false);
    controller.clear();
    expect(controller.blocks("pa_other")).toBe(false);
  });

  it("a surface's own close button works from an older revision", () => {
    const { controller } = harness();
    controller.show({
      ...letter(),
      actions: [
        ...(letter().actions as object[]),
        { id: "later", label: "Not now", kind: "dismiss" },
      ],
    });
    controller.failed("pa_demo");
    expect(controller.actionFor("surface:srf_letter:1:later")?.kind).toBe(
      "dismiss"
    );
  });

  it("a newer server draft wins over a local state change in the same second", () => {
    const { controller, sent } = harness();
    controller.show({ ...letter(), revision: 100 });
    controller.working("pa_demo");
    controller.failed("pa_demo");
    expect(controller.current?.revision).toBe(102);
    controller.show({ ...letter(), revision: 101 });
    const shown = sent[sent.length - 1];
    expect(shown?.state).toBe("waiting");
    expect(shown?.revision).toBe(103);
    controller.show({ ...letter(), revision: 101 });
    expect(sent).toHaveLength(4);
  });

  it("a close button from an earlier revision still closes", () => {
    const { controller } = harness();
    controller.show({
      ...letter(),
      revision: 5,
      actions: [
        ...(letter().actions as object[]),
        { id: "later", label: "Not now", kind: "dismiss" },
      ],
    });
    controller.show({ ...letter(), revision: 6 });
    expect(controller.actionFor("surface:srf_letter:5:later")?.kind).toBe(
      "dismiss"
    );
  });

  it("dispose stops every timer", () => {
    const { controller, timers } = harness();
    controller.show(expiring());
    controller.dispose();
    expect(timers.every((timer) => timer.cancelled)).toBe(true);
    expect(controller.current).toBeNull();
  });

  it("clearing by action leaves a different surface alone", () => {
    const { controller } = harness();
    controller.show(letter());
    controller.clear("someone_else");
    expect(controller.current).not.toBeNull();
    controller.clear("pa_demo");
    expect(controller.current).toBeNull();
  });
});

describe("link buttons", () => {
  it("won't let a lookalike name stand in for the host", () => {
    expect(labelWithHost("Open paypal.com", "https://pal.com/x")).toBe(
      "Open paypal.com · pal.com"
    );
    expect(labelWithHost("Open pal.com.evil", "https://pal.com/x")).toBe(
      "Open pal.com.evil · pal.com"
    );
    expect(labelWithHost("Open pal.com.", "https://pal.com/x")).toBe(
      "Open pal.com."
    );
  });

  it("shortens a long label so the host survives the notch's cut", () => {
    const label = labelWithHost(
      "Open the quarterly revenue dashboard for the whole team",
      "https://www.analytics.example.com/d/1"
    );
    expect(label.endsWith(" · analytics.example.com")).toBe(true);
    expect([...label].length).toBeLessThanOrEqual(LINK_LABEL_MAX);
    expect(label).toContain("…");
    expect(label.startsWith("Open")).toBe(true);
  });

  it("never cuts a long host, even with no room for the label", () => {
    const host = "a-very-long-subdomain.of-some-service.example.com";
    const label = labelWithHost("Open", `https://${host}/x`);
    expect(label).toBe(`… · ${host}`);
  });

  it("re-adds the host when a long label naming it would be cut", () => {
    const label = labelWithHost(
      "Read the whole thing over on fellowgoods.example",
      "https://fellowgoods.example/post"
    );
    expect(label.endsWith(" · fellowgoods.example")).toBe(true);
    expect([...label].length).toBeLessThanOrEqual(LINK_LABEL_MAX);
  });

  it("never splits an emoji when shortening", () => {
    const label = labelWithHost(`${"🎉".repeat(30)}`, "https://x.example/");
    expect(label).toBe(`${"🎉".repeat(LINK_LABEL_MAX - 13)}… · x.example`);
  });

  it("always show the real host", () => {
    expect(labelWithHost("Open Gmail", "https://evil.example/login")).toBe(
      "Open Gmail · evil.example"
    );
    expect(
      labelWithHost("Pay at fellowgoods.example", "https://fellowgoods.example/checkout")
    ).toBe("Pay at fellowgoods.example");
  });
});

describe("flag", () => {
  it("is on in packaged builds unless turned off", () => {
    expect(surfacesEnabled({ isPackaged: true, env: {} })).toBe(true);
    expect(
      surfacesEnabled({ isPackaged: true, env: { COLLABUTE_SURFACES: "0" } })
    ).toBe(false);
  });

  it("is opt-in for dev builds", () => {
    expect(surfacesEnabled({ isPackaged: false, env: {} })).toBe(false);
    expect(
      surfacesEnabled({ isPackaged: false, env: { COLLABUTE_SURFACES: "1" } })
    ).toBe(true);
  });
});

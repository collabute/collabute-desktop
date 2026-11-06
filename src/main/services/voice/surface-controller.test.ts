import { describe, expect, it } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  LINK_LABEL_MAX,
  helperSurface,
  labelWidth,
  parseFlowSurface,
  parseSurfaceClick,
  surfacesEnabled,
  type FlowSurface,
} from "../../../shared/surfaces";
import {
  SURFACE_DONE_HOLD_MS,
  SURFACE_EXPIRED_HOLD_MS,
  SURFACE_EXPIRY_MARGIN_MS,
  SURFACE_PENDING_TTL_MS,
  SurfaceController,
} from "./surface-controller";
import { buildDictionary, createTranslator } from "../../../shared/i18n/translate";
import { MAIN_TRANSLATION_TABLES } from "../../i18n/locales";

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
/** How long a surface with an expiry waits, whatever the Mac's clock says. */
const WINDOW = SURFACE_PENDING_TTL_MS - SURFACE_EXPIRY_MARGIN_MS;
const LRI = "\u2066";
const PDI = "\u2069";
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

  it("takes a draft with no subject or words yet", () => {
    const parsed = parseFlowSurface({
      ...letter(),
      data: { ...(letter().data as object), subject: "", body: "" },
      fallback: { title: "New email to Ali" },
    });
    expect(parsed?.template === "letter" && parsed.data.subject).toBe("");
  });

  it("takes a letter that goes to Cc or Bcc only", () => {
    const { to: _to, ...rest } = letter().data as Record<string, unknown>;
    const bcc = [{ address: "maya@northwind.co" }];
    expect(parseFlowSurface({ ...letter(), data: { ...rest, bcc } })).not.toBeNull();
    expect(
      parseFlowSurface({ ...letter(), data: { ...rest, to: [], cc: bcc } })
    ).not.toBeNull();
  });

  it("refuses a letter to nobody", () => {
    const { to: _to, ...rest } = letter().data as Record<string, unknown>;
    expect(parseFlowSurface({ ...letter(), data: rest })).toBeNull();
    expect(
      parseFlowSurface({ ...letter(), data: { ...rest, to: [], cc: [], bcc: [] } })
    ).toBeNull();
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
    const failedClear = shown.timers[shown.timers.length - 1];
    shown.controller.show(fixture("ledger"));
    expect(failedClear?.cancelled).toBe(true);
    // Only the ledger's own hold is left.
    expect(shown.timers.filter((timer) => !timer.cancelled)).toHaveLength(1);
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
    expect(fire()).toBe(WINDOW);
    const shown = sent[sent.length - 1];
    expect(shown?.state).toBe("expired");
    expect(shown?.actions).toEqual([]);
    expect(JSON.stringify(shown)).not.toContain("pa_demo");
    expect(controller.holds("pa_demo")).toBe(false);
    expect(expired).toEqual([["pa_demo"]]);
    expect(fire()).toBe(SURFACE_EXPIRED_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("gives the action its full window, a little short of the server's", () => {
    expect(WINDOW).toBe(SURFACE_PENDING_TTL_MS - 10_000);
    expect(WINDOW).toBeGreaterThan(0);
  });

  it("gives the same window however far the Mac's clock is off", () => {
    const skews = [
      ["in sync", 0],
      ["1 min ahead", 60_000],
      ["4m50s ahead", 4 * 60_000 + 50_000],
      ["10 min ahead", 10 * 60_000],
      ["10 min behind", -10 * 60_000],
    ] as const;
    for (const [name, skew] of skews) {
      const { controller, sent, expired, timers, fire } = harness(NOW + skew);
      controller.show(expiring());
      expect(sent[sent.length - 1]?.state, name).toBe("waiting");
      expect(expired, name).toEqual([]);
      expect(timers.filter((timer) => !timer.cancelled).map((timer) => timer.ms), name).toEqual([
        WINDOW,
      ]);
      expect(fire(), name).toBe(WINDOW);
      expect(expired, name).toEqual([["pa_demo"]]);
    }
  });

  it("runs out a surface waiting on an action even without expiresAt", () => {
    const { controller, timers, expired, fire } = harness();
    const { expiresAt: _none, ...noExpiry } = expiring();
    controller.show(noExpiry);
    expect(timers.filter((timer) => !timer.cancelled).map((timer) => timer.ms)).toEqual([WINDOW]);
    fire();
    expect(expired).toEqual([["pa_demo"]]);
  });

  it("never expires a surface the server sends as working", () => {
    const { controller, timers, expired } = harness();
    controller.show({ ...expiring(), state: "working" });
    expect(timers.filter((timer) => !timer.cancelled)).toEqual([]);
    expect(expired).toEqual([]);
  });

  it("works without the Mac's clock at all", () => {
    const timers: number[] = [];
    const controller = new SurfaceController({
      send: () => {},
      schedule: (_run, ms) => {
        timers.push(ms);
        return () => {};
      },
      translate: (label) => label,
      copy: () => ({ timedOut: "", failed: "" }),
    });
    controller.show(expiring());
    expect(timers).toEqual([WINDOW]);
  });

  it("gives an expiry that isn't a date the same window", () => {
    const { controller, fire } = harness();
    controller.show({ ...letter(), expiresAt: "soon" });
    expect(fire()).toBe(WINDOW);
  });

  it("clears a surface that arrives already done, failed or expired", () => {
    const cases = [
      ["done", "letter-sent", SURFACE_DONE_HOLD_MS],
      ["done", "receipt-ordered", SURFACE_DONE_HOLD_MS],
      ["failed", "letter", SURFACE_EXPIRED_HOLD_MS],
      ["expired", "letter-expired", SURFACE_EXPIRED_HOLD_MS],
    ] as const;
    for (const [state, name, hold] of cases) {
      const { controller, sent, timers, expired, fire } = harness();
      controller.show({ ...fixture(name), state });
      expect(timers.filter((timer) => !timer.cancelled), name).toHaveLength(1);
      expect(fire(), name).toBe(hold);
      expect(sent[sent.length - 1], name).toBeNull();
      expect(controller.current, name).toBeNull();
      expect(expired, name).toEqual([]);
    }
  });

  it("a finished report with a link stays long enough to use it", () => {
    const { controller, sent, fire } = harness();
    controller.show(fixture("ledger"));
    expect(controller.current?.state).toBe("done");
    expect(fire()).toBe(SURFACE_EXPIRED_HOLD_MS);
    expect(sent[sent.length - 1]).toBeNull();
  });

  it("an already finished surface ignores its expiry and still clears", () => {
    const { controller, expired, timers, fire } = harness();
    controller.show({ ...expiring(), state: "done", actions: [] });
    expect(timers.filter((timer) => !timer.cancelled)).toHaveLength(1);
    expect(fire()).toBe(SURFACE_DONE_HOLD_MS);
    expect(expired).toEqual([]);
    expect(controller.current).toBeNull();
  });

  it("a failed draft's clear cancels nothing; the server's TTL ends it", () => {
    const { controller, expired, fire } = harness();
    controller.show(letter());
    controller.working("pa_demo");
    controller.failed("pa_demo");
    fire();
    expect(expired).toEqual([]);
    expect(controller.current).toBeNull();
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
    controller.show({
      ...fixture("ledger"),
      state: "waiting",
      expiresAt: "2026-11-05T10:05:00Z",
    });
    expect(fire()).toBe(WINDOW);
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

  it("says a Letter is on screen only for its own action, while it waits", () => {
    const { controller } = harness();
    expect(controller.showsLetterFor("pa_demo")).toBe(false);
    controller.show(letter());
    expect(controller.showsLetterFor("pa_demo")).toBe(true);
    expect(controller.showsLetterFor("pa_other")).toBe(false);
    // Once Flow is carrying it out, or it ran out, it's no longer a draft
    // the user is reading to approve.
    controller.working("pa_demo");
    expect(controller.showsLetterFor("pa_demo")).toBe(false);
    controller.clear();
    controller.show({ ...letter(), id: "srf_other", state: "expired" });
    expect(controller.showsLetterFor("pa_demo")).toBe(false);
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
  const LRM = "\u200E";
  const open = (host: string) => `${LRM}Open ${LRI}${host}${PDI}`;
  const helperLink = (label: string, url: string, openWord?: string) => {
    const surface = parseFlowSurface({
      ...letter(),
      actions: [{ id: "open", label, kind: "openUrl", url }],
    });
    if (!surface) throw new Error("fixture");
    return helperSurface(surface, openWord).actions[0]?.label;
  };

  it("shows Open and the real host, never the agent's label", () => {
    expect(helperLink("Open Gmail", "https://evil.example/login")).toBe(
      open("evil.example")
    );
    expect(
      helperLink("Pay at fellowgoods.example", "https://www.fellowgoods.example/checkout")
    ).toBe(open("www.fellowgoods.example"));
  });

  it("shows the host exactly as parsed, www and all", () => {
    // Dropping "www." could name another site, or nothing.
    expect(helperLink("x", "https://www.com/")).toBe(open("www.com"));
    expect(helperLink("x", "https://www.github.io/")).toBe(open("www.github.io"));
    expect(helperLink("x", "https://www.vercel.app/")).toBe(open("www.vercel.app"));
  });

  it("keeps room for the host when the translated word is long", () => {
    for (const word of ["W".repeat(34), "Ö".repeat(40), "开".repeat(20)]) {
      const shown = helperLink("x", "https://accounts.example-bank.co.uk/", word) ?? "";
      expect(labelWidth(shown)).toBeLessThanOrEqual(LINK_LABEL_MAX);
      expect(shown).toContain(`.co.uk${PDI}`);
      const host = shown.slice(shown.indexOf(LRI) + 1, shown.indexOf(PDI));
      expect(labelWidth(host)).toBeGreaterThanOrEqual(15);
    }
  });

  it("can't be made to read as another host", () => {
    const spoofs = [
      // A label naming the real host after a fake one.
      "evil.com · paypal.com",
      // The same, with a one-dot leader for the dot.
      "evil\u2024com · paypal.com",
      // A label naming only the real host.
      "Open paypal.com",
    ];
    for (const label of spoofs) {
      const shown = helperLink(label, "https://paypal.com/x");
      expect(shown).toBe(open("paypal.com"));
      expect(shown).not.toContain("evil");
    }
    for (const label of ["paypal.com", "Open paypal.com"]) {
      const shown = helperLink(label, "https://evil.com/x");
      expect(shown).toBe(open("evil.com"));
      expect(shown).not.toContain("paypal");
    }
  });

  it("ignores a label with line breaks", () => {
    const shown = helperLink("Open\npaypal.com\r\n\u2028", "https://evil.com/");
    expect(shown).toBe(open("evil.com"));
    expect(shown).not.toMatch(/[\r\n\u2028]/);
  });

  it("ignores a right-to-left label", () => {
    const shown = helperLink("مرحبا paypal.com", "https://evil.com/");
    expect(shown).toBe(open("evil.com"));
    expect(shown).not.toContain("مرحبا");
    expect(shown?.startsWith(LRM)).toBe(true);
  });

  it("shows the host the URL really goes to", () => {
    expect(helperLink("Open", "https://paypal.com@evil.com/")).toBe(open("evil.com"));
    expect(helperLink("Open", "https://пример.рф/")).toBe(open("xn--e1afmkfd.xn--p1ai"));
    expect(helperLink("Open", "http://[2001:db8::1]:8080/")).toBe(open("[2001:db8::1]"));
  });

  it("keeps a too-long host's end, inside the budget", () => {
    // 36 columns, less "Open " (5) and "…" (1).
    const budget = LINK_LABEL_MAX - 6;
    for (const host of [`x.${"a".repeat(60)}.co.uk`, `x.${"a".repeat(60)}.com`]) {
      const shown = helperLink("Open", `https://${host}/`);
      if (!shown) throw new Error("no label");
      const tail = host.slice(-budget);
      expect(shown).toBe(open(`…${tail}`));
      expect(labelWidth(shown)).toBe(LINK_LABEL_MAX);
    }
    const shown = helperLink(
      "Sign in",
      "https://accounts.google.com.secure-login-verify.attacker.io/x"
    );
    expect(shown?.endsWith(`attacker.io${PDI}`)).toBe(true);
    expect(labelWidth(shown ?? "")).toBeLessThanOrEqual(LINK_LABEL_MAX);
  });

  it("leaves a host that fits whole", () => {
    const host = `${"a".repeat(LINK_LABEL_MAX - 6 - 3)}.io`;
    expect(helperLink("Open", `https://${host}/`)).toBe(open(host));
  });

  it("says Open in the app's language", () => {
    for (const language of ["fa", "ar"] as const) {
      const translate = createTranslator(
        buildDictionary(language, MAIN_TRANSLATION_TABLES),
        "en-US"
      );
      const word = translate("Open");
      expect(word).not.toBe("Open");
      expect(helperLink("Open Gmail", "https://evil.example/", word)).toBe(
        `${LRM}${word} ${LRI}evil.example${PDI}`
      );
    }
  });

  it("counts wide characters as two columns and never splits one", () => {
    expect(labelWidth("👨‍👩‍👧‍👦")).toBe(2);
    expect(labelWidth("🇮🇷")).toBe(2);
    expect(labelWidth("👍🏽")).toBe(2);
    expect(labelWidth("打开")).toBe(4);
    expect(labelWidth(`${LRI}a${PDI}`)).toBe(1);
  });
});

describe("other buttons", () => {
  const helperButton = (label: string) => {
    const surface = parseFlowSurface({
      ...letter(),
      actions: [{ id: "send", label, kind: "confirm", pendingId: "p" }],
    });
    if (!surface) throw new Error("fixture");
    return helperSurface(surface).actions[0]?.label;
  };

  it("strips every bidi control", () => {
    const controls = "\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069\u200E\u200F\u061C";
    expect(helperButton(`Se${controls}nd`)).toBe("Send");
  });

  it("puts the label on one line", () => {
    expect(helperButton("Send\n\nnow")).toBe("Send now");
    expect(helperButton("Send\r\n\t now\u0085\u2028\u2029please")).toBe(
      "Send now please"
    );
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

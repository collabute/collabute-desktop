import { describe, expect, test } from "bun:test";
import { NotchService } from "./notch-service";
import { WindowsHud, type HudWindow, type WindowsHudDeps } from "./windows-hud";

/** A WindowsHud over fakes that records the windows it makes. */
function fakeHud() {
  const created: HudWindow[] = [];
  let events: Parameters<WindowsHudDeps["createWindow"]>[0] | null = null;
  const deps: WindowsHudDeps = {
    assetsAvailable: () => true,
    createWindow: (next) => {
      events = next;
      const window: HudWindow = {
        isDestroyed: () => false,
        isVisible: () => true,
        showInactive: () => {},
        hide: () => {},
        destroy: () => {},
        getBounds: () => ({ x: 0, y: 0, width: 468, height: 416 }),
        setBounds: () => {},
        setIgnoreMouseEvents: () => {},
        send: () => {},
      };
      created.push(window);
      return window;
    },
    displays: () => [
      {
        id: 1,
        bounds: { x: 0, y: 0, width: 1920, height: 1080 },
        workArea: { x: 0, y: 0, width: 1920, height: 1040 },
        scaleFactor: 1,
      },
    ],
    cursor: () => ({ x: 10, y: 10 }),
    onDisplaysChanged: () => () => {},
    pointerButtons: () => ({ down: false, pressedSinceLastRead: false }),
    translate: (source) => source,
    direction: () => "ltr",
    log: () => {},
  };
  return { hud: new WindowsHud(deps), created, events: () => events };
}

describe("NotchService on Windows", () => {
  test("with the switch off: unavailable, no HUD made, no window", async () => {
    let made = 0;
    const service = new NotchService({
      platform: "win32",
      env: { COLLABUTE_WINDOWS_HUD: "0" },
      createWindowsHud: () => {
        made += 1;
        return fakeHud().hud;
      },
    });
    expect(service.isAvailable()).toBe(false);
    service.setState({ kind: "dictating", caption: "hello" });
    service.setJobs({
      running: 1,
      progress: 0.5,
      items: [{ id: "a", title: "A", status: "running" }],
    });
    service.setLevel(0.5);
    expect(service.toggleJobs()).toBe(false);
    expect(service.windowsHudForTesting()).toBeNull();
    expect(made).toBe(0);
    // As today: the state is still kept for the main window's mirror.
    expect(service.getState()).toEqual({ kind: "dictating", caption: "hello" });
    expect(await service.ax("tree")).toMatchObject({
      ok: false,
      code: "HELPER_UNAVAILABLE",
    });
    service.stop();
  });

  test("0, false, off and no turn it off, in any case", () => {
    for (const value of ["0", "false", "OFF", " no "]) {
      let made = 0;
      const service = new NotchService({
        platform: "win32",
        env: { COLLABUTE_WINDOWS_HUD: value },
        createWindowsHud: () => {
          made += 1;
          return fakeHud().hud;
        },
      });
      expect(service.isAvailable()).toBe(false);
      service.setState({ kind: "agentListening" });
      expect(made).toBe(0);
    }
  });

  test("never on the Mac or Linux, whatever the switch says", () => {
    for (const platform of ["darwin", "linux"]) {
      let made = 0;
      const service = new NotchService({
        platform,
        env: { COLLABUTE_WINDOWS_HUD: "1" },
        createWindowsHud: () => {
          made += 1;
          return fakeHud().hud;
        },
      });
      service.setState({ kind: "dictating" });
      service.toggleJobs();
      expect(made).toBe(0);
      expect(service.windowsHudForTesting()).toBeNull();
    }
  });

  test("on by default: any other value, or none, keeps the HUD on", () => {
    for (const env of [
      {},
      { COLLABUTE_WINDOWS_HUD: "1" },
      { COLLABUTE_WINDOWS_HUD: "" },
      { COLLABUTE_WINDOWS_HUD: "yes" },
    ]) {
      let made = 0;
      const service = new NotchService({
        platform: "win32",
        env,
        createWindowsHud: () => {
          made += 1;
          return fakeHud().hud;
        },
      });
      expect(service.isAvailable()).toBe(true);
      service.setState({ kind: "dictating" });
      expect(made).toBe(1);
      service.stop();
    }
  });

  test("by default: drives the HUD and passes its actions on", async () => {
    const fake = fakeHud();
    const service = new NotchService({
      platform: "win32",
      env: {},
      createWindowsHud: () => fake.hud,
    });
    const actions: string[] = [];
    service.onAction((id) => actions.push(id));
    const states: string[] = [];
    service.onState((state) => states.push(state.kind));

    expect(service.isAvailable()).toBe(true);
    service.setState({
      kind: "speaking",
      title: "Send?",
      actions: [{ id: "confirm", label: "Send", style: "primary" }],
    });
    expect(fake.created).toHaveLength(1);
    expect(states).toEqual(["speaking"]);
    // A click as Windows delivers it: hover, the press main sees, the release.
    fake.events()?.onHover("confirm");
    fake.events()?.onPress();
    fake.events()?.onAction("confirm");
    fake.events()?.onAction("not-offered");
    expect(actions).toEqual(["confirm"]);

    // Mac app control stays unavailable on Windows.
    expect(await service.ax("tree")).toMatchObject({
      ok: false,
      code: "HELPER_UNAVAILABLE",
    });

    service.setState({ kind: "idle" });
    service.setJobs({
      running: 1,
      progress: 0.5,
      items: [{ id: "a", title: "A", status: "running" }],
    });
    expect(service.toggleJobs()).toBe(true);

    service.stop();
    expect(service.isAvailable()).toBe(false);
    expect(service.toggleJobs()).toBe(false);
  });
});

describe("NotchService helper words", () => {
  /** A service whose helper is a fake stdin, as if it were already running. */
  function running(words: () => Record<string, string>) {
    const lines: Array<{ type: string; strings?: unknown }> = [];
    const service = new NotchService({
      platform: "darwin",
      env: {},
      strings: words as never,
    });
    (service as unknown as { child: unknown }).child = {
      stdin: {
        destroyed: false,
        write: (line: string) => lines.push(JSON.parse(line)),
      },
    };
    return { service, lines };
  }

  const english = {
    to: "To",
    cc: "Cc",
    bcc: "Bcc",
    listening: "Listening…",
    working: "Working…",
  };

  test("gives the helper its words before a state, once until they change", () => {
    let words = english;
    const { service, lines } = running(() => words);
    service.setState({ kind: "listening" } as never);
    service.setState({ kind: "working" } as never);
    expect(lines.map((line) => line.type)).toEqual(["strings", "state", "state"]);
    expect(lines[0]?.strings).toEqual(english);

    // The app's language changed: the next state carries the new words.
    words = { ...english, listening: "در حال گوش دادن…", working: "در حال انجام…" };
    service.setState({ kind: "listening" } as never);
    expect(lines.map((line) => line.type)).toEqual([
      "strings",
      "state",
      "state",
      "strings",
      "state",
    ]);
    expect(lines[3]?.strings).toEqual(words);
  });
});

describe("NotchService helper words after a language change", () => {
  test("closing a surface sends today's words, not the surface's old ones", () => {
    const english = {
      to: "To",
      cc: "Cc",
      bcc: "Bcc",
      listening: "Listening…",
      working: "Working…",
    };
    const persian = { ...english, listening: "در حال گوش دادن…" };
    let words = english;
    const lines: Array<{ type: string; strings?: unknown }> = [];
    const service = new NotchService({
      platform: "darwin",
      env: {},
      strings: () => words,
    });
    (service as unknown as { child: unknown }).child = {
      stdin: {
        destroyed: false,
        write: (line: string) => lines.push(JSON.parse(line)),
      },
    };
    service.setSurface({ id: "s" } as never, english);
    words = persian;
    service.setSurface(null);
    const last = lines[lines.length - 1];
    expect(last?.type).toBe("surface");
    expect(last?.strings).toEqual(persian);
    // The helper already has them: the next state doesn't resend.
    service.setState({ kind: "listening" } as never);
    expect(lines.filter((line) => line.type === "strings")).toHaveLength(0);
  });
});

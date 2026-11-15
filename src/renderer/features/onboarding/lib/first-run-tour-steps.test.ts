import { describe, expect, it } from "bun:test";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
} from "@shared/dictation-shortcut";
import {
  buildFirstRunTourSteps,
  type FirstRunTourContext,
} from "./first-run-tour-steps";

const mac: FirstRunTourContext = {
  voiceOn: true,
  keyPlatform: "mac",
  dictationShortcut: DEFAULT_DICTATION_SHORTCUT,
  agentShortcut: DEFAULT_AGENT_SHORTCUT,
  agentShortcutFailed: false,
  onConnectTools: () => {},
};

function talkBody(ctx: FirstRunTourContext): string | undefined {
  return buildFirstRunTourSteps(ctx).find((step) => step.id === "home.talk")
    ?.body;
}

describe("first-run tour steps", () => {
  it("stops at Home, then the sidebar, in order", () => {
    expect(buildFirstRunTourSteps(mac).map((step) => step.anchor)).toEqual([
      "home.talk",
      "home.jobs",
      "sidebar.meetings",
      "sidebar.dictation",
      "sidebar.account",
    ]);
  });

  it("leaves out Obvee and Flow where voice isn't available", () => {
    expect(
      buildFirstRunTourSteps({ ...mac, voiceOn: false }).map((step) => step.id)
    ).toEqual(["home.jobs", "sidebar.meetings", "sidebar.account"]);
  });

  it("ends on connecting tools", () => {
    let connected = false;
    const steps = buildFirstRunTourSteps({
      ...mac,
      onConnectTools: () => {
        connected = true;
      },
    });
    const last = steps[steps.length - 1];
    expect(last?.action?.label).toBe("Connect your tools");
    last?.action?.onSelect();
    expect(connected).toBe(true);
    expect(steps.slice(0, -1).every((step) => !step.action)).toBe(true);
  });

  it("says the Mac double-tap with Obvee's own key", () => {
    expect(talkBody(mac)).toBe(
      "Double-tap ⌘ in any app to ask Obvee. This button does the same."
    );
  });

  it("says a combo shortcut as a press", () => {
    expect(
      talkBody({
        ...mac,
        agentShortcut: { kind: "combo", accelerator: "Command+Shift+O" },
      })
    ).toBe("Press ⌘ ⇧ O in any app to ask Obvee. This button does the same.");
  });

  it("uses the Windows chord", () => {
    expect(talkBody({ ...mac, keyPlatform: "windows" })).toBe(
      "Press Ctrl+Alt+Space in any app to ask Obvee. This button does the same."
    );
  });

  it("points at the button when the shortcut is off", () => {
    const off =
      "Click here to talk to Obvee. Its shortcut is off for now; turn it on in Settings to ask from any app.";
    expect(
      talkBody({ ...mac, dictationShortcut: DEFAULT_AGENT_SHORTCUT })
    ).toBe(off);
    expect(
      talkBody({ ...mac, keyPlatform: "windows", agentShortcutFailed: true })
    ).toBe(off);
  });
});

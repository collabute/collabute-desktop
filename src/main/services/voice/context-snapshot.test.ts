import { describe, expect, it } from "bun:test";
import {
  appNameFromImagePath,
  captureWindowsVoiceContext,
  parseLsappinfoName,
} from "./context-snapshot";
import type { WinUser32 } from "../dictation/win-user32";

describe("parseLsappinfoName", () => {
  it("reads the name lsappinfo prints first", () => {
    expect(
      parseLsappinfoName('"Finder" ASN:0x0-0x34034: \n    bundleID=[ NULL ] \n')
    ).toBe("Finder");
  });

  it("reads the display-name key form", () => {
    expect(parseLsappinfoName('"LSDisplayName"="Mail"\n')).toBe("Mail");
  });

  it("returns nothing for unexpected output", () => {
    expect(parseLsappinfoName("")).toBeUndefined();
  });
});

describe("appNameFromImagePath", () => {
  it("reads the exe name without its extension", () => {
    expect(
      appNameFromImagePath("C:\\Program Files\\Google\\Chrome\\chrome.exe")
    ).toBe("chrome");
    expect(appNameFromImagePath("C:/Apps/Slack/Slack.EXE")).toBe("Slack");
  });

  it("returns nothing for an empty path", () => {
    expect(appNameFromImagePath("")).toBeUndefined();
    expect(appNameFromImagePath("C:\\Apps\\")).toBeUndefined();
  });
});

describe("captureWindowsVoiceContext", () => {
  function nativeWith(
    foregroundProcess: WinUser32["foregroundProcess"]
  ): WinUser32 {
    return {
      sendInput: () => 0,
      isKeyDown: () => false,
      scanCodeFor: () => 0,
      foregroundProcess,
      foregroundIntegrity: () => null,
      ownIntegrity: () => null,
    };
  }

  it("names the app that owns the foreground window", () => {
    const native = nativeWith(() => ({
      pid: 4242,
      imagePath: "C:\\Windows\\System32\\notepad.exe",
    }));
    expect(captureWindowsVoiceContext(native, 1)).toEqual({
      appName: "notepad",
    });
  });

  it("returns nothing when Collabute itself is in front", () => {
    const byName = nativeWith(() => ({
      pid: 4242,
      imagePath:
        "C:\\Users\\me\\AppData\\Local\\Programs\\Collabute\\Collabute.exe",
    }));
    expect(captureWindowsVoiceContext(byName, 1)).toEqual({});

    const byPid = nativeWith(() => ({
      pid: 7,
      imagePath: "C:\\dev\\node_modules\\electron\\dist\\electron.exe",
    }));
    expect(captureWindowsVoiceContext(byPid, 7)).toEqual({});
  });

  it("returns nothing on any failure", () => {
    expect(captureWindowsVoiceContext(null)).toEqual({});
    expect(captureWindowsVoiceContext(nativeWith(() => null))).toEqual({});
    expect(
      captureWindowsVoiceContext(
        nativeWith(() => {
          throw new Error("access denied");
        })
      )
    ).toEqual({});
  });
});

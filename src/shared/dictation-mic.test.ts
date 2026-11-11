import { describe, expect, it } from "bun:test";
import {
  AUTO_MIC_ID,
  DEFAULT_DICTATION_MICS,
  isVirtualMic,
  micName,
  micSwap,
  moveMic,
  normalizeDictationMics,
  pickMic,
  rankFirst,
} from "./dictation-mic";

const builtIn = { deviceId: "b1", label: "MacBook Pro Microphone (Built-in)" };
const yeti = { deviceId: "y1", label: "Yeti Stereo Microphone (046d:0ab7)" };
const blackHole = { deviceId: "bh", label: "BlackHole 2ch (Virtual)" };
const systemDefault = (device: { label: string }) => ({
  deviceId: "default",
  label: `Default - ${device.label}`,
});
const auto = { deviceId: AUTO_MIC_ID, label: "" };

describe("normalizeDictationMics", () => {
  it("defaults to Automatic and always keeps it", () => {
    expect(normalizeDictationMics(undefined)).toEqual(DEFAULT_DICTATION_MICS);
    expect(normalizeDictationMics([yeti, { deviceId: 3 }, yeti])).toEqual([
      auto,
      yeti,
    ]);
  });
});

describe("micName / isVirtualMic", () => {
  it("drops the default prefix and hardware suffixes", () => {
    expect(micName(systemDefault(builtIn).label)).toBe(
      "MacBook Pro Microphone"
    );
    expect(micName(yeti.label)).toBe("Yeti Stereo Microphone");
  });

  it("flags loopback and meeting-app drivers, not Krisp", () => {
    for (const label of [
      "BlackHole 2ch",
      "Loopback Audio",
      "Soundflower (2ch)",
      "Aggregate Device",
      "Multi-Output Device",
      "ZoomAudioDevice",
      "Microsoft Teams Audio",
    ]) {
      expect(isVirtualMic(label)).toBe(true);
    }
    expect(isVirtualMic("Krisp Microphone")).toBe(false);
    expect(isVirtualMic(builtIn.label)).toBe(false);
  });
});

describe("pickMic", () => {
  it("uses the system default for Automatic", () => {
    expect(pickMic([auto], [systemDefault(yeti), builtIn, yeti])).toEqual({
      deviceId: null,
      label: yeti.label,
    });
  });

  it("uses the highest-ranked connected mic", () => {
    const devices = [systemDefault(builtIn), builtIn, yeti];
    expect(pickMic([yeti, auto], devices)?.deviceId).toBe("y1");
    expect(
      pickMic([yeti, auto], [systemDefault(builtIn), builtIn])?.deviceId
    ).toBeNull();
  });

  it("matches a ranked mic by name when its deviceId changed", () => {
    const moved = { deviceId: "y2", label: yeti.label };
    expect(
      pickMic([yeti, auto], [systemDefault(builtIn), builtIn, moved])?.deviceId
    ).toBe("y2");
  });

  it("never picks a virtual default unless it's ranked", () => {
    const devices = [systemDefault(blackHole), blackHole, builtIn];
    expect(pickMic([auto], devices)?.deviceId).toBe("b1");
    expect(pickMic([blackHole, auto], devices)?.deviceId).toBe("bh");
    expect(pickMic([auto], [systemDefault(blackHole), blackHole])).toBeNull();
  });

  it("goes on down the ranking when Automatic is unusable", () => {
    const devices = [systemDefault(blackHole), blackHole, builtIn, yeti];
    expect(pickMic([auto, yeti], devices)?.deviceId).toBe("y1");
    expect(pickMic([auto, yeti], [builtIn, yeti])?.deviceId).toBe("y1");
  });

  it("skips a mic that's gone or failing", () => {
    const devices = [systemDefault(yeti), yeti, builtIn];
    expect(pickMic([auto], devices, [yeti])).toEqual({
      deviceId: "b1",
      label: builtIn.label,
    });
    expect(pickMic([yeti, auto], devices, [yeti])?.deviceId).toBe("b1");
  });
});

describe("micSwap", () => {
  const ranking = [yeti, auto];

  it("keeps a mic that's still connected and live", () => {
    expect(
      micSwap({
        inUse: yeti,
        trackLive: true,
        devices: [systemDefault(builtIn), builtIn, yeti],
        ranking,
      })
    ).toEqual({ kind: "keep" });
  });

  it("moves to the next ranked mic when the one in use disappears", () => {
    expect(
      micSwap({
        inUse: yeti,
        trackLive: true,
        devices: [systemDefault(builtIn), builtIn],
        ranking,
      })
    ).toEqual({
      kind: "switch",
      mic: { deviceId: "b1", label: builtIn.label },
    });
  });

  it("switches when the track ended even if the device is still listed", () => {
    const decision = micSwap({
      inUse: builtIn,
      trackLive: false,
      devices: [systemDefault(builtIn), builtIn, yeti],
      ranking: [auto],
    });
    expect(decision).toEqual({
      kind: "switch",
      mic: { deviceId: "y1", label: yeti.label },
    });
  });

  it("follows the system default by name when it disappears", () => {
    expect(
      micSwap({
        inUse: { deviceId: null, label: yeti.label },
        trackLive: true,
        devices: [systemDefault(builtIn), builtIn],
        ranking: [auto],
      })
    ).toEqual({
      kind: "switch",
      mic: { deviceId: "b1", label: builtIn.label },
    });
  });

  it("finishes when no usable mic is left", () => {
    expect(
      micSwap({ inUse: yeti, trackLive: false, devices: [blackHole], ranking })
    ).toEqual({ kind: "finish" });
  });

  it("does nothing for an unknown mic that's still live", () => {
    expect(
      micSwap({
        inUse: { deviceId: "default", label: "" },
        trackLive: true,
        devices: [builtIn],
        ranking,
      })
    ).toEqual({ kind: "keep" });
  });
});

describe("moveMic / rankFirst", () => {
  it("reorders", () => {
    expect(moveMic([auto, yeti, builtIn], 2, 0)).toEqual([builtIn, auto, yeti]);
    expect(moveMic([auto, yeti], 0, 5)).toEqual([auto, yeti]);
  });

  it("puts a picked mic first, once", () => {
    const moved = { deviceId: "y2", label: yeti.label };
    expect(rankFirst([auto, yeti], moved)).toEqual([moved, auto]);
    expect(rankFirst([yeti, auto], auto)).toEqual([auto, yeti]);
  });
});

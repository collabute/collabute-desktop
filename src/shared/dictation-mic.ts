/** The "Automatic (system default)" entry in the dictation mic ranking. */
export const AUTO_MIC_ID = "auto";

/** One ranked mic. deviceIds can change between launches; the label is the fallback. */
export interface DictationMic {
  deviceId: string;
  label: string;
}

/** A connected audio input, as navigator.mediaDevices.enumerateDevices lists it. */
export interface MicDevice {
  deviceId: string;
  label: string;
}

/** The mic to open: deviceId null is the system default. */
export interface PickedMic {
  deviceId: string | null;
  label: string;
}

export const DEFAULT_DICTATION_MICS: DictationMic[] = [
  { deviceId: AUTO_MIC_ID, label: "" },
];

const MAX_RANKED = 20;
/** Chromium's stand-ins for whatever macOS / Windows currently picks. */
const ALIAS_IDS = new Set(["default", "communications"]);
const VIRTUAL_MIC =
  /blackhole|loopback|soundflower|aggregate|multi-output|zoomaudiodevice|microsoft teams audio|teams audio|virtual|vb-audio|voicemeeter|obs virtual/i;

export function normalizeDictationMics(value: unknown): DictationMic[] {
  if (!Array.isArray(value)) return DEFAULT_DICTATION_MICS;
  const seen = new Set<string>();
  const mics: DictationMic[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { deviceId, label } = item as Record<string, unknown>;
    if (typeof deviceId !== "string" || !deviceId || seen.has(deviceId))
      continue;
    seen.add(deviceId);
    mics.push({
      deviceId,
      label:
        deviceId === AUTO_MIC_ID || typeof label !== "string"
          ? ""
          : label.slice(0, 200),
    });
    if (mics.length >= MAX_RANKED) break;
  }
  if (!seen.has(AUTO_MIC_ID))
    mics.unshift({ deviceId: AUTO_MIC_ID, label: "" });
  return mics;
}

/** "Default - MacBook Pro Microphone (Built-in)" → "MacBook Pro Microphone". */
export function micName(label: string): string {
  return label
    .replace(/^(default|communications)\s*-\s*/i, "")
    .replace(/\s*\((built-in|[0-9a-f]{4}:[0-9a-f]{4})\)\s*$/i, "")
    .trim();
}

/** Loopback and meeting-app drivers: they carry app audio, not the user's voice. Krisp is a real mic. */
export function isVirtualMic(label: string): boolean {
  return !/krisp/i.test(label) && VIRTUAL_MIC.test(label);
}

/** Real inputs, without the "default" / "communications" aliases. */
export function micInputs(devices: readonly MicDevice[]): MicDevice[] {
  return devices.filter((device) => !ALIAS_IDS.has(device.deviceId));
}

export function sameMic(
  device: MicDevice,
  mic: { deviceId: string | null; label: string }
): boolean {
  if (
    mic.deviceId &&
    !ALIAS_IDS.has(mic.deviceId) &&
    device.deviceId === mic.deviceId
  )
    return true;
  return Boolean(mic.label) && micName(device.label) === micName(mic.label);
}

/** The connected device for a ranked mic: same deviceId, else same name. */
export function findMic(
  mic: DictationMic,
  devices: readonly MicDevice[]
): MicDevice | undefined {
  const inputs = micInputs(devices);
  return (
    inputs.find((device) => device.deviceId === mic.deviceId) ??
    inputs.find((device) =>
      sameMic(device, { deviceId: null, label: mic.label })
    )
  );
}

/**
 * The highest-ranked mic that's connected. "Automatic" is the system default,
 * unless that's a virtual device or one in `skip` (gone or failing): then the
 * rest of the ranking, and only after it the first real mic. Virtual devices
 * are only used when the user ranked them.
 * Null: nothing usable is connected.
 */
export function pickMic(
  ranking: readonly DictationMic[],
  devices: readonly MicDevice[],
  skip: readonly { deviceId: string | null; label: string }[] = []
): PickedMic | null {
  const skipped = (device: MicDevice) =>
    skip.some((gone) => sameMic(device, gone));
  for (const mic of normalizeDictationMics(ranking)) {
    if (mic.deviceId !== AUTO_MIC_ID) {
      const device = findMic(mic, devices);
      if (device && !skipped(device))
        return { deviceId: device.deviceId, label: device.label };
      continue;
    }
    const fallback = devices.find((device) => device.deviceId === "default");
    const systemDefault = fallback
      ? (micInputs(devices).find(
          (device) => micName(device.label) === micName(fallback.label)
        ) ?? fallback)
      : undefined;
    if (
      systemDefault &&
      !isVirtualMic(systemDefault.label) &&
      !skipped(systemDefault)
    ) {
      return {
        deviceId: skip.length ? systemDefault.deviceId : null,
        label: systemDefault.label,
      };
    }
  }
  const real = micInputs(devices).find(
    (device) => !isVirtualMic(device.label) && !skipped(device)
  );
  return real ? { deviceId: real.deviceId, label: real.label } : null;
}

export type MicSwap =
  | { kind: "keep" }
  | { kind: "switch"; mic: PickedMic }
  | { kind: "finish" };

/**
 * The mic in use was unplugged or went quiet for good (clamshell, undocking):
 * keep it while it's still connected and live, else move to the next ranked
 * one, else finish the dictation with what was heard.
 */
export function micSwap(input: {
  inUse: { deviceId: string | null; label: string };
  trackLive: boolean;
  devices: readonly MicDevice[];
  ranking: readonly DictationMic[];
}): MicSwap {
  const { deviceId, label } = input.inUse;
  const known = Boolean(label) || Boolean(deviceId && !ALIAS_IDS.has(deviceId));
  const connected =
    !known ||
    input.devices.length === 0 ||
    micInputs(input.devices).some((device) => sameMic(device, input.inUse));
  if (input.trackLive && connected) return { kind: "keep" };
  const mic = pickMic(input.ranking, input.devices, [input.inUse]);
  return mic ? { kind: "switch", mic } : { kind: "finish" };
}

/** Moves the mic at `from` to `to` in the ranking. */
export function moveMic<T extends DictationMic>(
  ranking: readonly T[],
  from: number,
  to: number
): T[] {
  const next = [...ranking];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length)
    return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** `device` ranked first: picked from the overlay for this and future dictations. */
export function rankFirst(
  ranking: readonly DictationMic[],
  device: DictationMic
): DictationMic[] {
  const rest = normalizeDictationMics(ranking).filter(
    (mic) =>
      mic.deviceId !== device.deviceId &&
      (device.deviceId === AUTO_MIC_ID ||
        !mic.label ||
        micName(mic.label) !== micName(device.label))
  );
  return [
    device.deviceId === AUTO_MIC_ID
      ? { deviceId: AUTO_MIC_ID, label: "" }
      : device,
    ...rest,
  ];
}

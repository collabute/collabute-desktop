import {
  pickMic,
  type DictationMic,
  type MicDevice,
  type PickedMic,
} from "@shared/dictation-mic";

export const DICTATION_AUDIO = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
} as const;

/** Connected audio inputs. Labels are empty until mic permission is granted. */
export async function listMics(): Promise<MicDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices
    .enumerateDevices()
    .catch(() => []);
  return devices
    .filter((device) => device.kind === "audioinput" && device.deviceId)
    .map(({ deviceId, label }) => ({ deviceId, label }));
}

/** The mic a stream really opened, for matching against the device list. */
export function streamMic(
  stream: MediaStream,
  fallback?: PickedMic | null
): PickedMic {
  const track = stream.getAudioTracks()[0];
  return {
    deviceId: track?.getSettings().deviceId ?? fallback?.deviceId ?? null,
    label: track?.label || fallback?.label || "",
  };
}

/**
 * Opens the highest-ranked connected mic, skipping `skip` (gone or failing).
 * A device that won't open falls back to the system default.
 */
export async function openRankedMic(
  ranking: readonly DictationMic[],
  skip: readonly PickedMic[] = []
): Promise<{ stream: MediaStream; mic: PickedMic }> {
  const picked = pickMic(ranking, await listMics(), skip);
  if (picked?.deviceId) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { ...DICTATION_AUDIO, deviceId: { exact: picked.deviceId } },
        video: false,
      });
      return { stream, mic: streamMic(stream, picked) };
    } catch (error) {
      console.warn("[Dictation] mic didn't open, using the default", error);
    }
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: DICTATION_AUDIO,
    video: false,
  });
  // deviceId null: on the system default, whichever device that is.
  return { stream, mic: { ...streamMic(stream, picked), deviceId: null } };
}

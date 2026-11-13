import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { MeetingDetectorService } from "./meeting-detector.service";
import {
  DUAL_SILENCE_MS,
  NO_CALL_APP_SILENCE_MS,
  WATCH_END_GRACE_MS,
} from "./meeting-end-detection";

type Snapshot = {
  lastSpeechAt: number | null;
  lastMicSpeechAt: number | null;
  lastSystemSpeechAt: number | null;
  hasHeardSpeech: boolean;
  isPaused?: boolean;
  isMeetingRoom?: boolean;
};

function setup(snapshot: () => Snapshot) {
  const detector = new MeetingDetectorService({ getCallAudioSnapshot: snapshot });
  // Keep the OS out of it: no real window or tab probing in tests.
  (
    detector as unknown as { getFrontmostContext: () => Promise<null> }
  ).getFrontmostContext = async () => null;
  const ended: string[] = [];
  detector.on("meetingEnded", (event) => ended.push(event.reason));
  const poll = () =>
    (detector as unknown as { poll: () => Promise<void> }).poll();
  return { detector, ended, poll };
}

describe("MeetingDetectorService with no call app", () => {
  afterEach(() => setSystemTime());

  it("ends a hand-started recording after a long quiet spell", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    let micAt: number | null = start;
    setSystemTime(new Date(start));
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: micAt,
      lastMicSpeechAt: micAt,
      lastSystemSpeechAt: null,
      hasHeardSpeech: true,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Room meeting",
      meetingUrl: null,
      appName: "",
    });

    // Talking past the grace period keeps it going.
    micAt = start + WATCH_END_GRACE_MS + 10_000;
    setSystemTime(new Date(micAt + 5_000));
    await poll();
    expect(ended).toEqual([]);

    setSystemTime(new Date(micAt + DUAL_SILENCE_MS));
    await poll();
    expect(ended).toEqual([]);

    setSystemTime(new Date(micAt + NO_CALL_APP_SILENCE_MS));
    await poll();
    expect(ended).toEqual(["silence"]);
  });

  it("never ends a recording that heard nothing on silence", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    setSystemTime(new Date(start));
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: null,
      lastMicSpeechAt: null,
      lastSystemSpeechAt: null,
      hasHeardSpeech: false,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Meeting",
      meetingUrl: null,
      appName: "",
    });
    setSystemTime(new Date(start + 2 * 60 * 60_000));
    await poll();
    expect(ended).toEqual([]);
  });

  it("reads the meeting-room mode each poll, so a room never ends on silence", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    const lastTalk = start + 10 * 60_000;
    let isMeetingRoom = false;
    setSystemTime(new Date(start));
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: lastTalk,
      lastMicSpeechAt: lastTalk,
      lastSystemSpeechAt: null,
      hasHeardSpeech: true,
      isMeetingRoom,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Room meeting",
      meetingUrl: null,
      appName: "",
    });

    // Detected as a room after the recording began.
    isMeetingRoom = true;
    setSystemTime(new Date(lastTalk + 2 * NO_CALL_APP_SILENCE_MS));
    await poll();
    expect(ended).toEqual([]);

    detector.notifySystemSleeping();
    expect(ended).toEqual(["sleep"]);
  });

  it("does not end a paused recording", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    setSystemTime(new Date(start));
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: null,
      lastMicSpeechAt: null,
      lastSystemSpeechAt: null,
      hasHeardSpeech: false,
      isPaused: true,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Meeting",
      meetingUrl: null,
      appName: "",
    });
    setSystemTime(new Date(start + WATCH_END_GRACE_MS + DUAL_SILENCE_MS));
    await poll();
    expect(ended).toEqual([]);
  });

  it("ends soon after the calendar event is well over", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    setSystemTime(new Date(start));
    const lastTalk = start + 30 * 60_000;
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: lastTalk,
      lastMicSpeechAt: lastTalk,
      lastSystemSpeechAt: null,
      hasHeardSpeech: true,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Standup",
      meetingUrl: null,
      appName: "",
      scheduledEnd: new Date(start + 25 * 60_000).toISOString(),
    });
    setSystemTime(new Date(lastTalk + 50_000));
    await poll();
    expect(ended).toEqual(["calendar_end"]);
  });

  it("gives a resumed recording a fresh grace period", async () => {
    const start = Date.UTC(2026, 10, 12, 10, 0, 0);
    setSystemTime(new Date(start));
    const lastTalk = start + 10 * 60_000;
    const { detector, ended, poll } = setup(() => ({
      lastSpeechAt: lastTalk,
      lastMicSpeechAt: lastTalk,
      lastSystemSpeechAt: null,
      hasHeardSpeech: true,
    }));
    detector.watchMeeting({
      id: "recording:m1",
      title: "Meeting",
      meetingUrl: null,
      appName: "",
    });
    // Paused for 3 minutes after the last words, then resumed.
    setSystemTime(new Date(lastTalk + 3 * 60_000));
    detector.restartGrace();
    setSystemTime(new Date(lastTalk + 3 * 60_000 + 5_000));
    await poll();
    expect(ended).toEqual([]);
  });
});

import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, Mic01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useComposerVoice } from "@renderer/features/chat/hooks/use-composer-voice";
import type { DictationOverlayCommand } from "@shared/types";
import { captionTail } from "@shared/types/notch";
import { spokenAudioDurationMs } from "@shared/voice-agent";
import { SpeechPlayer } from "../lib/speech-player";
import {
  isSpeechLevel,
  shouldEndTurn,
} from "../lib/end-of-turn";
import { isBargeIn, stripEcho } from "../lib/barge-in";
import { BargeInDetector } from "../lib/barge-in-detector";
import { emptyFinishAction } from "../lib/empty-finish";
import { FlowLiveSession } from "../lib/flow-live-session";
import { listMics } from "../lib/mic-input";
import { createTakeRecorder, type TakeRecorder } from "../lib/take-recorder";
import { retryDictationTake } from "../lib/transcribe-recording";
import { dictationTakeOutcome } from "@shared/dictation-audio";
import {
  AUTO_MIC_ID,
  DEFAULT_DICTATION_MICS,
  isVirtualMic,
  micInputs,
  micName,
  rankFirst,
  type DictationMic,
  type MicDevice,
} from "@shared/dictation-mic";
import { connectIntegrationProvider } from "@renderer/features/integrations/hooks/use-integration-connect-action";
import { normalizeIntegrationProvider } from "@renderer/features/integrations/lib/integration-requirements";

/**
 * How long the agent waits for the user to start talking before it goes
 * quiet: after a double-tap of ⌘, and after one of Flow's replies (time to
 * take in what she said). One tap of ⌘ ends it sooner.
 */
const OPEN_WINDOW_MS = 10_000;
const FOLLOW_UP_WINDOW_MS = 30_000;
/** Mic speech this recent keeps a window open while the words catch up. */
const STILL_TALKING_MS = 1_500;
/** The composer's level meter never reads below this, even in silence. */
const METER_FLOOR = 0.14;
/** The mic stays open this long after the last agent activity. */
const MIC_HOLD_MS = 40_000;
/** Mic speech within this long backs up words heard over Sarah. */
const BARGE_IN_LOUD_MS = 2_000;
/** Hard stop for one spoken request. */
const AGENT_MAX_MS = 60_000;
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { isWindowsPlatform } from "@renderer/lib/platform";

const SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.72,
};

const NOTICE_HOLD_MS = 1_400;
const EASE = [0.22, 1, 0.36, 1] as const;
const SAVED_SCALE = [1, 1.02, 1];
const SAVED_TO_MEMORY = t("Saved to memory");
/** The provider dropped the stream and nothing came back. */
const DROPPED_NOTICE = t("That didn't come through. Try again.");
const CARD_SHADOW =
  "shadow-[0_10px_28px_rgb(0_0_0/0.35),inset_0_0_0_1px_rgb(255_255_255/0.07)]";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Floating dictation bar. Same dark card language as the meeting overlay,
 * with the live transcript and finish / discard controls of its own.
 */
export function DictationOverlay() {
  const voice = useComposerVoice();
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const finishingRef = useRef(false);
  const sessionRef = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [routing, setRouting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Main sends the real hint with each start; this only covers the first frame.
  const [finishHint, setFinishHint] = useState(() =>
    isWindowsPlatform()
      ? t("Tap {key} once to finish", { key: "Ctrl" })
      : t("Tap ⌘ once to finish")
  );
  const reduceMotion = prefersReducedMotion();
  const leaveTimerRef = useRef(0);
  const leavingRef = useRef(false);
  const closedRef = useRef(false);
  const holdThenLeaveRef = useRef<() => void>(() => {});
  const [mode, setMode] = useState<"dictate" | "agent">("dictate");
  const modeRef = useRef<"dictate" | "agent">("dictate");
  const followUpRef = useRef(false);
  const startedAtRef = useRef(0);
  const transcriptChangedAtRef = useRef(0);
  const lastSpeechAtRef = useRef(0);
  /** First mic sound that read as the user's speech this turn (Obvee metering). */
  const firstSpeechAtRef = useRef(0);
  // Listening while Sarah talks: her words, and whether any leaked in.
  const speakingRef = useRef(false);
  const spokenTextRef = useRef("");
  const echoSeenRef = useRef(false);
  /** When the mic first sounded like the user talking over Flow. */
  /** Decides when the user talks over Flow (see BargeInDetector). */
  const bargeInRef = useRef(new BargeInDetector({ headphones: false }));
  const headphonesRef = useRef(false);
  const micHoldRef = useRef<Promise<MediaStream> | null>(null);
  const micReleaseTimerRef = useRef(0);
  /** Flow Live: the realtime conversation, while one is open. */
  const liveRef = useRef<FlowLiveSession | null>(null);
  /** Flow dictation's mic ranking, from Settings (or the switcher below). */
  const micsRef = useRef<DictationMic[]>(DEFAULT_DICTATION_MICS);
  const [micMenu, setMicMenu] = useState<MicDevice[] | null>(null);
  /** This dictation's no-sound warning went to the notch. */
  const micWarnedRef = useRef(false);
  /** Flow dictation: this take's audio, kept on this Mac until it's committed or saved. */
  const takeRef = useRef<TakeRecorder | null>(null);
  /** The take went to history as failed; nothing else commits or reports it. */
  const failedSavedRef = useRef(false);
  const playerRef = useRef<SpeechPlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new SpeechPlayer({
      onLevel: (level) =>
        window.collabute.dictation.hud({ type: "level", value: level }),
      onDone: () => {
        speechEnded();
        window.collabute.dictation.agentSpoken();
      },
    });
  }

  /** Sarah finished or was cut off: the follow-up window starts now. */
  function speechEnded(): void {
    if (!speakingRef.current) return;
    speakingRef.current = false;
    startedAtRef.current = Date.now();
  }

  /** The user cut in: Flow stops talking and the agent listens. */
  function bargeIn(): void {
    if (!speakingRef.current) return;
    playerRef.current?.stop();
    speechEnded();
    bargeInRef.current.reset();
    window.collabute.dictation.bargeIn();
  }

  /**
   * Keeps one mic stream open while talking to the agent. Opening and
   * closing the mic switches macOS audio in and out of voice processing,
   * and each switch put a gap in Flow's voice (often in her first words).
   */
  function holdMic(): void {
    window.clearTimeout(micReleaseTimerRef.current);
    micReleaseTimerRef.current = window.setTimeout(releaseMic, MIC_HOLD_MS);
    if (micHoldRef.current || !navigator.mediaDevices) return;
    const request = navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });
    micHoldRef.current = request;
    request.catch(() => {
      micHoldRef.current = null;
    });
  }

  function releaseMic(): void {
    const held = micHoldRef.current;
    micHoldRef.current = null;
    void held
      ?.then((stream) => stream.getTracks().forEach((track) => track.stop()))
      .catch(() => {});
  }

  /** What the user said, without Sarah's voice that leaked into the mic. */
  function userText(transcript: string): string {
    return echoSeenRef.current
      ? stripEcho(transcript, spokenTextRef.current)
      : transcript;
  }

  holdThenLeaveRef.current = () => {
    window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = window.setTimeout(
      () => {
        leavingRef.current = true;
        setLeaving(true);
      },
      reduceMotion ? 900 : NOTICE_HOLD_MS
    );
  };

  function resetPresence(): void {
    window.clearTimeout(leaveTimerRef.current);
    leavingRef.current = false;
    closedRef.current = false;
    setLeaving(false);
    setNotice(null);
    setRouting(false);
  }

  /**
   * Transcription broke, or came back empty over speech: the take and its
   * audio go to history as failed instead of being lost. False when there
   * was no speech to keep (or it couldn't be saved).
   */
  async function saveFailedTake(text: string): Promise<boolean> {
    const take = takeRef.current;
    if (!take || modeRef.current !== "dictate") return false;
    takeRef.current = null;
    take.flush();
    if (!take.hasSpeech()) return false;
    failedSavedRef.current = true;
    sessionRef.current += 1;
    voiceRef.current.cancel();
    const result = await window.collabute.dictation
      .saveFailed(take.id, text)
      .catch(() => ({ saved: false }));
    if (!result.saved) {
      failedSavedRef.current = false;
      return false;
    }
    setNotice(t("Couldn't transcribe — saved to your history"));
    holdThenLeaveRef.current();
    return true;
  }

  async function finish(): Promise<void> {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const current = voiceRef.current;
    const text = userText(
      current.isListening ? await current.stop() : current.transcript
    );
    const take = modeRef.current === "dictate" ? takeRef.current : null;
    take?.flush();
    if (
      failedSavedRef.current ||
      (take &&
        dictationTakeOutcome({
          text,
          failed: current.failed(),
          speechMs: take.speechMs(),
        }) === "failed" &&
        (await saveFailedTake(text)))
    ) {
      finishingRef.current = false;
      return;
    }
    takeRef.current = null;
    if (!text.trim()) {
      sessionRef.current += 1;
      // Read before cancel(): a new turn resets it.
      const dropped = current.streamDropped();
      current.cancel();
      finishingRef.current = false;
      if (emptyFinishAction(dropped) === "dropped") {
        // The user spoke but the stream dropped and nothing came back:
        // say so instead of closing as if nothing was said.
        setNotice(DROPPED_NOTICE);
        window.collabute.dictation.hud({ type: "error", message: DROPPED_NOTICE });
        void window.collabute.dictation.failed(DROPPED_NOTICE);
        holdThenLeaveRef.current();
        return;
      }
      await window.collabute.dictation.discard("nothing-heard");
      return;
    }
    if (modeRef.current === "agent") {
      // The agent takes it from here; main drives the notch while it works.
      const audioDurationMs = spokenAudioDurationMs({
        listenStartedAt: startedAtRef.current,
        firstSpeechAt: firstSpeechAtRef.current,
        lastSpeechAt: lastSpeechAtRef.current,
        endedAt: Date.now(),
        maxMs: AGENT_MAX_MS,
      });
      sessionRef.current += 1;
      finishingRef.current = false;
      await window.collabute.dictation.submitAgent(text, { audioDurationMs });
      return;
    }
    setRouting(true);
    const result = await window.collabute.dictation.commit(text, take?.id);
    finishingRef.current = false;
    setRouting(false);
    if (result.action === "memory") {
      setNotice(SAVED_TO_MEMORY);
      holdThenLeaveRef.current();
    }
  }

  /** "Change mic": keep what was said, then open Settings › Dictation. */
  async function changeMic(): Promise<void> {
    await finish();
    window.collabute.dictation.openMicSettings();
  }

  async function openMicMenu(): Promise<void> {
    if (micMenu) return setMicMenu(null);
    const devices = micInputs(await listMics()).filter(
      (device) => device.label && !isVirtualMic(device.label)
    );
    setMicMenu(devices);
  }

  /** Picked on the overlay: first in the ranking, for this and later dictations. */
  function chooseMic(device: DictationMic): void {
    setMicMenu(null);
    const next = rankFirst(micsRef.current, device);
    micsRef.current = next;
    voiceRef.current.setMics(next);
    void window.collabute.ui.setPreferences({ dictationMics: next }).catch(() => {});
  }

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    const handle = (command: DictationOverlayCommand) => {
      if (command.type === "speak-start") {
        holdMic();
        bargeInRef.current.reset();
        playerRef.current?.start();
        return;
      }
      if (command.type === "speak-chunk") {
        playerRef.current?.push(command.data);
        return;
      }
      if (command.type === "speak-end") {
        playerRef.current?.end();
        return;
      }
      if (command.type === "speak-stop") {
        playerRef.current?.stop();
        speechEnded();
        return;
      }
      if (command.type === "connect") {
        void runVoiceConnect(command);
        return;
      }
      if (command.type === "live-start") {
        liveRef.current?.stop();
        playerRef.current?.stop();
        // The live session holds its own mic for the whole conversation.
        window.clearTimeout(micReleaseTimerRef.current);
        releaseMic();
        const live = new FlowLiveSession({
          instructions: command.instructions,
          headphones: command.headphones,
          onEvent: (event) => {
            if (event.type === "ended" && liveRef.current === live) {
              liveRef.current = null;
            }
            window.collabute.dictation.liveEvent(event);
          },
          onLevel: (level) =>
            window.collabute.dictation.hud({ type: "level", value: level }),
        });
        liveRef.current = live;
        live.start().catch((error: unknown) => {
          console.warn("[FlowLive] start failed", error);
          if (liveRef.current !== live) return;
          liveRef.current = null;
          live.stop();
          window.collabute.dictation.liveEvent({ type: "ended", reason: "error" });
        });
        return;
      }
      if (command.type === "live-stop") {
        liveRef.current?.stop();
        liveRef.current = null;
        return;
      }
      if (command.type === "live-note") {
        liveRef.current?.note(command.text);
        return;
      }
      if (command.type === "start") {
        finishingRef.current = false;
        resetPresence();
        setFinishHint(command.finishHint);
        modeRef.current = command.mode ?? "dictate";
        setMode(modeRef.current);
        followUpRef.current = command.followUp === true;
        startedAtRef.current = Date.now();
        transcriptChangedAtRef.current = 0;
        lastSpeechAtRef.current = 0;
        firstSpeechAtRef.current = 0;
        if (command.mode === "agent") holdMic();
        speakingRef.current = command.overSpeech === true;
        spokenTextRef.current = command.spokenText ?? "";
        headphonesRef.current = command.headphones === true;
        if (bargeInRef.current.headphones !== headphonesRef.current) {
          bargeInRef.current = new BargeInDetector({ headphones: headphonesRef.current });
        }
        echoSeenRef.current = false;
        setMicMenu(null);
        micWarnedRef.current = false;
        const session = sessionRef.current + 1;
        sessionRef.current = session;
        // Obvee keeps the system default; only Flow dictation follows the ranking.
        micsRef.current = command.mics ?? DEFAULT_DICTATION_MICS;
        failedSavedRef.current = false;
        const take =
          modeRef.current === "dictate"
            ? createTakeRecorder((id, pcm) =>
                window.collabute.dictation.audioChunk(id, pcm)
              )
            : null;
        takeRef.current = take;
        const micOptions = take
          ? {
              mics: micsRef.current,
              onMicLost: () => {
                if (sessionRef.current === session) void finish();
              },
              onAudio: (pcm: Uint8Array) => take.push(pcm),
            }
          : undefined;
        void voiceRef.current.start(micOptions).then((started) => {
          if (sessionRef.current === session && started) return;
          voiceRef.current.cancel();
        });
        return;
      }
      if (command.type === "stop") {
        void finish();
        return;
      }
      if (command.type === "prepare") {
        void voiceRef.current.prepare();
        return;
      }
      if (command.type === "change-mic") {
        void changeMic();
        return;
      }
      if (command.type === "retry") {
        void retryDictationTake(command.entryId, true);
        return;
      }
      if (command.type === "cancel") {
        sessionRef.current += 1;
        takeRef.current = null;
        voiceRef.current.cancel();
        void window.collabute.dictation.discard("cancelled");
        return;
      }
      sessionRef.current += 1;
      takeRef.current = null;
      voiceRef.current.cancel();
      setNotice(command.message);
      holdThenLeaveRef.current();
    };

    const unsubscribe = window.collabute.dictation.onCommand(handle);
    void window.collabute.dictation.ready();

    return () => {
      window.clearTimeout(leaveTimerRef.current);
      window.clearTimeout(micReleaseTimerRef.current);
      releaseMic();
      liveRef.current?.stop();
      unsubscribe();
    };
  }, []);

  // Agent requests end on their own: soon after the mic goes quiet once words
  // have arrived, or when nobody speaks during a follow-up window. ⌘ still
  // ends them too.
  useEffect(() => {
    if (!voice.transcript) return;
    transcriptChangedAtRef.current = Date.now();
    // Talking over Sarah stops her, and the agent listens instead. Her own
    // voice leaking into the mic never does.
    if (!speakingRef.current || modeRef.current !== "agent") return;
    const recentlyLoud = Date.now() - lastSpeechAtRef.current < BARGE_IN_LOUD_MS;
    if (recentlyLoud && isBargeIn(voice.transcript, spokenTextRef.current)) {
      bargeIn();
    } else {
      echoSeenRef.current = true;
    }
  }, [voice.transcript]);

  useEffect(() => {
    if (mode !== "agent" || !voice.isListening) return;
    const timer = window.setInterval(() => {
      // Nothing ends while Sarah is still talking; the follow-up window
      // starts when she stops.
      if (speakingRef.current) return;
      const now = Date.now();
      const heard = userText(voiceRef.current.transcript).trim().length > 0;
      const waitFor = followUpRef.current ? FOLLOW_UP_WINDOW_MS : OPEN_WINDOW_MS;
      if (
        shouldEndTurn({
          now,
          heardWords: heard,
          lastSpeechAt: lastSpeechAtRef.current,
          transcriptChangedAt: transcriptChangedAtRef.current,
          transcript: userText(voiceRef.current.transcript),
        })
      ) {
        void finish();
      } else if (
        !heard &&
        now - startedAtRef.current > waitFor &&
        now - lastSpeechAtRef.current > STILL_TALKING_MS
      ) {
        sessionRef.current += 1;
        voiceRef.current.cancel();
        void window.collabute.dictation.discard("no-speech");
      } else if (now - startedAtRef.current > AGENT_MAX_MS) {
        void finish();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode, voice.isListening]);

  // Between turns a transcription stream is kept connected, so the next
  // turn's first words don't wait on the two seconds connecting takes.
  useEffect(() => {
    if (voice.isListening || voice.isFinalizing) return;
    void voiceRef.current.prepare();
  }, [voice.isListening, voice.isFinalizing]);

  // Feed the notch HUD. When the notch draws, this window stays hidden but
  // still runs the mic and transcription.
  const finishingPhase = routing || voice.isFinalizing;
  useEffect(() => {
    if (!voice.isListening && !finishingPhase) return;
    window.collabute.dictation.hud({
      type: "phase",
      phase: finishingPhase ? "finishing" : "listening",
      // While Sarah talks, the notch keeps her card until the user cuts in.
      caption: speakingRef.current ? "" : captionTail(userText(voice.transcript)),
    });
  }, [voice.transcript, voice.isListening, finishingPhase]);

  // Flow dictation: main cleans the locked-in words while the user is still
  // talking, so the paste doesn't wait on it.
  useEffect(() => {
    if (mode !== "dictate" || !voice.isListening || !voice.settledTranscript) {
      return;
    }
    window.collabute.dictation.progress(voice.settledTranscript);
  }, [mode, voice.settledTranscript, voice.isListening]);

  useEffect(() => {
    if (!voice.isListening) return;
    const latest = voice.levels[voice.levels.length - 1];
    if (latest != null) {
      const now = Date.now();
      if (isSpeechLevel(latest)) {
        lastSpeechAtRef.current = now;
        if (!speakingRef.current && firstSpeechAtRef.current === 0) {
          firstSpeechAtRef.current = now;
        }
      }
      // While Sarah talks, the notch shows her voice, not the mic.
      if (!speakingRef.current) {
        window.collabute.dictation.hud({ type: "level", value: latest });
        return;
      }
      // Talking over her stops her at once, like a person would.
      const level = Math.max(0, (latest - METER_FLOOR) / (1 - METER_FLOOR));
      if (bargeInRef.current.push(level)) bargeIn();
    }
  }, [voice.levels, voice.isListening]);

  // Flow dictation: a mic that reads digital silence gets a warning in the notch.
  const micDevice = voice.mic ? micName(voice.mic.label) : "";
  const micSilent = mode === "dictate" && voice.isListening && voice.micSilent;
  useEffect(() => {
    if (!micSilent && !micWarnedRef.current) return;
    micWarnedRef.current = micSilent;
    window.collabute.dictation.hud({
      type: "mic",
      silent: micSilent,
      device: micDevice,
    });
  }, [micSilent]);

  useEffect(() => {
    const message = voice.error;
    if (!message || failedSavedRef.current) return;
    const report = () => {
      window.collabute.dictation.hud({ type: "error", message });
      void window.collabute.dictation.failed(message);
      holdThenLeaveRef.current();
    };
    if (!takeRef.current) return report();
    void saveFailedTake(userText(voiceRef.current.transcript)).then((saved) => {
      if (!saved) report();
    });
  }, [voice.error]);

  const message = notice ?? voice.error;
  const checking = !message && (routing || voice.isFinalizing);
  const caption = message
    ? t("Dictation")
    : checking
      ? t("Checking")
      : t("Listening");
  const saved = message === SAVED_TO_MEMORY;
  const body =
    message ??
    (voice.transcript || (checking ? t("Finishing…") : t("Start speaking")));
  const crossfade = reduceMotion
    ? { duration: 0 }
    : { duration: 0.34, ease: EASE };

  return (
    // Always the dark card, whatever the app theme, like the recording pill.
    <div
      data-theme="dark"
      className="flex h-full w-full items-end justify-center px-4 pb-3"
    >
      <motion.div
        className="flex w-full max-w-[420px] flex-col items-center gap-2"
        initial={
          reduceMotion
            ? false
            : { opacity: 0, y: 8, filter: "blur(6px)", scale: 0.98 }
        }
        animate={
          leaving
            ? { opacity: 0, y: 14, filter: "blur(8px)", scale: 0.97 }
            : {
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                scale: message ? SAVED_SCALE : 1,
              }
        }
        transition={
          reduceMotion
            ? { duration: 0 }
            : leaving
              ? { duration: 0.42, ease: EASE }
              : message
                ? { duration: 0.55, ease: EASE }
                : SPRING
        }
        onAnimationComplete={() => {
          if (!leavingRef.current || closedRef.current) return;
          closedRef.current = true;
          void window.collabute.dictation.discard("closed");
        }}
      >
        <div
          className={cn(
            "w-full overflow-hidden rounded-[22px] bg-card px-4 py-3 text-center text-foreground",
            CARD_SHADOW
          )}
          role="status"
          aria-live="polite"
        >
          <AnimatePresence mode="wait" initial={false}>
            {message ? (
              <motion.div
                key="notice"
                initial={
                  reduceMotion
                    ? false
                    : { opacity: 0, y: 8, filter: "blur(6px)" }
                }
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -8, filter: "blur(6px)" }
                }
                transition={crossfade}
              >
                <p
                  className={cn(
                    "text-caption font-medium",
                    saved ? "text-lavender" : "text-muted-foreground"
                  )}
                >
                  {caption}
                </p>
                {saved ? (
                  <p className="mt-1 flex items-center justify-center gap-2 text-small font-medium leading-snug">
                    <SavedCheck />
                    {body}
                  </p>
                ) : (
                  <p
                    dir="auto"
                    className="mt-1 line-clamp-3 text-small font-medium leading-snug"
                  >
                    {body}
                  </p>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="live"
                initial={
                  reduceMotion
                    ? false
                    : { opacity: 0, y: 8, filter: "blur(6px)" }
                }
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -8, filter: "blur(6px)" }
                }
                transition={crossfade}
              >
                <p
                  className={cn(
                    "text-caption font-medium",
                    checking ? "text-muted-foreground" : "text-lavender"
                  )}
                >
                  {caption}
                </p>
                <p
                  dir="auto"
                  className="mt-1 line-clamp-3 text-small font-medium leading-snug"
                >
                  {body}
                </p>
                {micSilent ? (
                  <p className="mt-1 text-caption text-destructive" role="alert">
                    {t("Your mic isn't picking up any sound")}
                    {micDevice ? ` · ${micDevice}` : ""}{" "}
                    <button
                      type="button"
                      className="ui-button ui-focus-target font-medium text-foreground underline underline-offset-2"
                      onClick={() => void changeMic()}
                    >
                      {t("Change mic")}
                    </button>
                  </p>
                ) : micMenu ? (
                  <div className="mt-2 flex flex-wrap justify-center gap-1">
                    {[{ deviceId: AUTO_MIC_ID, label: "" }, ...micMenu].map((device) => (
                      <button
                        key={device.deviceId}
                        type="button"
                        className={cn(
                          "ui-button ui-focus-target max-w-[180px] truncate rounded-full px-2.5 py-1 text-caption hover:bg-foreground/10",
                          (device.deviceId === AUTO_MIC_ID
                            ? voice.mic?.deviceId === null
                            : voice.mic?.deviceId === device.deviceId)
                            ? "bg-foreground/10 text-foreground"
                            : "text-muted-foreground"
                        )}
                        onClick={() => chooseMic(device)}
                      >
                        {device.label
                          ? micName(device.label)
                          : t("Automatic (system default)")}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-caption text-muted-foreground">
                    {finishHint}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {message ? null : (
            <motion.div
              key="controls"
              className={cn(
                "flex items-center gap-2 rounded-full bg-card px-3 py-2 text-foreground",
                CARD_SHADOW
              )}
              initial={false}
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 8, filter: "blur(6px)" }
              }
              transition={crossfade}
            >
              {mode === "dictate" && micDevice ? (
                <button
                  type="button"
                  className="ui-button ui-focus-target flex h-6 max-w-[140px] items-center gap-1 rounded-full px-2 text-caption text-foreground/80 hover:bg-foreground/10 hover:text-foreground"
                  title={t("Microphone")}
                  aria-label={t("Change microphone")}
                  aria-expanded={micMenu !== null}
                  onClick={() => void openMicMenu()}
                >
                  <HugeiconsIcon icon={Mic01Icon} className="h-3 w-3 shrink-0" />
                  <span className="truncate">{micDevice}</span>
                </button>
              ) : null}
              <Waveform levels={voice.levels} active={voice.isListening} />
              <button
                type="button"
                className="ui-button ui-focus-target flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background disabled:opacity-40"
                title={t("Finish")}
                aria-label={t("Finish dictation")}
                disabled={voice.isFinalizing || routing}
                onClick={() => {
                  void finish();
                }}
              >
                <HugeiconsIcon icon={StopIcon} className="h-3 w-3" />
              </button>
              <button
                type="button"
                className="ui-button ui-focus-target flex h-6 w-6 items-center justify-center rounded-full text-foreground/80 hover:bg-foreground/10 hover:text-foreground disabled:opacity-40"
                title={t("Discard")}
                aria-label={t("Discard dictation")}
                disabled={voice.isFinalizing || routing}
                onClick={() => {
                  voice.cancel();
                  void window.collabute.dictation.discard("cancelled");
                }}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="h-3 w-3" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/**
 * Runs an integration sign-in the voice agent asked for: the same browser
 * flow as a chat connect card, reported back to main when it ends.
 */
async function runVoiceConnect(command: {
  requestId: string;
  provider: string;
  name: string;
}): Promise<void> {
  const { requestId } = command;
  const provider = normalizeIntegrationProvider(command.provider);
  // CalDAV needs an app password that only Settings collects.
  if (!provider || provider === "caldav_calendar") {
    window.collabute.dictation.connectResult({
      requestId,
      status: "needs-settings",
    });
    return;
  }
  try {
    await connectIntegrationProvider(provider, command.name);
    window.collabute.dictation.connectResult({
      requestId,
      status: "connected",
    });
  } catch (error) {
    window.collabute.dictation.connectResult({
      requestId,
      status: "failed",
      error:
        error instanceof Error && error.message
          ? error.message
          : t("Couldn't connect {name}. Try again.", { name: command.name }),
    });
  }
}

function SavedCheck() {
  return (
    <span
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lavender text-accent-foreground"
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none">
        <path
          d="M3.5 8.3 6.4 11.2 12.5 4.9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Waveform({ levels, active }: { levels: number[]; active: boolean }) {
  const bars = 14;
  const step = Math.max(1, Math.floor(levels.length / bars));
  const samples = Array.from({ length: bars }, (_, index) => {
    return levels[Math.min(levels.length - 1, index * step)] ?? 0.16;
  });

  return (
    <div
      className="flex h-4 w-14 items-center justify-center gap-[3px]"
      aria-hidden="true"
    >
      {samples.map((level, index) => (
        <span
          key={index}
          className={cn(
            "w-[2px] rounded-full",
            active ? "bg-foreground" : "bg-foreground/35"
          )}
          style={{ height: `${Math.round(4 + level * 12)}px` }}
        />
      ))}
    </div>
  );
}

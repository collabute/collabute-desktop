import { useCallback, useEffect, useRef, useState } from "react";
import {
  canRecoverCompletedVoiceTranscript,
  isNoTranscriptError,
  isRecoverableStreamError,
  joinTranscript,
  prefetchVoiceTranscriptionSdk,
  speechLanguage,
  transcriptionLanguageOptions,
  VOICE_TRANSCRIPTION_SAMPLE_RATE,
  type VoiceTranscriptionTokenResponse,
} from "@renderer/features/chat/voice-transcription";
import { t } from "@renderer/lib/i18n";
import { isWindowsPlatform } from "@renderer/lib/platform";

import {
  createPcmChunker,
  pcmBytesFor,
} from "@renderer/features/chat/lib/pcm-chunker";
import { createTranscriptAccumulator } from "@renderer/features/chat/lib/transcript-accumulator";
import {
  STANDBY_ANSWER_MS,
  STANDBY_TEND_MS,
  standbyRetryAt,
  tendStandby,
  type StandbyHealth,
} from "@renderer/features/chat/lib/standby-stream";
import {
  micSwap,
  pickMic,
  sameMic,
  type DictationMic,
  type PickedMic,
} from "@shared/dictation-mic";
import {
  listMics,
  openRankedMic,
} from "@renderer/features/dictation/lib/mic-input";
import {
  createMicSilenceCheck,
  pcm16Level,
} from "@renderer/features/dictation/lib/mic-silence";

const LEVEL_COUNT = 46;
const FINAL_TRANSCRIPT_TIMEOUT_MS = 8_000;
const EMPTY_LEVELS = Array.from({ length: LEVEL_COUNT }, (_, index) => {
  return 0.16 + ((index * 7) % 5) * 0.035;
});
const PCM_WORKLET_NAME = "collabute-pcm-capture";
// Stream ~100 ms per frame; the worklet emits ~3 ms blocks.
const AUDIO_CHUNK_BYTES = pcmBytesFor(100, VOICE_TRANSCRIPTION_SAMPLE_RATE);
const LEAD_SILENCE_BYTES = pcmBytesFor(300, VOICE_TRANSCRIPTION_SAMPLE_RATE);
/** Fresh streams to open when the provider drops one mid-session. */
const MAX_STREAM_RECONNECTS = 2;
/** Streams the provider ends early (silence, its own limits) that are reopened in one turn. */
const MAX_EARLY_STREAM_ENDS = 20;

type SpeechLanguage = Awaited<ReturnType<typeof speechLanguage>>;

/**
 * One stream's audio. It opens with a moment of silence: without it the
 * model mishears the opening word ("Hey, can you" came back as "K. Can you").
 */
function openAudioInput(onCancel: () => void) {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(streamController) {
      controller = streamController;
      streamController.enqueue(new Uint8Array(LEAD_SILENCE_BYTES));
    },
    cancel: onCancel,
  });
  return { stream, controller };
}

type GatewayWebSocket = NonNullable<
  NonNullable<
    Parameters<typeof import("@ai-sdk/gateway").createGateway>[0]
  >["webSocket"]
>;

interface SocketWatch {
  closed: () => void;
  message: () => void;
}

/** A WebSocket that says when it hears from the service and when it closes. */
function watchedWebSocket(watch: SocketWatch): GatewayWebSocket {
  return class extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      this.addEventListener("message", watch.message);
      this.addEventListener("close", watch.closed);
    }
  } as unknown as GatewayWebSocket;
}

/** Opens a transcription socket for `audio`. */
async function connectTranscription(options: {
  setup: Promise<VoiceTranscriptionTokenResponse>;
  audio: ReadableStream<Uint8Array>;
  language: SpeechLanguage;
  signal: AbortSignal;
  watch?: SocketWatch;
}) {
  const [
    { token, model },
    [{ createGateway }, { experimental_streamTranscribe }],
  ] = await Promise.all([
    options.setup,
    Promise.all([import("@ai-sdk/gateway"), import("ai")]),
  ]);
  const webSocket = options.watch ? watchedWebSocket(options.watch) : undefined;
  return experimental_streamTranscribe({
    model: createGateway({ apiKey: token, webSocket }).transcription(model),
    audio: options.audio,
    inputAudioFormat: {
      type: "audio/pcm",
      rate: VOICE_TRANSCRIPTION_SAMPLE_RATE,
    },
    providerOptions: transcriptionLanguageOptions(options.language),
    abortSignal: options.signal,
  });
}

type TranscriptionStream = Awaited<ReturnType<typeof connectTranscription>>;

/** A stream connected ahead of the next turn, waiting for its audio. */
interface StandbyStream extends StandbyHealth {
  abortController: AbortController;
  controller: ReadableStreamDefaultController<Uint8Array>;
  stream: Promise<TranscriptionStream>;
  language: SpeechLanguage;
}

function isUsableStandby(
  standby: StandbyStream,
  language: SpeechLanguage
): boolean {
  return !standby.closed && standby.language === language;
}

const PCM_WORKLET_SOURCE = `
class CollabutePcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pending = new Float32Array(0);
    this.position = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input || input.length === 0) return true;

    const merged = new Float32Array(this.pending.length + input.length);
    merged.set(this.pending);
    merged.set(input, this.pending.length);

    const ratio = sampleRate / ${VOICE_TRANSCRIPTION_SAMPLE_RATE};
    const output = [];
    let position = this.position;

    while (position + ratio <= merged.length) {
      const start = Math.floor(position);
      const end = Math.max(start + 1, Math.floor(position + ratio));
      let sum = 0;
      let count = 0;

      for (let index = start; index < end && index < merged.length; index += 1) {
        sum += merged[index];
        count += 1;
      }

      const sample = Math.max(-1, Math.min(1, count ? sum / count : 0));
      output.push(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
      position += ratio;
    }

    const consumed = Math.floor(position);
    this.position = position - consumed;
    this.pending = merged.slice(consumed);

    if (output.length > 0) {
      const pcm = Int16Array.from(output);
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }

    return true;
  }
}

registerProcessor("${PCM_WORKLET_NAME}", CollabutePcmCaptureProcessor);
`;

type AudioContextConstructor = new (
  contextOptions?: AudioContextOptions
) => AudioContext;

interface AudioCaptureGraph {
  analyser: AnalyserNode;
  context: AudioContext;
  processor: AudioWorkletNode;
  silentGain: GainNode;
  source: MediaStreamAudioSourceNode;
}

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (
      window as typeof window & {
        webkitAudioContext?: AudioContextConstructor;
      }
    ).webkitAudioContext
  );
}

/**
 * The gateway can reject with a plain object ({ type, message, code })
 * instead of an Error. Turn it into one so the user sees the real reason.
 */
function toVoiceError(error: unknown): unknown {
  if (error instanceof Error || error instanceof DOMException) return error;
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const nested =
      record.error && typeof record.error === "object"
        ? (record.error as Record<string, unknown>)
        : null;
    const message =
      (typeof record.message === "string" && record.message) ||
      (nested && typeof nested.message === "string" && nested.message) ||
      (typeof record.code === "string" && record.code) ||
      JSON.stringify(error);
    return new Error(message);
  }
  return typeof error === "string" ? new Error(error) : error;
}

function describeVoiceError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function getVoiceErrorMessage(rawError: unknown): string {
  const error = toVoiceError(rawError);
  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "PermissionDeniedError"
    ) {
      return isWindowsPlatform()
        ? t(
            "Windows is blocking the microphone. Turn it on in Settings › Privacy & security › Microphone."
          )
        : t("Microphone permission is required for voice input.");
    }
    if (error.name === "NotFoundError") {
      return t("No microphone was found.");
    }
  }

  if (error instanceof Error) {
    if (error.name === "AbortError") return "";
    if (
      error.message === "AUTHENTICATION_REQUIRED" ||
      error.message === "UNAUTHORIZED"
    ) {
      return t("Sign in again to use voice input.");
    }
    if (error.message === "AUDIO_WORKLET_CSP_BLOCKED") {
      return t(
        "Voice input was blocked by security settings. Restart the app and try again."
      );
    }
    if (
      error.message.includes("VOICE_TRANSCRIPTION_UNAVAILABLE") ||
      error.message.includes("temporarily unavailable")
    ) {
      return t("AI voice transcription is temporarily unavailable.");
    }
    if (
      error.message.includes("transcription stream closed") ||
      error.message.includes("WebSocket is already in CLOSING or CLOSED state")
    ) {
      return t(
        "Voice transcription dropped before it finished. Please try again."
      );
    }
    if (
      error.message.includes("Failed to fetch") ||
      error.message.includes("NetworkError") ||
      error.message.includes("LOAD_FAILED") ||
      error.message.includes(
        "Connection error on AI Gateway transcription stream"
      )
    ) {
      return t(
        "The voice service rejected the transcription session. Try again."
      );
    }
    // Surface gateway / SDK errors instead of a useless generic.
    if (error.message && error.message !== "Error") {
      const trimmed = error.message.trim();
      if (trimmed.length > 0 && trimmed.length < 180) {
        return trimmed;
      }
    }
  }

  return t("AI voice transcription could not start. Please try again.");
}

async function fetchTranscriptionToken(
  signal: AbortSignal,
  spare = true
): Promise<VoiceTranscriptionTokenResponse> {
  if (signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const tokenPromise = window.collabute.speechInput.getVoiceToken(
    spare ? undefined : { spare: false }
  );
  const abortPromise = new Promise<never>((_, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });

  return Promise.race([tokenPromise, abortPromise]);
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    void promise.then((value) => {
      window.clearTimeout(timer);
      resolve(value);
    });
  });
}

/** Flow dictation: the user's mic ranking, followed through unplugs. */
export interface VoiceMicOptions {
  mics: DictationMic[];
  /** No usable mic is left mid-dictation: finish with what was heard. */
  onMicLost: () => void;
  /** Every block of captured audio (s16le, mono, 24 kHz), kept for the take. */
  onAudio?: (pcm: Uint8Array) => void;
  /**
   * Record the mic and levels only. Flow transcribes the finished take;
   * the live transcription socket stays for chat and Obvee.
   */
  captureOnly?: boolean;
}

export function useComposerVoice() {
  const [isSupported, setIsSupported] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [transcript, setTranscript] = useState("");
  /** The locked-in words only, without the still-changing partial tail. */
  const [settledTranscript, setSettledTranscript] = useState("");
  const [levels, setLevels] = useState(EMPTY_LEVELS);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const graphRef = useRef<AudioCaptureGraph | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioControllerRef =
    useRef<ReadableStreamDefaultController<Uint8Array> | null>(null);
  const audioChunkerRef = useRef(createPcmChunker(AUDIO_CHUNK_BYTES));
  const abortControllerRef = useRef<AbortController | null>(null);
  const transcriptionTaskRef = useRef<Promise<string> | null>(null);
  const transcriptRef = useRef("");
  const lastLevelFrameRef = useRef(0);
  const isStartingRef = useRef(false);
  const completionRequestedRef = useRef(false);
  /** The provider dropped this turn's stream at least once. */
  const streamDroppedRef = useRef(false);
  /** This take's transcription broke (or timed out) instead of finishing. */
  const failedRef = useRef(false);
  /** The mic in use, and the near-silence check on its first audio. */
  const [mic, setMic] = useState<PickedMic | null>(null);
  const [micSilent, setMicSilent] = useState(false);
  const micOptionsRef = useRef<VoiceMicOptions | null>(null);
  const micRef = useRef<PickedMic | null>(null);
  const silenceRef = useRef(createMicSilenceCheck());
  const swappingRef = useRef(false);
  /** The overlay picked a mic since the last swap started. */
  const micsChangedRef = useRef(false);
  const standbyRef = useRef<StandbyStream | null>(null);
  /** The turn's audio so far, kept until its standby stream has answered. */
  const replayRef = useRef<Uint8Array[] | null>(null);
  /** Decides now whether the turn's standby stream is alive. */
  const verifyStandbyRef = useRef<(() => void) | null>(null);
  const preparingRef = useRef(false);
  const standbyRetryAtRef = useRef(0);
  /** Standby streams in a row that died on their own. */
  const standbyFailuresRef = useRef(0);
  /** When a standby stream was last asked for. */
  const standbyWantedAtRef = useRef(0);
  const unmountedRef = useRef(false);
  /** This turn records locally and is transcribed after the user stops. */
  const captureOnlyRef = useRef(false);

  const stopAudioCapture = useCallback(() => {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    const graph = graphRef.current;
    graphRef.current = null;
    if (graph) {
      graph.processor.port.onmessage = null;
      graph.source.disconnect();
      graph.analyser.disconnect();
      graph.processor.disconnect();
      graph.silentGain.disconnect();
      if (graph.context.state !== "closed") {
        void graph.context.close();
      }
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setLevels(EMPTY_LEVELS);
  }, []);

  const closeAudioInput = useCallback(() => {
    const controller = audioControllerRef.current;
    audioControllerRef.current = null;
    const tail = audioChunkerRef.current.flush();
    if (tail) replayRef.current?.push(tail);
    if (!controller) return;
    try {
      if (tail) controller.enqueue(tail);
      controller.close();
    } catch {
      // The Gateway may already have cancelled the readable stream.
    }
  }, []);

  const abortActiveSession = useCallback(() => {
    captureOnlyRef.current = false;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    completionRequestedRef.current = false;
    replayRef.current = null;
    verifyStandbyRef.current = null;
    closeAudioInput();
    stopAudioCapture();
    transcriptionTaskRef.current = null;
  }, [closeAudioInput, stopAudioCapture]);

  const startLevelMeter = useCallback((analyser: AnalyserNode) => {
    const samples = new Uint8Array(analyser.fftSize);

    const update = (timestamp: number) => {
      animationFrameRef.current = window.requestAnimationFrame(update);
      if (timestamp - lastLevelFrameRef.current < 42) return;
      lastLevelFrameRef.current = timestamp;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / samples.length);
      const nextLevel = Math.min(1, Math.max(0.14, rms * 5.4));
      setLevels((current) => [...current.slice(1), nextLevel]);
    };

    animationFrameRef.current = window.requestAnimationFrame(update);
  }, []);

  const startAudioCapture = useCallback(
    async (stream: MediaStream) => {
      const AudioContextClass = getAudioContextConstructor();
      if (!AudioContextClass || typeof AudioWorkletNode === "undefined") {
        throw new Error("AUDIO_WORKLET_UNSUPPORTED");
      }

      const context = new AudioContextClass();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      const moduleUrl = URL.createObjectURL(
        new Blob([PCM_WORKLET_SOURCE], { type: "text/javascript" })
      );

      try {
        await context.audioWorklet.addModule(moduleUrl);
      } catch (workletError) {
        if (context.state !== "closed") void context.close();
        throw new Error(
          workletError instanceof Error &&
            /Content Security Policy|CSP|violates/i.test(workletError.message)
            ? "AUDIO_WORKLET_CSP_BLOCKED"
            : "AUDIO_WORKLET_UNSUPPORTED"
        );
      } finally {
        URL.revokeObjectURL(moduleUrl);
      }

      let processor: AudioWorkletNode;
      try {
        processor = new AudioWorkletNode(context, PCM_WORKLET_NAME, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
        });
      } catch (nodeError) {
        if (context.state !== "closed") void context.close();
        throw nodeError;
      }
      const silentGain = context.createGain();
      silentGain.gain.value = 0;
      processor.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        const bytes = new Uint8Array(event.data);
        micOptionsRef.current?.onAudio?.(bytes);
        if (micOptionsRef.current) {
          const heard = silenceRef.current.push(
            pcm16Level(bytes),
            (bytes.length / 2 / VOICE_TRANSCRIPTION_SAMPLE_RATE) * 1000
          );
          if (heard) setMicSilent(heard === "silent");
        }
        const controller = audioControllerRef.current;
        if (!controller) return;
        const chunk = audioChunkerRef.current.push(bytes);
        if (!chunk) return;
        replayRef.current?.push(chunk);
        try {
          controller.enqueue(chunk);
        } catch {
          // The service closed the stream; stop sending into it.
          audioControllerRef.current = null;
          audioChunkerRef.current.clear();
        }
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(context.destination);
      graphRef.current = {
        analyser,
        context,
        processor,
        silentGain,
        source,
      };
      await context.resume();
      startLevelMeter(analyser);
    },
    [startLevelMeter]
  );

  const adoptMic = useCallback(
    (stream: MediaStream, picked: PickedMic | null, rearm = true) => {
      micRef.current = picked;
      setMic(picked);
      // A mic the user picked isn't checked again; sound on it still clears a warning.
      if (rearm) {
        silenceRef.current.reset();
        setMicSilent(false);
      }
      // Unplugged, lid closed, undocked: the next ranked mic takes over.
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (streamRef.current === stream) void checkMicRef.current();
      });
    },
    []
  );

  /**
   * Moves the dictation to the highest-ranked mic left (skipping `skip`).
   * The transcription stream stays open, so nothing heard is lost.
   */
  const replaceMic = useCallback(
    async (controller: AbortController, skip: PickedMic[], picked = false) => {
      const options = micOptionsRef.current;
      if (!options) return;
      const live = () =>
        !controller.signal.aborted &&
        abortControllerRef.current === controller &&
        !completionRequestedRef.current;
      const opened = await openRankedMic(options.mics, skip).catch(() => null);
      if (!live()) {
        opened?.stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (!opened) return options.onMicLost();
      stopAudioCapture();
      streamRef.current = opened.stream;
      try {
        await startAudioCapture(opened.stream);
      } catch {
        return options.onMicLost();
      }
      if (!live()) {
        if (streamRef.current === opened.stream) stopAudioCapture();
        else opened.stream.getTracks().forEach((track) => track.stop());
        return;
      }
      adoptMic(opened.stream, opened.mic, !picked);
    },
    [adoptMic, startAudioCapture, stopAudioCapture]
  );

  const checkMic = useCallback(async () => {
    const options = micOptionsRef.current;
    const controller = abortControllerRef.current;
    if (!options || !controller || swappingRef.current) return;
    swappingRef.current = true;
    try {
      const inUse = micRef.current ?? { deviceId: null, label: "" };
      const decision = micSwap({
        inUse,
        trackLive:
          streamRef.current?.getAudioTracks()[0]?.readyState === "live",
        devices: await listMics(),
        ranking: options.mics,
      });
      if (decision.kind === "finish") options.onMicLost();
      else if (decision.kind === "switch")
        await replaceMic(controller, [inUse]);
    } finally {
      swappingRef.current = false;
      if (micsChangedRef.current) void settleMicsRef.current();
    }
  }, [replaceMic]);
  const checkMicRef = useRef(checkMic);
  checkMicRef.current = checkMic;

  /**
   * Moves the dictation to the first mic of a ranking picked on the overlay.
   * A pick made during a swap runs once that swap settles.
   */
  const settleMics = useCallback(async () => {
    const controller = abortControllerRef.current;
    if (!controller || swappingRef.current) return;
    swappingRef.current = true;
    try {
      while (
        micsChangedRef.current &&
        abortControllerRef.current === controller
      ) {
        micsChangedRef.current = false;
        const options = micOptionsRef.current;
        if (!options) break;
        const target = pickMic(options.mics, await listMics());
        const current = micRef.current;
        const active =
          target &&
          current &&
          sameMic(
            { deviceId: current.deviceId ?? "", label: current.label },
            target
          );
        if (!active) await replaceMic(controller, [], true);
      }
    } finally {
      swappingRef.current = false;
    }
  }, [replaceMic]);
  const settleMicsRef = useRef(settleMics);
  settleMicsRef.current = settleMics;

  const setMics = useCallback(
    (mics: DictationMic[]) => {
      const options = micOptionsRef.current;
      if (!options) return;
      micOptionsRef.current = { ...options, mics };
      micsChangedRef.current = true;
      void settleMics();
    },
    [settleMics]
  );

  useEffect(() => {
    const devices = navigator.mediaDevices;
    if (!isListening || !devices?.addEventListener) return;
    const onChange = () => void checkMicRef.current();
    devices.addEventListener("devicechange", onChange);
    return () => devices.removeEventListener("devicechange", onChange);
  }, [isListening]);

  /**
   * Connects the next turn's stream ahead of it. The gateway takes about two
   * seconds to connect; with a stream already open, the first words show
   * under a second after they are said. Safe to call often: it only opens a
   * stream when none is ready.
   */
  /** A held standby stream closed or went silent: the next one waits. */
  const standbyDied = useCallback((standby: StandbyStream) => {
    standbyFailuresRef.current += 1;
    standbyRetryAtRef.current = Math.max(
      standbyRetryAtRef.current,
      standbyRetryAt(standby.openedAt, standbyFailuresRef.current)
    );
  }, []);

  const prepare = useCallback(
    async (asked = true) => {
      if (asked) standbyWantedAtRef.current = Date.now();
      if (
        preparingRef.current ||
        abortControllerRef.current ||
        isStartingRef.current ||
        Date.now() < standbyRetryAtRef.current
      ) {
        return;
      }
      preparingRef.current = true;
      try {
        const language = await speechLanguage();
        if (
          unmountedRef.current ||
          abortControllerRef.current ||
          isStartingRef.current
        ) {
          return;
        }
        const current = standbyRef.current;
        if (current && isUsableStandby(current, language)) return;
        standbyRef.current = null;
        current?.abortController.abort();
        const abortController = new AbortController();
        const now = Date.now();
        const standby = {
          abortController,
          language,
          openedAt: now,
          fedAt: now,
          heardAt: 0,
          closed: false,
        } as StandbyStream;
        const closed = () => {
          if (standby.closed) return;
          standby.closed = true;
          if (standbyRef.current === standby) standbyDied(standby);
        };
        const input = openAudioInput(closed);
        standby.controller = input.controller;
        standby.stream = connectTranscription({
          // The standby is the spare: main needn't mint another after it.
          setup: fetchTranscriptionToken(abortController.signal, false),
          audio: input.stream,
          language,
          signal: abortController.signal,
          watch: {
            closed,
            message: () => {
              standby.heardAt = Date.now();
            },
          },
        });
        standbyRef.current = standby;
        standby.stream.catch(closed);
      } finally {
        preparingRef.current = false;
      }
    },
    [standbyDied]
  );

  // Keeps the standby stream usable while the user is around: silence stops
  // the gateway closing it, and the answer to that silence shows it is alive.
  // A dead one (sleep, a dropped connection) is replaced before a turn needs it.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const standby = standbyRef.current;
      const now = Date.now();
      const care = tendStandby(standby, standbyWantedAtRef.current, now);
      if (care === "open") void prepare(false);
      if (!standby || care === "leave" || care === "open") return;
      if (care === "feed") {
        try {
          standby.controller.enqueue(new Uint8Array(LEAD_SILENCE_BYTES));
          standby.fedAt = now;
          return;
        } catch {
          // Closed under us: replaced like any other dead one.
        }
      }
      // A closed one was counted as it closed; a silent or unfeedable one wasn't.
      if (care !== "drop" && !standby.closed) standbyDied(standby);
      standbyRef.current = null;
      standby.abortController.abort();
      if (care !== "drop") void prepare(false);
    }, STANDBY_TEND_MS);
    return () => window.clearInterval(timer);
  }, [prepare, standbyDied]);

  const start = useCallback(
    async (micOptions?: VoiceMicOptions) => {
      if (isStartingRef.current || isListening) return false;

      isStartingRef.current = true;
      setIsStarting(true);
      setError(null);
      if (
        !navigator.mediaDevices ||
        !getAudioContextConstructor() ||
        typeof AudioWorkletNode === "undefined"
      ) {
        setError(
          t("Live AI voice input is not supported in this environment.")
        );
        isStartingRef.current = false;
        setIsStarting(false);
        return false;
      }

      abortActiveSession();
      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      const language = await speechLanguage();
      // A cancel can land while the language is read.
      if (abortControllerRef.current !== abortController) {
        isStartingRef.current = false;
        setIsStarting(false);
        return false;
      }
      transcriptRef.current = "";
      completionRequestedRef.current = false;
      streamDroppedRef.current = false;
      failedRef.current = false;
      setTranscript("");
      setSettledTranscript("");
      setIsFinalizing(false);
      // The user is dictating: a standby that kept failing gets another try.
      standbyFailuresRef.current = 0;
      standbyRetryAtRef.current = 0;
      const held = standbyRef.current;
      standbyRef.current = null;
      const captureOnly = micOptions?.captureOnly === true;
      captureOnlyRef.current = captureOnly;
      const standby =
        !captureOnly && held && isUsableStandby(held, language) ? held : null;
      if (!standby) held?.abortController.abort();
      abortController.signal.addEventListener("abort", () =>
        standby?.abortController.abort()
      );

      micOptionsRef.current = micOptions ?? null;
      micsChangedRef.current = false;

      if (micOptions?.captureOnly) {
        try {
          const opened = await openRankedMic(micOptions.mics);
          if (
            abortController.signal.aborted ||
            abortControllerRef.current !== abortController
          ) {
            opened.stream.getTracks().forEach((track) => track.stop());
            return false;
          }
          streamRef.current = opened.stream;
          await startAudioCapture(opened.stream);
          if (
            abortController.signal.aborted ||
            abortControllerRef.current !== abortController
          ) {
            abortActiveSession();
            return false;
          }
          adoptMic(opened.stream, opened.mic);
          setIsListening(true);
          return true;
        } catch (voiceError) {
          console.error("[voice-transcription] start failed:", voiceError);
          if (abortControllerRef.current === abortController) {
            abortActiveSession();
            setIsListening(false);
            setError(getVoiceErrorMessage(voiceError));
          }
          return false;
        } finally {
          isStartingRef.current = false;
          setIsStarting(false);
        }
      }

      // The capture feeds whichever stream is current, so a reconnect only
      // needs a new one; audio buffers in it until transcription catches up.
      const openAudio = () => {
        const input = openAudioInput(() => {
          if (audioControllerRef.current !== input.controller) return;
          audioControllerRef.current = null;
          audioChunkerRef.current.clear();
        });
        audioChunkerRef.current.clear();
        audioControllerRef.current = input.controller;
        return input.stream;
      };
      const connect = () =>
        connectTranscription({
          setup: fetchTranscriptionToken(abortController.signal),
          audio: openAudio(),
          language,
          signal: abortController.signal,
        });
      // The socket takes about two seconds to connect. A standby stream is
      // connected already; without one, connecting starts now, while the mic
      // opens, and the audio buffers until it is through.
      let transcription: Promise<TranscriptionStream>;
      if (standby) {
        audioChunkerRef.current.clear();
        audioControllerRef.current = standby.controller;
        transcription = standby.stream;
      } else {
        transcription = connect();
      }
      transcription.catch(() => {});
      // A standby can die without its socket saying so (sleep, a router
      // dropping the idle connection). It is sent a moment of silence as the
      // turn starts, and the service answers audio within a second, so one that
      // stays silent is dead: the turn carries on in a fresh stream, from its
      // first word. Decided once, and only while this turn is the live one.
      const askedAt = Date.now();
      const verifyStandby = () => {
        if (verifyStandbyRef.current !== verifyStandby) return;
        verifyStandbyRef.current = null;
        const replay = replayRef.current;
        replayRef.current = null;
        if (
          !standby ||
          !replay ||
          abortControllerRef.current !== abortController ||
          standby.heardAt >= askedAt
        ) {
          return;
        }
        console.warn(
          "[voice-transcription] the standby stream didn't answer; opening a fresh one"
        );
        const tail = audioChunkerRef.current.flush();
        if (tail) replay.push(tail);
        transcription = connect();
        transcription.catch(() => {});
        for (const chunk of replay) audioControllerRef.current?.enqueue(chunk);
        // The user already finished: the replacement has the whole turn.
        if (completionRequestedRef.current) closeAudioInput();
        standby.abortController.abort();
      };
      if (standby) {
        replayRef.current = [];
        verifyStandbyRef.current = verifyStandby;
        try {
          standby.controller.enqueue(new Uint8Array(LEAD_SILENCE_BYTES));
        } catch {
          // Closed under us: it won't answer, and the check replaces it.
        }
        // One that has yet to answer at all may still be connecting.
        window.setTimeout(
          verifyStandby,
          standby.heardAt ? STANDBY_ANSWER_MS : 2 * STANDBY_ANSWER_MS
        );
      }
      try {
        const opened = micOptions
          ? await openRankedMic(micOptions.mics)
          : {
              stream: await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  channelCount: 1,
                },
                video: false,
              }),
              mic: null,
            };
        const stream = opened.stream;

        if (
          abortController.signal.aborted ||
          abortControllerRef.current !== abortController
        ) {
          stream.getTracks().forEach((track) => track.stop());
          return false;
        }

        streamRef.current = stream;
        await startAudioCapture(stream);
        if (
          abortController.signal.aborted ||
          abortControllerRef.current !== abortController
        ) {
          abortActiveSession();
          return false;
        }

        if (micOptions) adoptMic(stream, opened.mic);
        setIsListening(true);
        const transcriptionTask = (async () => {
          // Words from streams that dropped; a reconnect carries on after them.
          let heardBefore = "";
          let reconnects = 0;
          let earlyEnds = 0;
          /** Text arrived again after the latest reconnect. */
          let backAfterReconnect = false;
          // How a turn with a dropped stream ended, for the logs: counts only,
          // never the words. (Warnings reach main.log; plain logs don't.)
          const logReconnectOutcome = (how: string, chars: number) => {
            if (reconnects === 0) return;
            console.warn(
              `[voice-transcription] after ${reconnects} reconnect(s) the turn ${how} with ${chars} chars${
                backAfterReconnect ? "" : "; no text came after the reconnect"
              }`
            );
          };
          const stillListening = () =>
            !abortController.signal.aborted &&
            abortControllerRef.current === abortController &&
            !completionRequestedRef.current;
          // A new stream for the rest of the turn; the capture switches to it.
          const reopen = () => {
            const previous = audioControllerRef.current;
            transcription = connect();
            transcription.catch(() => {});
            try {
              previous?.close();
            } catch {
              // Already closed by the ended stream.
            }
          };
          // A stream that ends settles the standby check at once. If the
          // standby was cut loose as dead, its replacement has the turn's audio
          // again, so the loop moves to it instead of reconnecting beside it.
          const replaced = (ended: Promise<TranscriptionStream>) => {
            if (verifyStandbyRef.current === verifyStandby) verifyStandby();
            return transcription !== ended;
          };
          try {
            for (;;) {
              const accumulator = createTranscriptAccumulator();
              const awaited = transcription;
              try {
                const result = await awaited;

                for await (const part of result.fullStream) {
                  if (part.type === "error") throw part.error;
                  if (
                    part.type !== "transcript-delta" &&
                    part.type !== "transcript-partial" &&
                    part.type !== "transcript-final"
                  ) {
                    continue;
                  }
                  if (reconnects > 0 && !backAfterReconnect) {
                    backAfterReconnect = true;
                    console.warn(
                      `[voice-transcription] reconnect ${reconnects} worked: text is coming in again`
                    );
                  }
                  const liveText = joinTranscript(
                    heardBefore,
                    accumulator.push(part)
                  );
                  transcriptRef.current = liveText;
                  setTranscript(liveText);
                  setSettledTranscript(
                    joinTranscript(heardBefore, accumulator.settledText())
                  );
                }

                // The provider can end a stream on its own, with or without a
                // final text. Before the user finishes, that isn't the end of
                // their turn: keep what was heard and carry on in a new stream.
                const streamText =
                  (
                    await Promise.resolve(result.text).catch(
                      (error: unknown) => {
                        if (isNoTranscriptError(error)) return "";
                        throw error;
                      }
                    )
                  ).trim() || accumulator.text().trim();
                if (replaced(awaited)) continue;
                if (stillListening() && earlyEnds < MAX_EARLY_STREAM_ENDS) {
                  earlyEnds += 1;
                  heardBefore = joinTranscript(heardBefore, streamText);
                  reopen();
                  continue;
                }
                const finalText = joinTranscript(heardBefore, streamText);
                logReconnectOutcome("finished", finalText.trim().length);
                transcriptRef.current = finalText;
                setTranscript(finalText);
                setSettledTranscript(finalText);
                return finalText;
              } catch (streamError) {
                if (replaced(awaited)) continue;
                heardBefore = joinTranscript(heardBefore, accumulator.text());
                if (!stillListening()) {
                  // Finished with nothing (more) said: not an error.
                  if (isNoTranscriptError(streamError)) {
                    logReconnectOutcome("finished", heardBefore.trim().length);
                    return heardBefore;
                  }
                  throw streamError;
                }
                if (
                  isNoTranscriptError(streamError) &&
                  earlyEnds < MAX_EARLY_STREAM_ENDS
                ) {
                  earlyEnds += 1;
                  reopen();
                  continue;
                }
                if (
                  reconnects >= MAX_STREAM_RECONNECTS ||
                  !isRecoverableStreamError(streamError)
                ) {
                  throw streamError;
                }
                // The provider dropped the stream mid-sentence. Keep what was
                // heard and carry on in a fresh one instead of losing it all.
                reconnects += 1;
                streamDroppedRef.current = true;
                backAfterReconnect = false;
                console.warn(
                  "[voice-transcription] stream dropped, reconnecting:",
                  describeVoiceError(streamError)
                );
                reopen();
              }
            }
          } catch (transcriptionError) {
            if (!abortController.signal.aborted) {
              console.error(
                "[voice-transcription] stream failed:",
                describeVoiceError(transcriptionError)
              );
              logReconnectOutcome(
                "failed",
                transcriptRef.current.trim().length
              );
            }
            const capturedTranscript = transcriptRef.current.trim();
            if (
              !abortController.signal.aborted &&
              abortControllerRef.current === abortController
            ) {
              if (
                canRecoverCompletedVoiceTranscript({
                  completionRequested: completionRequestedRef.current,
                  error: transcriptionError,
                  transcript: capturedTranscript,
                })
              ) {
                setTranscript(capturedTranscript);
                setError(null);
              } else {
                failedRef.current = true;
                setError(getVoiceErrorMessage(transcriptionError));
              }
            }
            return capturedTranscript;
          } finally {
            if (abortControllerRef.current === abortController) {
              abortControllerRef.current = null;
              completionRequestedRef.current = false;
              closeAudioInput();
              stopAudioCapture();
              transcriptionTaskRef.current = null;
              setIsFinalizing(false);
              setIsListening(false);
              setMicSilent(false);
            }
          }
        })();
        transcriptionTaskRef.current = transcriptionTask;

        return true;
      } catch (voiceError) {
        console.error("[voice-transcription] start failed:", voiceError);
        if (abortControllerRef.current === abortController) {
          abortActiveSession();
          setIsListening(false);
          setError(getVoiceErrorMessage(voiceError));
        }
        return false;
      } finally {
        isStartingRef.current = false;
        setIsStarting(false);
      }
    },
    [
      abortActiveSession,
      adoptMic,
      closeAudioInput,
      isListening,
      startAudioCapture,
      stopAudioCapture,
    ]
  );

  const stop = useCallback(async () => {
    if (!isListening) return transcriptRef.current.trim();
    if (captureOnlyRef.current) {
      captureOnlyRef.current = false;
      abortControllerRef.current = null;
      stopAudioCapture();
      setIsListening(false);
      setMicSilent(false);
      return "";
    }
    completionRequestedRef.current = true;
    setIsFinalizing(true);
    closeAudioInput();
    stopAudioCapture();

    const task = transcriptionTaskRef.current;
    const finalText = task
      ? await withTimeout(task, FINAL_TRANSCRIPT_TIMEOUT_MS)
      : transcriptRef.current;
    if (finalText === null) {
      failedRef.current = true;
      abortControllerRef.current?.abort();
      setError(
        t("The final transcript took too long. Your captured draft was kept.")
      );
    }

    abortControllerRef.current = null;
    completionRequestedRef.current = false;
    transcriptionTaskRef.current = null;
    setIsFinalizing(false);
    setIsListening(false);
    setMicSilent(false);
    return (finalText ?? transcriptRef.current).trim();
  }, [closeAudioInput, isListening, stopAudioCapture]);

  const cancel = useCallback(() => {
    abortActiveSession();
    transcriptRef.current = "";
    setTranscript("");
    setSettledTranscript("");
    setIsFinalizing(false);
    setIsListening(false);
    setMicSilent(false);
  }, [abortActiveSession]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  /** Whether the provider dropped the current (or last) turn's stream. */
  const streamDropped = useCallback(() => streamDroppedRef.current, []);
  const failed = useCallback(() => failedRef.current, []);

  useEffect(() => {
    setIsSupported(
      Boolean(
        navigator.mediaDevices &&
        getAudioContextConstructor() &&
        typeof AudioWorkletNode !== "undefined"
      )
    );
    prefetchVoiceTranscriptionSdk();
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      abortActiveSession();
      standbyRef.current?.abortController.abort();
      standbyRef.current = null;
    };
  }, [abortActiveSession]);

  return {
    isSupported,
    isStarting,
    isListening,
    isFinalizing,
    transcript,
    settledTranscript,
    levels,
    error,
    mic,
    micSilent,
    prepare,
    start,
    stop,
    cancel,
    clearError,
    streamDropped,
    setMics,
    failed,
  };
}

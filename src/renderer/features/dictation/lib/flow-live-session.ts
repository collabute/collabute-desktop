import { LineStarts } from "@shared/line-starts";
import {
  FLOW_LIVE_INPUT_RATE,
  FLOW_LIVE_OUTPUT_RATE,
  FLOW_LIVE_TOOLS,
  type FlowLiveEvent,
} from "@shared/flow-live";
import { SpeechPlayer } from "./speech-player";
import { VOICE_LEVEL_THRESHOLD } from "./end-of-turn";
import { BargeInDetector } from "./barge-in-detector";

/** Mic audio goes out in 40ms frames: small enough to feel instant. */
const FRAME_MS = 40;
const FRAME_BYTES = (FLOW_LIVE_INPUT_RATE * 2 * FRAME_MS) / 1000;
/** Audio held while the socket connects, so the first words aren't lost. */
const MAX_QUEUED_FRAMES = Math.round(8_000 / FRAME_MS);
/** Mic audio kept while Flow talks, sent when the user cuts in. */
const PRE_ROLL_FRAMES = Math.round(600 / FRAME_MS);
/** Nobody has said anything since the double-tap: close quietly. */
const OPEN_WINDOW_MS = 12_000;
/** After a reply, the user has this long to think and answer. */
const FOLLOW_UP_WINDOW_MS = 30_000;
/** A goodbye that never plays still ends the call. */
const GOODBYE_GRACE_MS = 4_000;
/** Flow's agent working this long gets a soft tick, so the quiet isn't dead air. */
const THINKING_TICK_AFTER_MS = 1_500;
const THINKING_TICK_EVERY_MS = 1_400;
/** Through speakers the mic hears the tick; the model gets silence meanwhile. */
const THINKING_TICK_MUTE_MS = 220;
/** Mic delay and the frame being filled: the tick's tail arrives this much later. */
const THINKING_TICK_INPUT_MARGIN_MS = FRAME_MS + 60;

const WORKLET_NAME = "flow-live-capture";
const WORKLET_SOURCE = `
class FlowLiveCapture extends AudioWorkletProcessor {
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
    const ratio = sampleRate / ${FLOW_LIVE_INPUT_RATE};
    const out = [];
    let position = this.position;
    while (position + ratio <= merged.length) {
      const start = Math.floor(position);
      const end = Math.max(start + 1, Math.floor(position + ratio));
      let sum = 0;
      let count = 0;
      for (let i = start; i < end && i < merged.length; i += 1) {
        sum += merged[i];
        count += 1;
      }
      const sample = Math.max(-1, Math.min(1, count ? sum / count : 0));
      out.push(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
      position += ratio;
    }
    const consumed = Math.floor(position);
    this.position = position - consumed;
    this.pending = merged.slice(consumed);
    if (out.length > 0) {
      const pcm = Int16Array.from(out);
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", FlowLiveCapture);
`;

type ServerEvent = { type: string; [key: string]: unknown };

/** The conversation item a speech or transcript event belongs to, when the server says. */
function itemIdOf(event: ServerEvent): string {
  const id = event.itemId ?? event.item_id;
  return typeof id === "string" ? id : "";
}

export interface FlowLiveSessionOptions {
  instructions: string;
  headphones: boolean;
  onEvent: (event: FlowLiveEvent) => void;
  /** Loudness for the notch orb: the user while they talk, Flow while it does. */
  onLevel: (level: number) => void;
}

/**
 * One spoken conversation with Flow over a realtime model. The model hears
 * the mic and talks back; Flow's own agent does the work through tools.
 *
 * Talking over Flow stops it at once, here, without waiting for the model:
 * through speakers, Flow's echo is kept from the model (it would cut itself
 * off) until the user is clearly louder than it.
 */
export class FlowLiveSession {
  private socket: WebSocket | null = null;
  private socketReady = false;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private readonly player: SpeechPlayer;
  private closed = false;
  /** Frames waiting for the socket. */
  private queued: Uint8Array[] = [];
  /** Recent mic frames while Flow talks (sent if the user cuts in). */
  private preRoll: Uint8Array[] = [];
  private frame = new Uint8Array(FRAME_BYTES);
  private frameFill = 0;
  /** Talking over Flow: decided here, before the model notices. */
  private readonly bargeInDetector: BargeInDetector;
  /** Per reply, for tuning: loudest mic frame while Flow talked. */
  private peakWhileTalking = 0;
  /** A reply the user talked over: the rest of its audio is dropped. */
  private droppedResponse: string | null = null;
  private currentResponse: string | null = null;
  private userText = "";
  private flowText = "";
  private lastActivityAt = Date.now();
  private heardUser = false;
  private toolsRunning = 0;
  private endAfterSpeech = false;
  private idleTimer = 0;
  /** When the model last heard the user stop talking, for the timing lines. */
  private speechStoppedAt = 0;
  /** When the line the user is saying started: approvals only count lines after a question. */
  private readonly lineStarts = new LineStarts();
  /** This turn's first words (often a filler like "let me check") are logged. */
  private firstWordsLogged = false;
  /** Time Flow's agent took this turn, and when its answer went to the model. */
  private toolMs = 0;
  private toolDoneAt = 0;
  /** The reply whose first audio was last timed. */
  private timedResponse = "";
  /**
   * Mic frames taken during a tick, through speakers. If the user is still
   * talking once it's over, they were speech and go to the model; otherwise
   * they were the tick and the model gets silence.
   */
  private tickHeld: Uint8Array[] = [];
  private thinkingTimer = 0;
  /** ask_flow calls in flight: only the agent's work ticks. */
  private asksRunning = 0;
  private thinkingTickUntil = 0;

  constructor(private readonly options: FlowLiveSessionOptions) {
    this.bargeInDetector = new BargeInDetector({ headphones: options.headphones });
    this.player = new SpeechPlayer({
      prebufferSeconds: 0.12,
      onLevel: (level) => this.options.onLevel(level),
      onDone: () => this.onSpeechDone(),
    });
  }

  async start(): Promise<void> {
    // The mic opens first and buffers, so nothing said while the socket
    // connects is lost.
    const tokenRequest = window.collabute.dictation.liveToken();
    tokenRequest.catch(() => {});
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });
    if (this.closed) {
      this.releaseMic();
      return;
    }
    await this.startCapture(this.stream);
    this.idleTimer = window.setInterval(() => this.checkIdle(), 250);

    // Main asks the gateway; the token names the model (in the URL) and voice.
    const { token, url, voice } = await tokenRequest;
    if (this.closed) return;
    const socket = new WebSocket(url, [
      "ai-gateway-realtime.v1",
      `ai-gateway-auth.${token}`,
    ]);
    this.socket = socket;
    socket.onopen = () => {
      this.send({
        type: "session-update",
        config: {
          instructions: this.options.instructions,
          ...(voice ? { voice } : {}),
          outputModalities: ["audio"],
          inputAudioFormat: { type: "audio/pcm", rate: FLOW_LIVE_INPUT_RATE },
          outputAudioFormat: { type: "audio/pcm", rate: FLOW_LIVE_OUTPUT_RATE },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          turnDetection: { type: "server-vad" },
          tools: FLOW_LIVE_TOOLS,
        },
      });
      this.socketReady = true;
      for (const frame of this.queued) this.sendAudio(frame);
      this.queued = [];
      // Main meters the session from here.
      this.options.onEvent({ type: "connected" });
    };
    socket.onmessage = (message) => {
      try {
        const data = JSON.parse(String(message.data)) as ServerEvent | ServerEvent[];
        for (const event of Array.isArray(data) ? data : [data]) this.onServerEvent(event);
      } catch (error) {
        console.warn("[FlowLive] bad event", error);
      }
    };
    socket.onclose = (event) => {
      if (this.closed) return;
      console.warn("[FlowLive] socket closed", event.code, event.reason);
      this.end("error");
    };
    socket.onerror = () => {
      // onclose follows with the reason.
    };
  }

  /** Something happened outside the conversation that Flow should say. */
  note(text: string): void {
    if (!this.socketReady) return;
    this.send({
      type: "conversation-item-create",
      item: {
        type: "text-message",
        role: "user",
        text: `[From the app, not the user] Tell the user this, briefly and in their language: ${text}`,
      },
    });
    this.send({ type: "response-create" });
  }

  /** Ends the conversation now (⌘ tap, or main asked). */
  stop(): void {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.idleTimer);
    this.stopThinking();
    this.tickHeld = [];
    this.player.stop();
    try {
      this.socket?.close(1000, "done");
    } catch {
      // Already closed.
    }
    this.socket = null;
    this.releaseMic();
    void this.context?.close().catch(() => {});
    this.context = null;
  }

  private end(reason: "idle" | "goodbye" | "error"): void {
    if (this.closed) return;
    this.stop();
    this.options.onEvent({ type: "ended", reason });
  }

  private releaseMic(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private send(event: Record<string, unknown>): void {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(event));
  }

  private sendAudio(frame: Uint8Array): void {
    this.send({ type: "input-audio-append", audio: toBase64(frame) });
  }

  private async startCapture(stream: MediaStream): Promise<void> {
    const context = new AudioContext();
    this.context = context;
    const moduleUrl = URL.createObjectURL(
      new Blob([WORKLET_SOURCE], { type: "text/javascript" })
    );
    try {
      await context.audioWorklet.addModule(moduleUrl);
    } finally {
      URL.revokeObjectURL(moduleUrl);
    }
    const source = context.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(context, WORKLET_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    const silent = context.createGain();
    silent.gain.value = 0;
    capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) =>
      this.onMicSamples(new Uint8Array(event.data));
    source.connect(capture);
    capture.connect(silent);
    silent.connect(context.destination);
    await context.resume();
  }

  /** Mic PCM from the worklet, cut into frames. */
  private onMicSamples(bytes: Uint8Array): void {
    let offset = 0;
    while (offset < bytes.length) {
      const take = Math.min(FRAME_BYTES - this.frameFill, bytes.length - offset);
      this.frame.set(bytes.subarray(offset, offset + take), this.frameFill);
      this.frameFill += take;
      offset += take;
      if (this.frameFill === FRAME_BYTES) {
        const frame = this.frame;
        this.frame = new Uint8Array(FRAME_BYTES);
        this.frameFill = 0;
        this.onMicFrame(frame);
      }
    }
  }

  private onMicFrame(frame: Uint8Array): void {
    if (this.closed) return;
    const level = pcmLevel(frame);
    const now = Date.now();
    // The working tick through speakers isn't the user talking: hold what the
    // mic hears until it's over.
    if (!this.options.headphones && now < this.thinkingTickUntil) {
      this.tickHeld.push(frame);
      return;
    }
    if (this.tickHeld.length > 0) {
      // Still loud after the tick, or far louder than a quiet tick during it
      // (a short "stop" can fit inside one): they were talking.
      this.releaseTickHeld(
        level >= VOICE_LEVEL_THRESHOLD ||
          this.tickHeld.some((part) => pcmLevel(part) >= VOICE_LEVEL_THRESHOLD * 1.5)
      );
    }
    const flowTalking = this.player.isPlaying;
    if (!flowTalking) {
      this.options.onLevel(level);
      if (level >= VOICE_LEVEL_THRESHOLD) this.lastActivityAt = now;
    }

    // Through speakers Flow's own voice reaches the mic; the model would hear
    // itself and stop. Until the user clearly talks over it, it hears silence.
    if (flowTalking) {
      const headphones = this.options.headphones;
      this.peakWhileTalking = Math.max(this.peakWhileTalking, level);
      if (this.bargeInDetector.push(level)) {
        this.debug(
          `barge-in: mic ${level.toFixed(2)}, bar ${this.bargeInDetector.bar.toFixed(2)}, echo ${this.bargeInDetector.echoLevel.toFixed(2)}`
        );
        this.bargeIn();
        return this.forward(frame);
      }
      if (!headphones) {
        this.preRoll.push(frame);
        if (this.preRoll.length > PRE_ROLL_FRAMES) this.preRoll.shift();
        return this.forward(new Uint8Array(frame.length));
      }
    }
    this.forward(frame);
  }

  private forward(frame: Uint8Array): void {
    if (!this.socketReady) {
      this.queued.push(frame);
      if (this.queued.length > MAX_QUEUED_FRAMES) this.queued.shift();
      return;
    }
    this.sendAudio(frame);
  }

  /** The user talked over Flow: it goes quiet now and the model hears them. */
  private bargeIn(): void {
    // The line that cut in starts now (its first words are in the pre-roll).
    this.lineStarts.began(Date.now());
    this.bargeInDetector.reset();
    this.droppedResponse = this.currentResponse;
    this.player.stop();
    this.flowText = "";
    this.endAfterSpeech = false;
    // What they said in the moment before it counted as cutting in.
    for (const frame of this.preRoll) this.forward(frame);
    this.preRoll = [];
    this.lastActivityAt = Date.now();
    this.options.onEvent({ type: "listening", transcript: "" });
    // Cut off while the agent still works: tick again once they pause.
    if (this.asksRunning > 0) this.startThinking();
  }

  /**
   * Sends what the mic heard during a tick: as is if the user was talking,
   * else as silence. Never while Obvee talks: then it's Obvee's own voice.
   */
  private releaseTickHeld(talking: boolean): void {
    const held = this.tickHeld;
    this.tickHeld = [];
    const real = talking && !this.player.isPlaying;
    for (const part of held) this.forward(real ? part : new Uint8Array(part.length));
  }

  /** A tuning line in the dev terminal (main logs it). */
  private debug(message: string): void {
    this.options.onEvent({ type: "debug", message });
  }

  private onSpeechDone(): void {
    this.debug(
      `reply played: loudest mic ${this.peakWhileTalking.toFixed(2)}, echo ${this.bargeInDetector.echoLevel.toFixed(2)}`
    );
    this.preRoll = [];
    this.lastActivityAt = Date.now();
    this.options.onEvent({ type: "spoken" });
    if (this.endAfterSpeech) this.end("goodbye");
    // It spoke while the agent still worked: carry on ticking.
    else if (this.asksRunning > 0) this.startThinking();
  }

  private onServerEvent(event: ServerEvent): void {
    if (this.closed) return;
    switch (event.type) {
      case "speech-stopped": {
        this.speechStoppedAt = Date.now();
        this.firstWordsLogged = false;
        this.toolMs = 0;
        this.toolDoneAt = 0;
        return;
      }
      case "speech-started": {
        // The model heard the user start; with headphones that's the barge-in.
        if (this.player.isPlaying) this.bargeIn();
        this.lineStarts.began(Date.now(), itemIdOf(event));
        this.heardUser = true;
        this.lastActivityAt = Date.now();
        return;
      }
      case "input-transcription-completed": {
        const text = String(event.transcript ?? "").trim();
        // No words (a cough): its start mustn't date the next line.
        if (!text) {
          this.lineStarts.discard(itemIdOf(event));
          return;
        }
        this.heardUser = true;
        this.lastActivityAt = Date.now();
        this.userText = joinWords(this.userText, text);
        this.debug(`heard: ${text}`);
        this.options.onEvent({
          type: "listening",
          transcript: this.userText,
          line: text,
          startedAt: this.lineStarts.finished(Date.now(), itemIdOf(event)),
        });
        return;
      }
      case "response-created": {
        this.currentResponse = String(event.responseId ?? "");
        return;
      }
      case "audio-delta": {
        const responseId = String(event.responseId ?? "");
        if (responseId && responseId === this.droppedResponse) return;
        this.currentResponse = responseId || this.currentResponse;
        // Each reply's first audio, even one that follows another still playing.
        if (responseId ? responseId !== this.timedResponse : !this.player.isPlaying) {
          this.timedResponse = responseId;
          this.logTiming();
        }
        if (!this.player.isPlaying) {
          this.stopThinking();
          // Obvee talks now: the mic hears it, not a tick.
          this.thinkingTickUntil = 0;
          this.releaseTickHeld(false);
          this.userText = "";
          this.flowText = "";
          this.bargeInDetector.reset();
          this.peakWhileTalking = 0;
          this.player.start();
        }
        this.player.push(fromBase64(String(event.delta ?? "")));
        this.lastActivityAt = Date.now();
        return;
      }
      case "audio-transcript-delta": {
        const responseId = String(event.responseId ?? "");
        if (responseId && responseId === this.droppedResponse) return;
        this.flowText += String(event.delta ?? "");
        this.options.onEvent({ type: "speaking", text: this.flowText });
        return;
      }
      case "audio-done":
      case "response-done": {
        const responseId = String(event.responseId ?? "");
        if (responseId && responseId === this.droppedResponse) return;
        if (this.player.isPlaying) this.player.end();
        else if (this.endAfterSpeech) this.end("goodbye");
        return;
      }
      case "function-call-arguments-done": {
        void this.runTool(
          String(event.callId ?? ""),
          String(event.name ?? ""),
          String(event.arguments ?? "{}"),
          String(event.responseId ?? "")
        );
        return;
      }
      case "error": {
        console.warn("[FlowLive] model error", event.message, event.code);
        this.options.onEvent({
          type: "error",
          message: String(event.message ?? "Flow had a problem"),
        });
        return;
      }
      default:
        return;
    }
  }

  private async runTool(
    callId: string,
    name: string,
    rawArgs: string,
    responseId: string
  ): Promise<void> {
    let args: unknown = {};
    try {
      args = JSON.parse(rawArgs || "{}");
    } catch {
      args = {};
    }
    if (name === "end_conversation") {
      this.endAfterSpeech = true;
      this.reply(callId, name, JSON.stringify({ ok: true }), false);
      // Ends after the goodbye plays; or now, if it was already said.
      window.setTimeout(() => {
        if (!this.player.isPlaying) this.end("goodbye");
      }, GOODBYE_GRACE_MS);
      return;
    }
    this.toolsRunning += 1;
    const startedAt = Date.now();
    // Only the agent's work ticks; a yes can wait minutes on a browser sign-in.
    const ask = name === "ask_flow";
    if (ask) {
      this.asksRunning += 1;
      this.startThinking();
    }
    let output: string;
    try {
      output = await window.collabute.dictation.liveTool(name, args, responseId);
    } catch (error) {
      console.warn("[FlowLive] tool failed", name, error);
      output = JSON.stringify({ error: "That didn't work. Tell the user to try again." });
    } finally {
      this.toolsRunning -= 1;
      this.lastActivityAt = Date.now();
      if (ask) this.toolMs += Date.now() - startedAt;
      if (ask) this.asksRunning -= 1;
      if (this.asksRunning === 0) this.stopThinking();
    }
    // A request split into several calls gets one answer, after the last.
    this.reply(callId, name, output, this.toolsRunning === 0);
  }

  private reply(callId: string, name: string, output: string, respond: boolean): void {
    this.send({
      type: "conversation-item-create",
      item: { type: "function-call-output", callId, name, output },
    });
    if (respond) {
      // Only the agent's answer is timed; a yes or a cancel isn't agent work.
      if (name === "ask_flow") this.toolDoneAt = Date.now();
      this.send({ type: "response-create" });
    }
  }

  /**
   * Timing lines for main.log, when Obvee starts a reply: how soon the first
   * words (usually a filler) came after the user stopped, and for an answer
   * the agent's time and the voice model's time after it.
   */
  private logTiming(): void {
    const now = Date.now();
    const sinceStop = this.speechStoppedAt ? now - this.speechStoppedAt : 0;
    if (this.toolDoneAt) {
      this.debug(
        `timing: answer spoke ${now - this.toolDoneAt}ms after the agent's ${this.toolMs}ms` +
          (sinceStop ? `, ${sinceStop}ms after you stopped` : "")
      );
      this.toolDoneAt = 0;
      this.toolMs = 0;
      return;
    }
    if (sinceStop && !this.firstWordsLogged) {
      this.firstWordsLogged = true;
      this.debug(`timing: first words ${sinceStop}ms after you stopped`);
    }
  }

  /**
   * A soft two-note tick every ~1.4s while Flow's agent works, after a short
   * wait: a quick answer stays silent, a slow one doesn't sound dead.
   */
  private startThinking(): void {
    if (this.thinkingTimer) return;
    const tick = () => {
      if (this.closed || this.asksRunning === 0 || this.player.isPlaying) return;
      // Not over the user while they talk.
      if (Date.now() - this.lastActivityAt < 700) return;
      this.playTick();
    };
    this.thinkingTimer = window.setTimeout(() => {
      tick();
      this.thinkingTimer = window.setInterval(tick, THINKING_TICK_EVERY_MS);
    }, THINKING_TICK_AFTER_MS);
  }

  private stopThinking(): void {
    if (!this.thinkingTimer) return;
    // Same id space: clears whichever of the two is pending.
    window.clearTimeout(this.thinkingTimer);
    window.clearInterval(this.thinkingTimer);
    this.thinkingTimer = 0;
  }

  private playTick(): void {
    const context = this.context;
    if (!context || context.state !== "running") return;
    // Bluetooth and external speakers play late: mute through their delay too.
    const deviceDelayMs = ((context.outputLatency || 0) + (context.baseLatency || 0)) * 1000;
    this.thinkingTickUntil =
      Date.now() + THINKING_TICK_MUTE_MS + THINKING_TICK_INPUT_MARGIN_MS + deviceDelayMs;
    const start = context.currentTime + 0.01;
    [660, 880].forEach((frequency, index) => {
      const at = start + index * 0.07;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.035, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
      tone.connect(gain).connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.1);
    });
  }

  /** Closes the conversation when nobody has spoken for a while. */
  private checkIdle(): void {
    if (this.closed || this.player.isPlaying || this.toolsRunning > 0) return;
    const waitFor = this.heardUser ? FOLLOW_UP_WINDOW_MS : OPEN_WINDOW_MS;
    if (Date.now() - this.lastActivityAt > waitFor) this.end("idle");
  }
}

function pcmLevel(frame: Uint8Array): number {
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  let sum = 0;
  const count = frame.byteLength / 2;
  for (let i = 0; i < count; i += 1) {
    const sample = view.getInt16(i * 2, true) / 32768;
    sum += sample * sample;
  }
  return Math.min(1, Math.sqrt(sum / Math.max(1, count)) * 5.4);
}

function joinWords(before: string, after: string): string {
  return [before.trim(), after.trim()].filter(Boolean).join(" ");
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

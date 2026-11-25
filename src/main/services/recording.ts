import { app } from "electron";
import type {
  RecordingState,
  RecordingStartResponse,
  RecordingControlResponse,
  TranscriptSegment,
  Meeting,
  MeetingSource,
  RecordingNotice,
  SpeakerNamesEvent,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import { AudioBridge } from "./audio/audio-bridge";
import { WindowsAudioBridge } from "./audio/windows-audio-bridge";
import type { AudioChunkWithData, AudioSource, CaptureConfig } from "./audio/types";
import { DEFAULT_CAPTURE_CONFIG } from "./audio/types";
import { AudioStreamClient } from "./websocket/audio-stream-client";
import {
  SpeakerObserverBridge,
  speakerObserverAppFromUrl,
  type SpeakerObserverHint,
} from "./speaker-observer/speaker-observer-bridge";
import type { SocketGetToken } from "./websocket/socket-auth";
import {
  MeetingApiClient,
  MeetingApiError,
  type BrowserSpeakerSession,
} from "./api/meeting-api-client";
import { MeetingRoomDetector } from "./meeting-room-detector";
import { AudioActivityTracker } from "./audio-activity-tracker";
import { AUDIO_END_VETO_MS } from "./meeting-end-detection";
import { timerRegistry } from "../utils/timer-registry";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { analyzePcmFloat32, scaledRmsLevel } from "../../shared/lib/pcm-level";
import { PERSONAL_GATE_CODES } from "../../shared/lib/billing";

/** Waits between retries of a failed meeting end call (about 30 min in all). */
const END_MEETING_RETRY_DELAYS_MS = [
  15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 600_000,
];

export type ChunkHandler = (chunk: AudioChunkWithData) => void;

type TokenProvider = SocketGetToken;

export interface RecordingOptions {
  title?: string;
  captureConfig?: Partial<CaptureConfig>;
  serverUrl?: string;
  wsUrl?: string;
  token?: string;
  getToken?: TokenProvider;
  enableStreaming?: boolean;
  calendarEventId?: string;
  /** Calendar event scheduled start (ISO), used for late-join cues. */
  scheduledStart?: string | null;
  /** Calendar event scheduled end (ISO), used for Granola-like auto-end. */
  scheduledEnd?: string | null;
  meetingUrl?: string | null;
  calendarAttendees?: string[];
  calendarAttendeeDetails?: Array<{
    email: string;
    displayName?: string | null;
    isSelf?: boolean;
  }>;
  calendarCounterpartEmail?: string | null;
  twoAttendeeSpeakerAttribution?: boolean;
  /** Forwarded as the quick-start Idempotency-Key header. */
  idempotencyKey?: string;
  /**
   * The signed-in user's name, so the screen speaker observer can tell their
   * own tile.
   */
  selfName?: string | null;
}

function inferMeetingSourceFromUrl(meetingUrl?: string | null): MeetingSource {
  if (!meetingUrl) return "MANUAL";

  try {
    const host = new URL(meetingUrl).hostname.toLowerCase();
    if (host.includes("meet.google.com")) return "GOOGLE_MEET";
    if (host.includes("zoom.us")) return "ZOOM";
  } catch {
    return "MANUAL";
  }

  return "MANUAL";
}

export class RecordingService {
  private state: RecordingState = {
    status: "idle",
    meetingId: null,
    meetingName: null,
    startTime: null,
    elapsedSeconds: 0,
    isPaused: false,
    audioLevel: 0,
    mode: null,
    modeConfidence: 0,
    lastMicSpeechAt: null,
    lastSystemSpeechAt: null,
    scheduledStart: null,
    scheduledEnd: null,
    twoAttendeeSpeakerAttribution: false,
    connection: "online",
  };
  private noticeHandlers = new Set<(notice: RecordingNotice) => void>();

  private timerInterval: NodeJS.Timeout | null = null;
  private audioBridge: AudioBridge | WindowsAudioBridge | null = null;
  private sharedAudioBridge: AudioBridge | WindowsAudioBridge | null = null;
  private streamClient: AudioStreamClient | null = null;
  private speakerObserver: SpeakerObserverBridge | null = null;
  private apiClient: MeetingApiClient | null = null;
  private currentMeeting: Meeting | null = null;
  private tokenProvider: TokenProvider | null = null;
  private chunkHandlers: Set<ChunkHandler> = new Set();
  private stateChangeHandlers: Set<(state: RecordingState) => void> = new Set();
  private modeDetector: MeetingRoomDetector | null = null;
  private audioActivity = new AudioActivityTracker();
  private scheduledStart: string | null = null;
  private scheduledEnd: string | null = null;
  private twoAttendeeSpeakerAttribution = false;
  private calendarAttendeeDetails: Array<{
    email: string;
    displayName?: string | null;
  }> = [];
  private transcriptionHandlers = new Set<(segment: TranscriptSegment) => void>();
  /** Latest live meeting-room names for this recording, for a renderer that reloads mid-meeting. */
  private liveSpeakerNames: SpeakerNamesEvent | null = null;
  private startInFlight = false;
  private stopInFlight: Promise<RecordingControlResponse> | null = null;
  private pendingEndStore: {
    load(): string[];
    save(meetingIds: string[]): void;
  } | null = null;
  private resumedPendingEnds = new Set<string>();
  private sourceAudioLevel: Record<AudioSource, number> = {
    microphone: 0,
    system: 0,
  };
  private loggedFirstChunk: Record<AudioSource, boolean> = {
    microphone: false,
    system: false,
  };

  getState(): RecordingState {
    return {
      ...this.state,
      lastMicSpeechAt: this.audioActivity.getLastMicSpeechAt(),
      lastSystemSpeechAt: this.audioActivity.getLastSystemSpeechAt(),
      scheduledStart: this.scheduledStart,
      scheduledEnd: this.scheduledEnd,
      twoAttendeeSpeakerAttribution: this.twoAttendeeSpeakerAttribution,
    };
  }

  getCalendarAttendeeDetails(): Array<{
    email: string;
    displayName?: string | null;
  }> {
    return [...this.calendarAttendeeDetails];
  }

  /**
   * Granola-style end gate: recent mic/system speech means the call is still live.
   * Uses the same Screen Recording–backed system audio stream we already capture.
   */
  hasRecentCallAudio(windowMs: number = AUDIO_END_VETO_MS): boolean {
    return this.audioActivity.hadSpeechWithin(windowMs);
  }

  getLastSpeechAt(): number | null {
    return this.audioActivity.getLastSpeechAt();
  }

  getLastMicSpeechAt(): number | null {
    return this.audioActivity.getLastMicSpeechAt();
  }

  getLastSystemSpeechAt(): number | null {
    return this.audioActivity.getLastSystemSpeechAt();
  }

  hasHeardCallAudio(): boolean {
    return this.audioActivity.hasHeardSpeech();
  }

  getScheduledEnd(): string | null {
    return this.scheduledEnd;
  }

  getScheduledStart(): string | null {
    return this.scheduledStart;
  }

  getCurrentMeeting(): Meeting | null {
    return this.currentMeeting;
  }

  getLiveSpeakerNames(): SpeakerNamesEvent | null {
    return this.liveSpeakerNames;
  }

  updateAuthToken(token: string): void {
    this.apiClient?.updateToken(token);
    this.streamClient?.updateToken(token);
  }

  onChunk(handler: ChunkHandler): () => void {
    this.chunkHandlers.add(handler);
    return () => this.chunkHandlers.delete(handler);
  }

  onStateChanged(handler: (state: RecordingState) => void): () => void {
    this.stateChangeHandlers.add(handler);
    return () => this.stateChangeHandlers.delete(handler);
  }

  onTranscription(handler: (segment: TranscriptSegment) => void): () => void {
    this.transcriptionHandlers.add(handler);
    return () => this.transcriptionHandlers.delete(handler);
  }

  /**
   * Start a new meeting recording.
   * Optimized flow:
   *   Phase 1 (parallel): quickStart API call + AudioBridge warmup
   *   Phase 2 (parallel): WebSocket connect + AudioBridge start
   *   Audio chunks are buffered until WebSocket connects.
   */
  async start(options: RecordingOptions = {}): Promise<RecordingStartResponse> {
    // The status only turns "starting" after the first awaits below, so two
    // quick starts (double-click, Ctrl+R plus the tray) could both pass the
    // idle check and create two meetings. Only one start runs at a time.
    if (this.startInFlight) {
      return {
        success: false,
        error: "A meeting is already starting.",
        code: "RECORDING_STARTING",
      };
    }
    this.startInFlight = true;
    try {
      return await this.startOnce(options);
    } finally {
      this.startInFlight = false;
    }
  }

  private async startOnce(
    options: RecordingOptions
  ): Promise<RecordingStartResponse> {
    if (this.state.status !== "idle") {
      return {
        success: false,
        error: "A meeting is already being recorded.",
        code: "ALREADY_RECORDING",
        activeMeetingId: this.state.meetingId ?? undefined,
        activeMeetingName: this.state.meetingName ?? undefined,
      };
    }

    if (this.hasDanglingCapture()) {
      console.warn(
        "[RecordingService] Detected dangling capture while idle. Resetting audio bridges before start."
      );
      await this.resetAudioBridges();
    }

    const {
      title = `Meeting ${new Date().toLocaleString()}`,
      captureConfig,
      serverUrl,
      wsUrl,
      enableStreaming = true,
      calendarEventId,
      scheduledStart,
      scheduledEnd,
      meetingUrl,
      calendarAttendees,
      calendarAttendeeDetails,
      calendarCounterpartEmail,
      twoAttendeeSpeakerAttribution,
      idempotencyKey,
    } = options;
    this.tokenProvider = options.getToken ?? null;
    this.scheduledStart = scheduledStart?.trim() || null;
    this.scheduledEnd = scheduledEnd?.trim() || null;
    this.twoAttendeeSpeakerAttribution = Boolean(twoAttendeeSpeakerAttribution);
    this.calendarAttendeeDetails = calendarAttendeeDetails ?? [];
    this.audioActivity.reset();
    const token = await this.resolveAccessToken(options.token);
    if (enableStreaming && (!serverUrl || !token)) {
      return {
        success: false,
        error: "Server URL and token required for streaming",
        code: "INVALID_RECORDING_CONFIG",
      };
    }

    this.updateState({
      status: "starting",
      meetingId: null,
      meetingName: title,
      connection: "online",
    });

    let createdMeetingId: string | undefined;
    let quickStartCall: Promise<Meeting> | undefined;
    try {
      let meetingId: string | undefined;

      const finalCaptureConfig: CaptureConfig = {
        ...DEFAULT_CAPTURE_CONFIG,
        ...captureConfig,
      };
      const capabilityError =
        this.validateCaptureCapabilities(finalCaptureConfig);
      if (capabilityError) {
        this.updateState({
          status: "idle",
          meetingId: null,
          meetingName: null,
          startTime: null,
          elapsedSeconds: 0,
          isPaused: false,
          audioLevel: 0,
          mode: null,
          modeConfidence: 0,
        });
        this.cleanup();
        return capabilityError;
      }

      this.modeDetector = new MeetingRoomDetector();
      // Only trust system-silence when the user actually opted into system capture.
      this.modeDetector.setScreenPermissionGranted(
        finalCaptureConfig.captureSystemAudio
      );

      if (enableStreaming && serverUrl && token) {
        // Reuse or create API client (singleton pattern)
        if (!this.apiClient) {
          this.apiClient = new MeetingApiClient({ baseUrl: serverUrl, token });
        } else {
          this.apiClient.updateBaseUrl(serverUrl);
          this.apiClient.updateToken(token);
        }

        const browserSpeakerSession =
          await this.resolveActiveBrowserSpeakerSession(meetingUrl);
        const effectiveMeetingUrl =
          meetingUrl ?? browserSpeakerSession?.meetingUrl ?? null;
        const quickStartRequest = {
          title,
          source: inferMeetingSourceFromUrl(effectiveMeetingUrl),
          calendarEventId,
          meetingUrl: effectiveMeetingUrl,
          calendarAttendees,
          calendarAttendeeDetails,
          calendarCounterpartEmail,
          twoAttendeeSpeakerAttribution,
        };
        const t0 = Date.now();
        let meeting: Meeting;

        // Remember the meeting as soon as it exists, so a start that fails
        // later (warmup, socket, capture) can remove it again.
        const quickStart = () => {
          quickStartCall = this.apiClient!.quickStart(
            quickStartRequest,
            idempotencyKey
          ).then((created) => {
            createdMeetingId = created.id || undefined;
            return created;
          });
          return quickStartCall;
        };
        if (this.sharedAudioBridge?.hasProcess()) {
          // Pre-warmed: only quickStart
          this.audioBridge = this.sharedAudioBridge;
          this.setupAudioBridgeHandlers();
          meeting = await quickStart();
        } else {
          // Cold: quickStart + warmup in parallel
          this.audioBridge = this.createAudioBridge();
          this.setupAudioBridgeHandlers();
          const [m] = await Promise.all([
            quickStart(),
            this.audioBridge.warmup(),
          ]);
          meeting = m;
          this.sharedAudioBridge = this.audioBridge;
        }

        if (process.env.NODE_ENV === "development") {
          console.log("[RecordingService] Phase 1:", Date.now() - t0, "ms");
        }

        if (!meeting.id) {
          throw new Error("Meeting created but no ID returned from API");
        }

        meetingId = meeting.id;
        this.currentMeeting = meeting;
        this.updateState({ meetingId: meeting.id, meetingName: meeting.title });
        if (browserSpeakerSession) {
          await this.bindBrowserSpeakerSession(
            browserSpeakerSession,
            meeting.id
          );
        }

        // Phase 2: WebSocket connect + AudioBridge start (parallel)
        const t1 = Date.now();
        this.streamClient = new AudioStreamClient();
        this.setupStreamClientHandlers();

        await Promise.all([
          this.streamClient.connect({
            serverUrl,
            wsBaseUrl: wsUrl,
            token,
            getToken: this.tokenProvider ?? undefined,
            meetingId: meeting.id,
            appVersion: app.getVersion(),
          }),
          this.audioBridge.start(finalCaptureConfig),
        ]);
        this.startSpeakerObserver({
          app: speakerObserverAppFromUrl(effectiveMeetingUrl),
          meetingUrl: effectiveMeetingUrl,
          selfName: options.selfName?.trim() || null,
        });

        if (process.env.NODE_ENV === "development") {
          console.log("[RecordingService] Phase 2:", Date.now() - t1, "ms");
          console.log("[RecordingService] Total:", Date.now() - t0, "ms");
        }
      } else {
        // Non-streaming: just start audio capture
        this.audioBridge = this.createAudioBridge();
        this.setupAudioBridgeHandlers();
        await this.audioBridge.start(finalCaptureConfig);
      }

      this.updateState({
        status: "recording",
        startTime: Date.now(),
        elapsedSeconds: 0,
        isPaused: false,
      });

      this.startTimer();
      return { success: true, meetingId };
    } catch (error) {
      const normalizedError = this.normalizeStartError(error);
      console.error(
        "[RecordingService] Failed to start:",
        normalizedError.error
      );

      if (normalizedError.code === "AUDIO_CAPTURE_RUNNING") {
        await this.resetAudioBridges();
      }
      // Nothing was recorded: don't leave an empty meeting in the list. A
      // warmup failure can beat the server's answer, so wait for it here.
      if (!createdMeetingId && quickStartCall) {
        await this.withDeadline(quickStartCall, 10000, "quick start").catch(
          () => undefined
        );
      }
      if (createdMeetingId) {
        void this.discardMeeting(createdMeetingId);
      }

      this.updateState({
        status: "idle",
        meetingId: null,
        meetingName: null,
      });

      this.cleanup();
      return normalizedError;
    }
  }

  private async resolveActiveBrowserSpeakerSession(
    meetingUrl?: string | null
  ): Promise<BrowserSpeakerSession | null> {
    if (!this.apiClient) return null;
    try {
      const resolution =
        await this.apiClient.resolveBrowserSpeakerSession(meetingUrl);
      return resolution.session;
    } catch (error) {
      console.warn(
        "[RecordingService] Participant labeling session is unavailable:",
        error instanceof Error ? error.message : String(error)
      );
      return null;
    }
  }

  private async bindBrowserSpeakerSession(
    session: BrowserSpeakerSession,
    meetingId: string
  ): Promise<void> {
    if (!this.apiClient) return;
    try {
      await this.apiClient.bindBrowserSpeakerSession(session.id, meetingId);
    } catch (error) {
      // Recording is the primary action. A transient labeling failure must not
      // discard captured audio; the URL-based server matcher remains available.
      console.warn(
        "[RecordingService] Participant labeling could not be attached:",
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  /**
   * Stop the current meeting recording.
   * Flow: stop audio → leave WebSocket → end meeting API
   */
  async stop(): Promise<RecordingControlResponse> {
    // A second stop (pill + quit, say) waits for the one already running.
    if (this.stopInFlight) return this.stopInFlight;
    this.stopInFlight = this.stopOnce().finally(() => {
      this.stopInFlight = null;
    });
    return this.stopInFlight;
  }

  /** Resolves once a running stop has finished (or at once if none is). */
  async waitForStop(): Promise<void> {
    await this.stopInFlight;
  }

  private async stopOnce(): Promise<RecordingControlResponse> {
    if (this.state.status !== "recording" && this.state.status !== "paused") {
      if (this.hasDanglingCapture()) {
        console.warn(
          "[RecordingService] Stop requested while idle but capture is active. Resetting audio bridges."
        );
        await this.resetAudioBridges();
        return { success: true };
      }
      return { success: false, error: "Not recording", code: "NOT_RECORDING" };
    }

    const meetingId = this.state.meetingId;
    this.stopTimer();
    this.updateState({ status: "stopping" });

    try {
      if (this.audioBridge) {
        await this.withTimeout(
          this.audioBridge.stop(),
          7000,
          "audio bridge stop"
        );
      }
    } catch (error) {
      console.error("[RecordingService] Error stopping audio:", error);
    }

    // The helper's last observations reach the stream before it ends.
    await this.speakerObserver?.stop();

    try {
      if (this.streamClient) {
        await this.withTimeout(
          this.streamClient.disconnect(),
          // Covers handing over a drop's backlog (reconnect wait and acks share
          // 10 s, see disconnect) plus the 2 s close; a quit allows 35 s for
          // this, the 7 s audio stop and the 10 s end call.
          13000,
          "audio stream disconnect"
        );
      }
    } catch (error) {
      console.error("[RecordingService] Error disconnecting stream:", error);
    }

    try {
      if (this.apiClient && meetingId) {
        const token = await this.resolveAccessToken();
        if (token) {
          this.apiClient.updateToken(token);
        }
        await this.withDeadline(
          this.apiClient.endMeeting(meetingId),
          10000,
          "meeting end API"
        );
        this.rememberPendingEnd(meetingId, false);
      }
    } catch (error) {
      console.error("[RecordingService] Error ending meeting:", error);
      // Offline or the server was slow: without the end call the meeting
      // stays "in progress" and never gets its summary. Keep trying.
      if (this.apiClient && meetingId) {
        this.retryEndMeeting(meetingId, this.apiClient, this.tokenProvider);
      }
    }

    try {
      this.cleanup();
    } catch (error) {
      console.error("[RecordingService] Error during stop cleanup:", error);
    }

    this.updateState({
      status: "idle",
      meetingId: null,
      meetingName: null,
      startTime: null,
      elapsedSeconds: 0,
      isPaused: false,
      audioLevel: 0,
      mode: null,
      modeConfidence: 0,
      connection: "online",
    });

    return { success: true };
  }

  async pause(): Promise<RecordingControlResponse> {
    if (this.state.status !== "recording") {
      return {
        success: false,
        error: "Recording state is syncing. Try again in a moment.",
        code: "INVALID_STATE",
      };
    }

    this.stopTimer();
    this.streamClient?.pauseSending();
    this.resetSourceAudioLevel();
    this.updateState({ status: "paused", isPaused: true, audioLevel: 0 });
    this.broadcastAudioLevel(0);

    return { success: true };
  }

  async resume(): Promise<RecordingControlResponse> {
    if (this.state.status !== "paused") {
      return {
        success: false,
        error: "Recording state is syncing. Try again in a moment.",
        code: "INVALID_STATE",
      };
    }

    this.updateState({ status: "recording", isPaused: false });
    this.streamClient?.resumeSending();
    this.startTimer();

    return { success: true };
  }

  async listAudioDevices() {
    const bridge = this.createAudioBridge();
    try {
      const devices = await bridge.listDevices();
      bridge.destroy();
      return devices;
    } catch (error) {
      bridge.destroy();
      throw error;
    }
  }

  /** Pre-warm native audio binary at app startup. Runs in background; does not block. */
  prewarmAudioBridge(): void {
    if (!this.isCapturePlatformSupported()) return;
    if (this.sharedAudioBridge?.hasProcess()) return;

    void (async () => {
      try {
        const bridge = this.createAudioBridge();
        await bridge.warmup();
        this.sharedAudioBridge = bridge;
        console.log("[RecordingService] Audio bridge pre-warmed");
      } catch (error) {
        console.error("[RecordingService] Pre-warm failed:", error);
      }
    })();
  }

  isStreaming(): boolean {
    return this.streamClient?.getIsConnected() ?? false;
  }

  // --- Handler setup (extracted for readability) ---

  private setupAudioBridgeHandlers(): void {
    if (!this.audioBridge) return;

    this.audioBridge.on("chunk", (chunkWithData) => {
      this.handleAudioChunk(chunkWithData);
    });

    this.audioBridge.on("error", (error) => {
      console.error("[RecordingService] Audio error:", error.message);
      this.handleAudioError();
    });

    this.audioBridge.on("log", (log) => {
      if (log.level === "error") {
        console.error("[CollabuteAudio]", log.message);
      }
    });

    this.audioBridge.on("status", (status) => {
      console.log(
        "[RecordingService] Audio capture status:",
        status.status,
        status.isCapturing
      );
      if (status.error) {
        console.warn("[RecordingService] Audio capture errors:", status.error);
      }
    });
  }

  private setupStreamClientHandlers(): void {
    if (!this.streamClient) return;

    this.streamClient.on("transcription", (segment) => {
      // Only settled lines with words: noise read as a word in an interim
      // would otherwise keep the meeting from auto-ending.
      if (segment.isFinal && segment.text.trim()) {
        this.audioActivity.noteSpeech(Date.now(), segment.source);
      }
      this.broadcastTranscription(segment);
    });

    this.streamClient.on("error", (error) => {
      console.error("[RecordingService] Stream error:", error.message);
      // The client gives up (and stops sending) after repeated failures.
      if (this.streamClient?.isGivenUp() && this.isCapturingMeeting()) {
        this.updateState({ connection: "lost" });
        this.emitNotice("stream_lost");
      }
    });

    this.streamClient.on("disconnected", (reason) => {
      console.warn("[RecordingService] Stream disconnected:", reason);
      if (this.isCapturingMeeting() && this.state.connection !== "lost") {
        this.updateState({ connection: "reconnecting" });
      }
    });

    const backOnline = () => {
      if (this.state.connection === "reconnecting") {
        this.updateState({ connection: "online" });
      }
    };
    this.streamClient.on("reconnected", () => {
      console.log("[RecordingService] Stream reconnected");
      backOnline();
    });
    // A server-side disconnect reconnects by hand, which fires "connected".
    this.streamClient.on("connected", backOnline);

    this.streamClient.on("meetingStarted", (data) => {
      const serverStart = new Date(data.startedAt).getTime();
      const elapsed = Math.floor((Date.now() - serverStart) / 1000);
      if (elapsed >= 0) {
        console.log(
          `[RecordingService] Syncing timer from backend: ${elapsed}s`
        );
        this.updateState({ elapsedSeconds: elapsed });
      }
    });

    this.streamClient.on("speakerNames", (data) => {
      if (data.meetingId === this.state.meetingId) this.liveSpeakerNames = data;
      ipcBroadcaster.broadcast(IPC_CHANNELS.TRANSCRIPTION_SPEAKER_NAMES, data);
    });

    this.streamClient.on("meetingModeChanged", (data) => {
      // Another client or the backend confirming a mode transition — keep
      // local state in sync and broadcast so the renderer can refresh caches.
      this.updateState({
        mode: data.mode,
        modeConfidence: data.confidence,
      });
      ipcBroadcaster.broadcast(IPC_CHANNELS.MEETING_MODE_CHANGED, data);
    });
  }

  // --- Audio processing ---

  private handleAudioChunk(chunkWithData: AudioChunkWithData): void {
    if (
      this.state.status !== "starting" &&
      this.state.status !== "recording"
    ) {
      return;
    }

    const { rms, peak } = analyzePcmFloat32(chunkWithData.data);
    const rmsLevel = scaledRmsLevel(rms);
    this.updateAudioLevel(peak, chunkWithData.chunk.source);
    this.audioActivity.ingest(
      rmsLevel,
      Date.now(),
      chunkWithData.chunk.source
    );
    this.feedModeDetector(chunkWithData, rmsLevel);

    const sequenceNum = this.streamClient?.getSequenceNumber() ?? 0;
    const source = chunkWithData.chunk.source;
    const shouldLog =
      !this.loggedFirstChunk[source] || sequenceNum % 10 === 0;
    this.loggedFirstChunk[source] = true;

    if (shouldLog) {
      console.log("[RecordingService] Audio chunk:", {
        source,
        samples: chunkWithData.chunk.samples,
        rms: rms.toFixed(4),
        peak: peak.toFixed(4),
        meter: this.state.audioLevel.toFixed(4),
        dataLength: chunkWithData.data.length,
        isStreaming: this.streamClient?.getIsConnected() ?? false,
      });
    }

    // AudioStreamClient buffers chunks if not yet connected
    if (this.streamClient) {
      this.streamClient.sendChunk(chunkWithData);
    }

    this.chunkHandlers.forEach((handler) => {
      try {
        handler(chunkWithData);
      } catch (error) {
        console.error("[RecordingService] Chunk handler error:", error);
      }
    });

    this.broadcastAudioChunk(chunkWithData);
  }

  private feedModeDetector(
    chunkWithData: AudioChunkWithData,
    rmsLevel: number
  ): void {
    const detector = this.modeDetector;
    if (!detector || detector.isLocked()) return;

    detector.ingest(
      chunkWithData.chunk.source,
      rmsLevel,
      chunkWithData.chunk.timestamp
    );
    const result = detector.evaluate(Date.now());
    if (!result.locked || result.mode !== "MEETING_ROOM") return;

    const meetingId = this.state.meetingId;
    if (!meetingId) return;

    console.log(
      "[RecordingService] Meeting-room mode locked; confidence=",
      result.confidence.toFixed(3)
    );

    this.updateState({
      mode: "MEETING_ROOM",
      modeConfidence: result.confidence,
    });

    const payload = {
      meetingId,
      mode: "MEETING_ROOM" as const,
      confidence: result.confidence,
      detectedAt: new Date().toISOString(),
    };
    this.streamClient?.sendModeDetected(payload);
    ipcBroadcaster.broadcast(IPC_CHANNELS.MEETING_MODE_CHANGED, payload);

    void this.audioBridge
      ?.updateConfig({ captureSystemAudio: false })
      .catch((error) => {
        console.error(
          "[RecordingService] Failed to stop system capture after mode lock:",
          error
        );
      });
  }

  // --- Broadcasting ---

  private broadcastAudioLevel(level: number): void {
    ipcBroadcaster.broadcast(IPC_CHANNELS.AUDIO_LEVEL, level);
  }

  private broadcastState(): void {
    ipcBroadcaster.broadcast(IPC_CHANNELS.RECORDING_STATE_CHANGED, this.getState());
  }

  private broadcastAudioChunk(chunkWithData: AudioChunkWithData): void {
    const metadata = {
      source: chunkWithData.chunk.source,
      timestamp: chunkWithData.chunk.timestamp,
      duration: chunkWithData.chunk.duration,
      sampleRate: chunkWithData.chunk.sampleRate,
      samples: chunkWithData.chunk.samples,
    };
    ipcBroadcaster.broadcastBatched(IPC_CHANNELS.AUDIO_CHUNK, metadata);
  }

  private broadcastTranscription(segment: TranscriptSegment): void {
    ipcBroadcaster.broadcast(IPC_CHANNELS.TRANSCRIPTION_UPDATE, segment);
    this.transcriptionHandlers.forEach((handler) => {
      try {
        handler(segment);
      } catch (error) {
        console.error("[RecordingService] Transcription handler error:", error);
      }
    });
  }

  // --- Timer ---

  private startTimer(): void {
    if (this.timerInterval) {
      timerRegistry.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    console.log("[RecordingService] Starting timer");
    this.timerInterval = timerRegistry.setInterval(() => {
      const newElapsed = this.state.elapsedSeconds + 1;
      this.updateState({ elapsedSeconds: newElapsed });
      if (newElapsed % 10 === 0) {
        console.log(`[RecordingService] Timer: ${newElapsed}s elapsed`);
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval) {
      console.log("[RecordingService] Stopping timer");
      timerRegistry.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  // --- State ---

  private updateState(
    partial: Partial<RecordingState>,
    broadcast = true
  ): void {
    this.state = { ...this.state, ...partial };
    this.stateChangeHandlers.forEach((handler) => {
      try {
        handler(this.getState());
      } catch (error) {
        console.error("[RecordingService] State change handler error:", error);
      }
    });
    if (broadcast) {
      this.broadcastState();
    }
  }

  private updateAudioLevel(peak: number, source: AudioSource): void {
    this.sourceAudioLevel[source] = peak;
    const level = Math.max(
      this.sourceAudioLevel.microphone,
      this.sourceAudioLevel.system
    );
    this.state.audioLevel = level;
    this.broadcastAudioLevel(level);
  }

  private resetSourceAudioLevel(): void {
    this.sourceAudioLevel.microphone = 0;
    this.sourceAudioLevel.system = 0;
    this.loggedFirstChunk.microphone = false;
    this.loggedFirstChunk.system = false;
  }

  /** Like withTimeout, but a timeout is a failure the caller sees. */
  private async withDeadline<T>(
    promise: Promise<T>,
    timeoutMs: number,
    label: string
  ): Promise<T> {
    let timeout: NodeJS.Timeout | null = null;
    const deadline = new Promise<never>((_, reject) => {
      timeout = timerRegistry.setTimeout(
        () => reject(new Error(`Timed out waiting for ${label}`)),
        timeoutMs
      );
    });
    try {
      return await Promise.race([promise, deadline]);
    } finally {
      if (timeout) timerRegistry.clearTimeout(timeout);
    }
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    label: string
  ): Promise<T | undefined> {
    let timeout: NodeJS.Timeout | null = null;

    const timeoutPromise = new Promise<undefined>((resolve) => {
      timeout = timerRegistry.setTimeout(() => {
        console.warn(
          `[RecordingService] Timed out waiting for ${label}; continuing stop flow.`
        );
        resolve(undefined);
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeout) {
        timerRegistry.clearTimeout(timeout);
      }
    }
  }

  // --- Error handling ---

  private handleAudioError(): void {
    if (this.state.status === "recording" || this.state.status === "starting") {
      // The pill just disappearing told the user nothing.
      if (this.state.status === "recording") this.emitNotice("audio_failed");
      this.stop();
    }
  }

  /** Subscribe to problems worth a notification (stream gave up, capture died). */
  onNotice(handler: (notice: RecordingNotice) => void): () => void {
    this.noticeHandlers.add(handler);
    return () => this.noticeHandlers.delete(handler);
  }

  private emitNotice(notice: RecordingNotice): void {
    for (const handler of this.noticeHandlers) {
      try {
        handler(notice);
      } catch (error) {
        console.error("[RecordingService] Notice handler error:", error);
      }
    }
  }

  private isCapturingMeeting(): boolean {
    return this.state.status === "recording" || this.state.status === "paused";
  }

  private normalizeStartError(error: unknown): RecordingStartResponse {
    if (error instanceof MeetingApiError) {
      // personal_v2 plan gates (MEETING_LIMIT_REACHED, PLAN_REQUIRED_LITE, …)
      // keep the gateway's code so the renderer opens the right paywall.
      const gateCode = error.gateway?.code;
      if (gateCode && PERSONAL_GATE_CODES.has(gateCode)) {
        return {
          success: false,
          error: error.message,
          code: gateCode,
        };
      }
      if (error.status === 409) {
        return {
          success: false,
          error: "A meeting is already being recorded.",
          code: "ALREADY_RECORDING",
          activeMeetingId: this.state.meetingId ?? undefined,
          activeMeetingName: this.state.meetingName ?? undefined,
        };
      }
      if (error.isUnauthorized()) {
        return {
          success: false,
          error: "Authentication failed. Please log in again.",
          code: "AUTHENTICATION_FAILED",
        };
      }
      if (error.isRateLimited()) {
        return {
          success: false,
          error: `Rate limited. Please try again in ${error.retryAfter ?? 60} seconds.`,
          code: "RATE_LIMITED",
        };
      }
      return {
        success: false,
        error: error.message,
        code: "MEETING_API_ERROR",
      };
    }
    if (error instanceof Error) {
      const errorWithCode = error as Error & { code?: unknown };
      const errorCode =
        typeof errorWithCode.code === "string" ? errorWithCode.code : null;

      if (/audio capture already running/i.test(error.message)) {
        return {
          success: false,
          error: "Audio capture is still active from a previous meeting.",
          code: "AUDIO_CAPTURE_RUNNING",
          activeMeetingId: this.state.meetingId ?? undefined,
          activeMeetingName: this.state.meetingName ?? undefined,
        };
      }
      if (
        /system audio capture not supported on this platform/i.test(
          error.message
        )
      ) {
        return {
          success: false,
          error:
            "System audio recording is currently available on macOS and Windows only.",
          code: "UNSUPPORTED_PLATFORM",
          platformDetails: {
            platform: process.platform,
            captureBackend: this.getCaptureBackend(),
            missingCapabilities: ["system-audio-capture"],
          },
        };
      }
      if (
        errorCode === "WINDOWS_SYSTEM_AUDIO_UNAVAILABLE" ||
        /No screen source available/i.test(error.message)
      ) {
        return {
          success: false,
          error:
            error.message ||
            "No display source was found for system audio capture on Windows.",
          code: "WINDOWS_SYSTEM_AUDIO_UNAVAILABLE",
          platformDetails: {
            platform: process.platform,
            captureBackend: this.getCaptureBackend(),
            missingCapabilities: ["screen-source"],
          },
        };
      }
      if (
        errorCode === "WINDOWS_CAPTURE_INIT_FAILED" ||
        /Windows audio capture failed to start/i.test(error.message)
      ) {
        return {
          success: false,
          error:
            error.message ||
            "Windows capture could not be initialized. Check your microphone and display capture settings, then try again.",
          code: "WINDOWS_CAPTURE_INIT_FAILED",
          platformDetails: {
            platform: process.platform,
            captureBackend: this.getCaptureBackend(),
            missingCapabilities: ["windows-capture-init"],
          },
        };
      }
      return {
        success: false,
        error: error.message,
        code: "RECORDING_START_FAILED",
      };
    }
    return {
      success: false,
      error: "Unknown error",
      code: "UNKNOWN_ERROR",
    };
  }

  /**
   * Watches the meeting window for who is shown speaking and streams it to
   * meeting-service with the audio. macOS only; a missing or failing helper
   * never affects the recording.
   */
  private startSpeakerObserver(hint: SpeakerObserverHint): void {
    if (process.platform !== "darwin") return;
    const observer = new SpeakerObserverBridge();
    observer.on("observation", (observation) => {
      this.streamClient?.sendSpeakerObservation(
        {
          app: observation.app,
          method: observation.method,
          version: app.getVersion(),
        },
        observation.event
      );
    });
    observer.start(hint);
    this.speakerObserver = observer;
  }

  // --- Lifecycle ---

  private releaseAudioBridge(): void {
    if (!this.audioBridge) return;
    this.audioBridge.removeAllListeners();
    if (this.audioBridge !== this.sharedAudioBridge) {
      this.audioBridge.destroy();
    }
    this.audioBridge = null;
  }

  private cleanup(): void {
    this.releaseAudioBridge();
    this.speakerObserver?.destroy();
    this.speakerObserver = null;
    if (this.streamClient) {
      this.streamClient.destroy();
      this.streamClient = null;
    }
    // apiClient is intentionally NOT cleaned up — reused as singleton
    this.currentMeeting = null;
    this.liveSpeakerNames = null;
    this.tokenProvider = null;
    this.modeDetector = null;
    this.audioActivity.reset();
    this.resetSourceAudioLevel();
    this.scheduledStart = null;
    this.scheduledEnd = null;
    this.twoAttendeeSpeakerAttribution = false;
    this.calendarAttendeeDetails = [];
  }

  private async discardMeeting(meetingId: string): Promise<void> {
    const client = this.apiClient;
    if (!client) return;
    try {
      await this.withDeadline(
        client.deleteMeeting(meetingId),
        10000,
        "discard unrecorded meeting"
      );
      return;
    } catch (error) {
      console.warn(
        "[RecordingService] Couldn't delete the meeting a failed start created; ending it instead:",
        error instanceof Error ? error.message : String(error)
      );
    }
    // Members can't delete meetings (and capture-owned ones can't be
    // deleted at all), so at least don't leave it "in progress".
    try {
      await this.withDeadline(
        client.endMeeting(meetingId),
        10000,
        "end unrecorded meeting"
      );
    } catch (error) {
      console.warn(
        "[RecordingService] Couldn't end the meeting a failed start created:",
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  /**
   * Where meeting ids whose end call failed are kept, so a quit or crash
   * before the retry lands is finished on the next launch.
   */
  setPendingEndStore(store: {
    load(): string[];
    save(meetingIds: string[]): void;
  }): void {
    this.pendingEndStore = store;
  }

  /**
   * Records the meeting being recorded as owed an end before a quit that
   * can't wait for the stop (system shutdown), so the next launch ends it.
   * A stop that does end it clears the mark.
   */
  markMeetingEndPending(): void {
    if (this.state.meetingId) this.rememberPendingEnd(this.state.meetingId, true);
  }

  private rememberPendingEnd(meetingId: string, pending: boolean): void {
    if (!this.pendingEndStore) return;
    try {
      const ids = new Set(this.pendingEndStore.load());
      if (pending) ids.add(meetingId);
      else ids.delete(meetingId);
      this.pendingEndStore.save([...ids].slice(-20));
    } catch (error) {
      console.warn("[RecordingService] Pending meeting-end store failed:", error);
    }
  }

  /**
   * Retries end calls left over from an earlier run, once per account per
   * launch (the store is the signed-in account's own list).
   */
  resumePendingMeetingEnds(
    accountId: string,
    baseUrl: string,
    tokenProvider: SocketGetToken
  ): void {
    if (this.resumedPendingEnds.has(accountId) || !this.pendingEndStore) return;
    this.resumedPendingEnds.add(accountId);
    let ids: string[] = [];
    try {
      ids = this.pendingEndStore.load();
    } catch {
      return;
    }
    for (const meetingId of ids) {
      console.log(`[RecordingService] Resuming end of meeting ${meetingId}`);
      this.retryEndMeeting(
        meetingId,
        new MeetingApiClient({ baseUrl, token: "" }),
        tokenProvider
      );
    }
  }

  /**
   * Ends a stopped meeting whose end call failed, retrying with backoff for
   * about half an hour. A 4xx means the server already ended it (or never
   * will), so retrying stops there.
   */
  private retryEndMeeting(
    meetingId: string,
    client: MeetingApiClient,
    tokenProvider: SocketGetToken | null,
    attempt = 1
  ): void {
    if (attempt === 1) this.rememberPendingEnd(meetingId, true);
    if (attempt > END_MEETING_RETRY_DELAYS_MS.length) {
      // Left in the store: the next launch tries again.
      console.error(
        `[RecordingService] Gave up ending meeting ${meetingId} after ${attempt - 1} retries`
      );
      return;
    }
    timerRegistry.setTimeout(() => {
      void (async () => {
        try {
          const token = await tokenProvider?.({ reason: "connect" });
          if (token) client.updateToken(token);
          await this.withDeadline(
            client.endMeeting(meetingId),
            15000,
            "meeting end API retry"
          );
          console.log(
            `[RecordingService] Ended meeting ${meetingId} on retry ${attempt}`
          );
          this.rememberPendingEnd(meetingId, false);
        } catch (error) {
          if (
            error instanceof MeetingApiError &&
            error.status >= 400 &&
            error.status < 500 &&
            error.status !== 401 &&
            error.status !== 408 &&
            error.status !== 429
          ) {
            console.warn(
              `[RecordingService] Meeting ${meetingId} end retry got ${error.status}; not retrying`
            );
            this.rememberPendingEnd(meetingId, false);
            return;
          }
          this.retryEndMeeting(meetingId, client, tokenProvider, attempt + 1);
        }
      })();
    }, END_MEETING_RETRY_DELAYS_MS[attempt - 1]);
  }

  private async resolveAccessToken(
    fallback?: string
  ): Promise<string | undefined> {
    if (!this.tokenProvider) {
      return fallback;
    }

    try {
      return (await this.tokenProvider({ reason: "connect" })) ?? fallback;
    } catch (error) {
      console.warn("[RecordingService] Failed to refresh auth token:", error);
      return fallback;
    }
  }

  private hasDanglingCapture(): boolean {
    return Boolean(
      this.audioBridge?.isCapturing() || this.sharedAudioBridge?.isCapturing()
    );
  }

  private async resetAudioBridges(): Promise<void> {
    const bridges = new Set<AudioBridge | WindowsAudioBridge>();
    if (this.audioBridge) bridges.add(this.audioBridge);
    if (this.sharedAudioBridge) bridges.add(this.sharedAudioBridge);

    for (const bridge of bridges) {
      try {
        await bridge.stop();
      } catch (error) {
        console.warn(
          "[RecordingService] Failed to stop bridge during reset:",
          error
        );
      }
      bridge.destroy();
    }

    this.audioBridge = null;
    this.sharedAudioBridge = null;
  }

  destroy(): void {
    this.stopTimer();
    if (this.sharedAudioBridge) {
      this.sharedAudioBridge.destroy();
      this.sharedAudioBridge = null;
    }
    this.cleanup();
    this.apiClient = null;
    this.chunkHandlers.clear();
    ipcBroadcaster.cleanup();
  }

  private createAudioBridge(): AudioBridge | WindowsAudioBridge {
    if (process.platform === "win32") {
      return new WindowsAudioBridge();
    }
    return new AudioBridge();
  }

  private isCapturePlatformSupported(): boolean {
    return process.platform === "darwin" || process.platform === "win32";
  }

  private getCaptureBackend():
    | "native-swift"
    | "windows-webaudio"
    | "unsupported" {
    if (process.platform === "darwin") {
      return "native-swift";
    }
    if (process.platform === "win32") {
      return "windows-webaudio";
    }
    return "unsupported";
  }

  private validateCaptureCapabilities(
    captureConfig: CaptureConfig
  ): RecordingStartResponse | null {
    if (
      !this.isCapturePlatformSupported() &&
      captureConfig.captureSystemAudio
    ) {
      return {
        success: false,
        error:
          "System audio recording is currently available on macOS and Windows only.",
        code: "UNSUPPORTED_PLATFORM",
        platformDetails: {
          platform: process.platform,
          captureBackend: this.getCaptureBackend(),
          missingCapabilities: ["system-audio-capture"],
        },
      };
    }
    return null;
  }
}

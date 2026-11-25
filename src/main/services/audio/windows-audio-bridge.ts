import { BrowserWindow, desktopCapturer } from "electron";
import { EventEmitter } from "node:events";
import type {
  AudioChunkWithData,
  AudioDevice,
  CaptureConfig,
  ChunkHeader,
  LogMessage,
  StatusResponse,
} from "./types";
import { DEFAULT_CAPTURE_CONFIG } from "./types";
import { float32ToBase64 } from "./windows-audio-sandbox";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;

type WindowsAudioBridgeEvents = {
  chunk: [AudioChunkWithData];
  status: [StatusResponse];
  devices: [AudioDevice[]];
  error: [Error];
  log: [LogMessage];
  ready: [];
  stopped: [];
};

class WindowsCaptureStartError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "WindowsCaptureStartError";
  }
}

const CAPTURE_SCRIPT = String.raw`
(() => {
  const state = {
    initialized: false,
    context: null,
    streams: { system: null, microphone: null },
    processors: { system: null, microphone: null },
    sinks: { system: null, microphone: null },
    sourceNodes: { system: null, microphone: null },
    sampleRate: 16000,
    chunkDurationMs: 500,
    buffers: { system: [], microphone: [] },
    samplesPerChunk: 8000,
    queue: [],
    running: false,
  };

  const log = (level, message) => {
    console.log(JSON.stringify({ type: 'log', level, message, timestamp: Date.now() }));
  };

  const getMediaDevices = () => {
    const mediaDevices = navigator?.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      throw new Error('MediaDevices API is unavailable in the hidden capture window.');
    }
    return mediaDevices;
  };

  const getDisplayMedia = () => {
    const mediaDevices = getMediaDevices();
    if (typeof mediaDevices.getDisplayMedia !== 'function') {
      throw new Error('Display media API is unavailable in the hidden capture window.');
    }
    return mediaDevices.getDisplayMedia.bind(mediaDevices);
  };

  const downsample = (input, inRate, outRate) => {
    if (inRate === outRate) return input;
    if (outRate > inRate) return input;

    const ratio = inRate / outRate;
    const outLength = Math.floor(input.length / ratio);
    const output = new Float32Array(outLength);

    let outIndex = 0;
    let inIndex = 0;
    while (outIndex < outLength) {
      const nextInIndex = Math.floor((outIndex + 1) * ratio);
      let sum = 0;
      let count = 0;
      for (let i = inIndex; i < nextInIndex && i < input.length; i += 1) {
        sum += input[i];
        count += 1;
      }
      output[outIndex] = count > 0 ? sum / count : 0;
      outIndex += 1;
      inIndex = nextInIndex;
    }

    return output;
  };

  const bufferToBase64 = ${float32ToBase64.toString()};

  const flushIfReady = (source) => {
    const sourceBuffer = state.buffers[source];
    if (sourceBuffer.length < state.samplesPerChunk) return;

    const chunk = sourceBuffer.splice(0, state.samplesPerChunk);
    const floatChunk = Float32Array.from(chunk);
    const bufferedMs =
      ((sourceBuffer.length + floatChunk.length) / state.sampleRate) * 1000;

    state.queue.push({
      chunk: {
        source,
        timestamp: Date.now() - bufferedMs,
        duration: state.chunkDurationMs / 1000,
        sampleRate: state.sampleRate,
        channels: 1,
        samples: floatChunk.length,
      },
      dataBase64: bufferToBase64(floatChunk),
    });
  };

  const createProcessor = (source, stream) => {
    if (!state.context) throw new Error('AudioContext not initialized');

    const sourceNode = state.context.createMediaStreamSource(stream);
    const processor = state.context.createScriptProcessor(4096, 1, 1);
    const sink = state.context.createGain();
    sink.gain.value = 0;

    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const normalized = downsample(input, state.context.sampleRate, state.sampleRate);
      const buffer = state.buffers[source];
      for (let i = 0; i < normalized.length; i += 1) {
        buffer.push(normalized[i]);
      }
      flushIfReady(source);
    };

    sourceNode.connect(processor);
    processor.connect(sink);
    sink.connect(state.context.destination);

    state.sourceNodes[source] = sourceNode;
    state.processors[source] = processor;
    state.sinks[source] = sink;
  };

  const stopStream = (source) => {
    const stream = state.streams[source];
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    state.streams[source] = null;

    const sourceNode = state.sourceNodes[source];
    if (sourceNode) sourceNode.disconnect();
    state.sourceNodes[source] = null;

    const processor = state.processors[source];
    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    state.processors[source] = null;

    const sink = state.sinks[source];
    if (sink) sink.disconnect();
    state.sinks[source] = null;

    state.buffers[source] = [];
  };

  const api = {
    async ping() {
      if (state.initialized) return true;
      state.initialized = true;
      return true;
    },

    async listDevices() {
      const devices = await getMediaDevices().enumerateDevices();
      return devices
        .filter((device) => device.kind === 'audioinput')
        .map((device) => ({
          id: device.deviceId,
          name: device.label || 'Microphone',
          isInput: true,
        }));
    },

    async start(config) {
      if (state.running) {
        throw new Error('Audio capture already running');
      }

      state.sampleRate = Number(config.sampleRate || 16000);
      state.chunkDurationMs = Number(config.chunkDurationMs || 500);
      state.samplesPerChunk = Math.max(1, Math.floor((state.sampleRate * state.chunkDurationMs) / 1000));
      state.buffers.system = [];
      state.buffers.microphone = [];
      state.queue = [];

      if (state.context) {
        await state.context.close().catch(() => undefined);
      }
      state.context = new AudioContext({ sampleRate: state.sampleRate });

      const errors = [];
      let systemStarted = false;
      let microphoneStarted = false;

      if (config.captureSystemAudio) {
        try {
          const displayStream = await getDisplayMedia()({
            video: true,
            audio: true,
          });
          const audioTracks = displayStream.getAudioTracks();
          if (audioTracks.length === 0) {
            displayStream.getTracks().forEach((track) => track.stop());
            throw new Error('No system audio track was provided by display capture.');
          }

          const systemStream = new MediaStream(audioTracks);
          displayStream
            .getVideoTracks()
            .forEach((track) => track.stop());

          state.streams.system = systemStream;
          createProcessor('system', systemStream);
          systemStarted = true;
        } catch (error) {
          errors.push('System audio: ' + (error && error.message ? error.message : String(error)));
        }
      }

      if (config.captureMicrophone) {
        try {
          const mediaDevices = getMediaDevices();
          const micConstraints = config.microphoneDeviceId
            ? { deviceId: { exact: config.microphoneDeviceId } }
            : true;

          const microphoneStream = await mediaDevices.getUserMedia({
            audio: micConstraints,
            video: false,
          });

          state.streams.microphone = microphoneStream;
          createProcessor('microphone', microphoneStream);
          microphoneStarted = true;
        } catch (error) {
          errors.push('Microphone: ' + (error && error.message ? error.message : String(error)));
        }
      }

      const failedSources = [];
      if (config.captureSystemAudio && !systemStarted) {
        failedSources.push('system');
      }
      if (config.captureMicrophone && !microphoneStarted) {
        failedSources.push('microphone');
      }

      if (failedSources.length > 0) {
        stopStream('system');
        stopStream('microphone');
        if (state.context) {
          await state.context.close().catch(() => undefined);
        }
        state.context = null;
        state.running = false;
        state.queue = [];
        return {
          status: 'stopped',
          isCapturing: false,
          error: errors.length > 0 ? errors.join('; ') : 'Windows audio capture failed to start',
          code:
            failedSources.length === 1 && failedSources[0] === 'system'
              ? 'WINDOWS_SYSTEM_AUDIO_UNAVAILABLE'
              : 'WINDOWS_CAPTURE_INIT_FAILED',
        };
      }

      const captureActive = systemStarted || microphoneStarted;
      state.running = captureActive;

      return {
        status: 'capturing',
        isCapturing: captureActive,
        error: errors.length > 0 ? errors.join('; ') : undefined,
      };
    },

    drain() {
      if (state.queue.length === 0) return [];
      const chunks = state.queue;
      state.queue = [];
      return chunks;
    },

    async stop() {
      stopStream('system');
      stopStream('microphone');
      if (state.context) {
        await state.context.close().catch(() => undefined);
      }
      state.context = null;
      state.running = false;
      state.queue = [];
      return { status: 'stopped', isCapturing: false };
    },
  };

  window.__collabuteWindowsCapture = api;
  return true;
})();
`;

export class WindowsAudioBridge extends EventEmitter<WindowsAudioBridgeEvents> {
  private window: BrowserWindow | null = null;
  private isRunning = false;
  private isDestroyed = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private consecutivePollFailures = 0;

  hasProcess(): boolean {
    return (
      !this.isDestroyed && this.window != null && !this.window.isDestroyed()
    );
  }

  isCapturing(): boolean {
    return !this.isDestroyed && this.isRunning;
  }

  async warmup(): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("WindowsAudioBridge has been destroyed");
    }
    await this.ensureWindow();
    await this.invokeInWindow<boolean>("ping");
    this.emit("ready");
  }

  async start(config: CaptureConfig = DEFAULT_CAPTURE_CONFIG): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("WindowsAudioBridge has been destroyed");
    }
    if (this.isRunning) {
      throw new Error("Audio capture already running");
    }

    await this.ensureWindow();
    await this.invokeInWindow<boolean>("ping");
    const status = await this.invokeInWindow<StatusResponse>("start", config);
    this.emit("status", status);

    if (!status.isCapturing) {
      throw new WindowsCaptureStartError(
        status.code || "WINDOWS_CAPTURE_INIT_FAILED",
        status.error || "Windows audio capture failed to start"
      );
    }

    this.isRunning = true;
    this.consecutivePollFailures = 0;
    this.startPolling();
  }

  /**
   * Placeholder for dynamic capture reconfiguration. Windows bridge does not
   * yet stop individual streams mid-capture; native support needs to land
   * alongside the macOS binary changes.
   */
  async updateConfig(partial: Partial<CaptureConfig>): Promise<void> {
    if (this.isDestroyed || !this.window || !this.isRunning) {
      console.warn(
        "[WindowsAudioBridge] updateConfig called while not running; ignoring"
      );
      return;
    }
    console.warn(
      "[WindowsAudioBridge] updateConfig is not yet implemented on Windows; partial=",
      partial
    );
  }

  async stop(): Promise<void> {
    if (this.isDestroyed || !this.window || !this.isRunning) return;

    try {
      const status = await this.invokeInWindow<StatusResponse>("stop");
      this.emit("status", status);
    } catch (error) {
      this.emit(
        "error",
        error instanceof Error ? error : new Error(String(error))
      );
    }

    this.isRunning = false;
    this.stopPolling();
    this.emit("stopped");
  }

  async listDevices(): Promise<AudioDevice[]> {
    if (this.isDestroyed) {
      throw new Error("WindowsAudioBridge has been destroyed");
    }

    await this.ensureWindow();
    await this.invokeInWindow<boolean>("ping");
    const devices = await this.invokeInWindow<AudioDevice[]>("listDevices");
    this.emit("devices", devices);
    return devices;
  }

  private startPolling(): void {
    if (this.pollTimer) return;

    this.pollTimer = setInterval(() => {
      void this.pollChunks();
    }, 200);
  }

  private stopPolling(): void {
    if (!this.pollTimer) return;
    clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private async pollChunks(): Promise<void> {
    if (!this.window || this.window.isDestroyed() || !this.isRunning) {
      return;
    }

    try {
      const chunks =
        await this.invokeInWindow<
          Array<{ chunk: ChunkHeader["chunk"]; dataBase64: string }>
        >("drain");

      if (!Array.isArray(chunks) || chunks.length === 0) {
        this.consecutivePollFailures = 0;
        return;
      }

      this.consecutivePollFailures = 0;
      for (const item of chunks) {
        const buffer = Buffer.from(item.dataBase64, "base64");
        this.emit("chunk", { chunk: item.chunk, data: buffer });
      }
    } catch (error) {
      this.consecutivePollFailures += 1;
      if (this.consecutivePollFailures >= 3) {
        this.handleCaptureWindowFailure(
          new Error(
            `Windows capture renderer stopped responding after ${this.consecutivePollFailures} polling failures: ${
              error instanceof Error ? error.message : String(error)
            }`
          )
        );
      }
    }
  }

  private handleCaptureWindowFailure(error: Error): void {
    if (this.isDestroyed) return;

    const wasRunning = this.isRunning;
    this.isRunning = false;
    this.consecutivePollFailures = 0;
    this.stopPolling();

    if (this.listenerCount("error") > 0) {
      this.emit("error", error);
    } else {
      console.error("[WindowsAudioBridge]", error.message);
    }

    if (wasRunning) {
      this.emit("status", {
        status: "stopped",
        isCapturing: false,
        error: error.message,
        code: "WINDOWS_CAPTURE_RENDERER_FAILED",
      });
      this.emit("stopped");
    }

    const failedWindow = this.window;
    this.window = null;
    if (failedWindow && !failedWindow.isDestroyed()) {
      failedWindow.destroy();
    }
  }

  private async ensureWindow(): Promise<void> {
    if (this.window && !this.window.isDestroyed()) {
      return;
    }

    this.window = new BrowserWindow({
      show: false,
      width: 1,
      height: 1,
      frame: false,
      transparent: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
      },
    });

    this.window.on("closed", () => {
      this.window = null;
      this.isRunning = false;
      this.consecutivePollFailures = 0;
      this.stopPolling();
    });

    this.window.on("unresponsive", () => {
      this.handleCaptureWindowFailure(
        new Error("Windows capture renderer became unresponsive")
      );
    });

    this.window.webContents.on("render-process-gone", (_event, details) => {
      this.handleCaptureWindowFailure(
        new Error(
          `Windows capture renderer exited (${details.reason}, code ${details.exitCode})`
        )
      );
    });

    this.window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    this.window.webContents.on("will-navigate", (event, url) => {
      if (url !== this.getCaptureWindowUrl()) {
        event.preventDefault();
      }
    });

    this.window.webContents.session.setDisplayMediaRequestHandler(
      async (_request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({
            types: ["screen"],
            thumbnailSize: { width: 1, height: 1 },
          });
          const source = sources[0];
          if (!source) {
            callback({});
            return;
          }
          callback({ video: source, audio: "loopback" });
        } catch {
          callback({});
        }
      }
    );

    try {
      await this.window.loadURL(this.getCaptureWindowUrl());
      await this.window.webContents.executeJavaScript(CAPTURE_SCRIPT, true);
    } catch (error) {
      const failedWindow = this.window;
      this.window = null;
      if (failedWindow && !failedWindow.isDestroyed()) {
        failedWindow.destroy();
      }
      throw error;
    }

    const handleConsoleMessage = (
      event: Electron.Event<Electron.WebContentsConsoleMessageEventParams>
    ) => {
      try {
        const payload = JSON.parse(event.message) as LogMessage;
        if (payload.type === "log") {
          this.emit("log", payload);
        }
      } catch {
        // Ignore non-JSON logs from the hidden capture window.
      }
    };

    this.window.webContents.on("console-message", handleConsoleMessage);
  }

  private getCaptureWindowUrl(): string {
    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      return new URL(
        "windows-capture.html",
        MAIN_WINDOW_VITE_DEV_SERVER_URL
      ).toString();
    }
    return "collabute-app://./windows-capture.html";
  }

  private async invokeInWindow<T>(
    method: string,
    ...args: unknown[]
  ): Promise<T> {
    if (!this.window || this.window.isDestroyed()) {
      throw new Error("Windows capture window is not available");
    }

    const serializedArgs = JSON.stringify(args);
    const script = `window.__collabuteWindowsCapture.${method}.apply(window.__collabuteWindowsCapture, ${serializedArgs})`;

    return this.window.webContents.executeJavaScript(
      script,
      true
    ) as Promise<T>;
  }

  destroy(): void {
    if (this.isDestroyed) return;

    this.isDestroyed = true;
    this.stopPolling();

    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy();
    }

    this.window = null;
    this.isRunning = false;
    this.consecutivePollFailures = 0;
    this.removeAllListeners();
  }
}

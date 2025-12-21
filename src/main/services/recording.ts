import { BrowserWindow } from 'electron'
import type { RecordingState, TranscriptSegment } from '../../shared/types'
import { IPC_CHANNELS } from '../../shared/types'
import { AudioBridge } from './audio/audio-bridge'
import type { AudioChunkWithData, CaptureConfig } from './audio/types'
import { DEFAULT_CAPTURE_CONFIG } from './audio/types'
import { AudioStreamClient } from './websocket/audio-stream-client'

export type ChunkHandler = (chunk: AudioChunkWithData) => void

export interface RecordingOptions {
  captureConfig?: Partial<CaptureConfig>
  serverUrl?: string
  token?: string
  enableStreaming?: boolean
}

export class RecordingService {
  private state: RecordingState = {
    status: 'idle',
    meetingId: null,
    meetingName: null,
    startTime: null,
    elapsedSeconds: 0,
    isPaused: false,
    audioLevel: 0,
  }

  private timerInterval: NodeJS.Timeout | null = null
  private audioBridge: AudioBridge | null = null
  private streamClient: AudioStreamClient | null = null
  private chunkHandlers: Set<ChunkHandler> = new Set()

  getState(): RecordingState {
    return { ...this.state }
  }

  onChunk(handler: ChunkHandler): () => void {
    this.chunkHandlers.add(handler)
    return () => this.chunkHandlers.delete(handler)
  }

  async start(meetingId: string, options: RecordingOptions = {}): Promise<{ success: boolean; error?: string }> {
    if (this.state.status === 'recording') {
      return { success: false, error: 'Already recording' }
    }

    const {
      captureConfig,
      serverUrl,
      token,
      enableStreaming = true,
    } = options

    this.updateState({
      status: 'starting',
      meetingId,
      meetingName: `Meeting ${meetingId.slice(-6)}`,
    })

    try {
      if (enableStreaming && serverUrl && token) {
        this.streamClient = new AudioStreamClient()
        
        this.streamClient.on('transcription', (segment) => {
          this.broadcastTranscription(segment as TranscriptSegment)
        })

        this.streamClient.on('error', (error) => {
          console.error('[RecordingService] Stream error:', error.message)
        })

        this.streamClient.on('disconnected', () => {
          console.warn('[RecordingService] Stream disconnected')
        })

        await this.streamClient.connect({
          serverUrl,
          token,
          meetingId,
        })
      }

      this.audioBridge = new AudioBridge()

      this.audioBridge.on('chunk', (chunkWithData) => {
        this.handleAudioChunk(chunkWithData)
      })

      this.audioBridge.on('error', (error) => {
        console.error('[RecordingService] Audio error:', error.message)
        this.handleAudioError()
      })

      this.audioBridge.on('log', (log) => {
        if (log.level === 'error') {
          console.error('[CollabuteAudio]', log.message)
        }
      })

      const finalCaptureConfig: CaptureConfig = {
        ...DEFAULT_CAPTURE_CONFIG,
        ...captureConfig,
      }

      await this.audioBridge.start(finalCaptureConfig)

      this.updateState({
        status: 'recording',
        startTime: Date.now(),
        elapsedSeconds: 0,
        isPaused: false,
      })

      this.startTimer()

      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('[RecordingService] Failed to start:', message)

      this.updateState({
        status: 'idle',
        meetingId: null,
        meetingName: null,
      })

      this.cleanup()

      return { success: false, error: message }
    }
  }

  async stop(): Promise<{ success: boolean }> {
    if (this.state.status !== 'recording' && this.state.status !== 'paused') {
      return { success: false }
    }

    this.stopTimer()
    this.updateState({ status: 'stopping' })

    try {
      if (this.audioBridge) {
        await this.audioBridge.stop()
      }
    } catch (error) {
      console.error('[RecordingService] Error stopping audio:', error)
    }

    try {
      if (this.streamClient) {
        await this.streamClient.disconnect()
      }
    } catch (error) {
      console.error('[RecordingService] Error disconnecting stream:', error)
    }

    this.cleanup()

    this.updateState({
      status: 'idle',
      meetingId: null,
      meetingName: null,
      startTime: null,
      elapsedSeconds: 0,
      isPaused: false,
      audioLevel: 0,
    })

    return { success: true }
  }

  async pause(): Promise<{ success: boolean }> {
    if (this.state.status !== 'recording') {
      return { success: false }
    }

    this.stopTimer()
    this.updateState({ status: 'paused', isPaused: true })

    return { success: true }
  }

  async resume(): Promise<{ success: boolean }> {
    if (this.state.status !== 'paused') {
      return { success: false }
    }

    this.updateState({ status: 'recording', isPaused: false })
    this.startTimer()

    return { success: true }
  }

  async listAudioDevices() {
    const bridge = new AudioBridge()
    try {
      const devices = await bridge.listDevices()
      bridge.destroy()
      return devices
    } catch (error) {
      bridge.destroy()
      throw error
    }
  }

  isStreaming(): boolean {
    return this.streamClient?.getIsConnected() ?? false
  }

  getPendingChunks(): number {
    return this.streamClient?.getPendingChunksCount() ?? 0
  }

  private handleAudioChunk(chunkWithData: AudioChunkWithData): void {
    const rmsLevel = this.calculateRmsLevel(chunkWithData.data)
    this.updateState({ audioLevel: rmsLevel })
    this.broadcastAudioLevel(rmsLevel)

    if (this.streamClient?.getIsConnected()) {
      this.streamClient.sendChunk(chunkWithData)
    }

    this.chunkHandlers.forEach((handler) => {
      try {
        handler(chunkWithData)
      } catch (error) {
        console.error('[RecordingService] Chunk handler error:', error)
      }
    })

    this.broadcastAudioChunk(chunkWithData)
  }

  private broadcastAudioLevel(level: number): void {
    const windows = BrowserWindow.getAllWindows()
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUDIO_LEVEL, level)
    })
  }

  private calculateRmsLevel(buffer: Buffer): number {
    const floatArray = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4)
    let sum = 0
    for (let i = 0; i < floatArray.length; i++) {
      sum += floatArray[i] * floatArray[i]
    }
    const rms = Math.sqrt(sum / floatArray.length)
    return Math.min(1, rms * 3)
  }

  private handleAudioError(): void {
    if (this.state.status === 'recording' || this.state.status === 'starting') {
      this.stop()
    }
  }

  private startTimer(): void {
    this.timerInterval = setInterval(() => {
      this.updateState({
        elapsedSeconds: this.state.elapsedSeconds + 1,
      })
    }, 1000)
  }

  private stopTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }
  }

  private updateState(partial: Partial<RecordingState>): void {
    this.state = { ...this.state, ...partial }
    this.broadcastState()
  }

  private broadcastState(): void {
    const windows = BrowserWindow.getAllWindows()
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.RECORDING_STATE_CHANGED, this.state)
    })
  }

  private broadcastAudioChunk(chunkWithData: AudioChunkWithData): void {
    const windows = BrowserWindow.getAllWindows()
    const metadata = {
      source: chunkWithData.chunk.source,
      timestamp: chunkWithData.chunk.timestamp,
      duration: chunkWithData.chunk.duration,
      sampleRate: chunkWithData.chunk.sampleRate,
      samples: chunkWithData.chunk.samples,
    }
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUDIO_CHUNK, metadata)
    })
  }

  private broadcastTranscription(segment: TranscriptSegment): void {
    const windows = BrowserWindow.getAllWindows()
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.TRANSCRIPTION_UPDATE, segment)
    })
  }

  private cleanup(): void {
    if (this.audioBridge) {
      this.audioBridge.destroy()
      this.audioBridge = null
    }
    if (this.streamClient) {
      this.streamClient.destroy()
      this.streamClient = null
    }
  }

  destroy(): void {
    this.stopTimer()
    this.cleanup()
    this.chunkHandlers.clear()
  }
}

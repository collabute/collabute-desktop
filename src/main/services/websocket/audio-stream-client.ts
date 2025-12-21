import { io, Socket } from 'socket.io-client'
import { EventEmitter } from 'node:events'
import type { AudioChunkWithData } from '../audio/types'
import { WS_EVENTS } from '../../../shared/types'

interface TranscriptionSegment {
  id: string
  text: string
  speaker: 'me' | 'them' | 'unknown'
  startTime: number
  endTime: number
  confidence: number
  isFinal: boolean
}

type AudioStreamEvents = {
  connected: []
  disconnected: []
  error: [Error]
  transcription: [TranscriptionSegment]
  chunkAcknowledged: [{ sequenceNumber: number }]
}

interface AudioStreamConfig {
  serverUrl: string
  token: string
  meetingId: string
}

export class AudioStreamClient extends EventEmitter<AudioStreamEvents> {
  private socket: Socket | null = null
  private config: AudioStreamConfig | null = null
  private sequenceNumber = 0
  private isConnected = false
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private pendingChunks: Map<number, AudioChunkWithData> = new Map()

  async connect(config: AudioStreamConfig): Promise<void> {
    if (this.socket?.connected) {
      return
    }

    this.config = config
    this.sequenceNumber = 0
    this.pendingChunks.clear()

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Connection timeout'))
      }, 10000)

      this.socket = io(config.serverUrl, {
        path: '/ws',
        transports: ['websocket'],
        auth: { token: config.token },
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      })

      this.socket.on('connect', () => {
        clearTimeout(timeout)
        this.isConnected = true
        this.reconnectAttempts = 0
        this.joinMeeting()
        this.emit('connected')
        resolve()
      })

      this.socket.on('disconnect', (reason) => {
        this.isConnected = false
        this.emit('disconnected')
        console.log('[AudioStreamClient] Disconnected:', reason)
      })

      this.socket.on('connect_error', (error) => {
        clearTimeout(timeout)
        this.reconnectAttempts++
        
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
          this.emit('error', new Error(`Connection failed: ${error.message}`))
          reject(error)
        }
      })

      this.setupEventHandlers()
    })
  }

  private setupEventHandlers(): void {
    if (!this.socket) return

    this.socket.on(WS_EVENTS.SERVER.AUDIO_CHUNK_RECEIVED, (data: { sequenceNumber: number }) => {
      this.pendingChunks.delete(data.sequenceNumber)
      this.emit('chunkAcknowledged', data)
    })

    this.socket.on(WS_EVENTS.SERVER.REALTIME_TRANSCRIPT, (segment: TranscriptionSegment) => {
      this.emit('transcription', segment)
    })

    this.socket.on(WS_EVENTS.SERVER.TRANSCRIPTION_PROGRESS, (data: { segment?: TranscriptionSegment }) => {
      if (data.segment) {
        this.emit('transcription', data.segment)
      }
    })

    this.socket.on(WS_EVENTS.SERVER.TRANSCRIPTION_COMPLETE, (data: { segment?: TranscriptionSegment } | TranscriptionSegment) => {
      const segment = 'segment' in data && data.segment ? data.segment : data as TranscriptionSegment
      this.emit('transcription', { ...segment, isFinal: true })
    })

    this.socket.on(WS_EVENTS.SERVER.ERROR, (error: { message: string }) => {
      this.emit('error', new Error(error.message))
    })
  }

  private joinMeeting(): void {
    if (!this.socket || !this.config) return

    this.socket.emit(WS_EVENTS.CLIENT.MEETING_JOIN, {
      meetingId: this.config.meetingId,
    })
  }

  sendChunk(chunkWithData: AudioChunkWithData): void {
    if (!this.socket?.connected || !this.config) {
      console.warn('[AudioStreamClient] Not connected, dropping chunk')
      return
    }

    const sequenceNumber = this.sequenceNumber++
    const { chunk, data } = chunkWithData

    const payload = {
      meetingId: this.config.meetingId,
      sequenceNumber,
      source: chunk.source,
      timestamp: chunk.timestamp,
      duration: chunk.duration,
      sampleRate: chunk.sampleRate,
      channels: chunk.channels,
      samples: chunk.samples,
      data: data.toString('base64'),
    }

    this.pendingChunks.set(sequenceNumber, chunkWithData)

    this.socket.emit('audio:chunk', payload)

    if (this.pendingChunks.size > 50) {
      const oldestKey = this.pendingChunks.keys().next().value
      if (oldestKey !== undefined) {
        this.pendingChunks.delete(oldestKey)
      }
    }
  }

  async disconnect(): Promise<void> {
    if (!this.socket) return

    if (this.config) {
      this.socket.emit(WS_EVENTS.CLIENT.MEETING_LEAVE, {
        meetingId: this.config.meetingId,
      })
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.forceDisconnect()
        resolve()
      }, 2000)

      this.socket?.once('disconnect', () => {
        clearTimeout(timeout)
        this.cleanup()
        resolve()
      })

      this.socket?.disconnect()
    })
  }

  private forceDisconnect(): void {
    this.socket?.disconnect()
    this.cleanup()
  }

  private cleanup(): void {
    this.socket?.removeAllListeners()
    this.socket = null
    this.config = null
    this.isConnected = false
    this.sequenceNumber = 0
    this.pendingChunks.clear()
  }

  getIsConnected(): boolean {
    return this.isConnected
  }

  getPendingChunksCount(): number {
    return this.pendingChunks.size
  }

  destroy(): void {
    this.forceDisconnect()
    this.removeAllListeners()
  }
}

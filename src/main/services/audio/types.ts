export type AudioSource = 'system' | 'microphone'

export interface AudioChunk {
  source: AudioSource
  timestamp: number
  duration: number
  sampleRate: number
  channels: number
  samples: number
}

export interface AudioChunkWithData {
  chunk: AudioChunk
  data: Buffer
}

export interface CaptureConfig {
  sampleRate: number
  chunkDurationMs: number
  captureSystemAudio: boolean
  captureMicrophone: boolean
  microphoneDeviceId?: string
  enableEchoCancellation: boolean
  enableNoiseSuppression: boolean
  enableAutoGainControl: boolean
}

export interface AudioDevice {
  id: string
  name: string
  isInput: boolean
}

export interface ChunkHeader {
  type: 'chunk'
  chunk: AudioChunk
  dataLength: number
}

export interface StatusResponse {
  status: string
  isCapturing: boolean
  error?: string
}

export interface DeviceListResponse {
  devices: AudioDevice[]
}

export interface LogMessage {
  type: 'log'
  level: 'info' | 'error' | 'debug'
  message: string
  timestamp: number
}

export const DEFAULT_CAPTURE_CONFIG: CaptureConfig = {
  sampleRate: 16000,
  chunkDurationMs: 500,
  captureSystemAudio: true,
  captureMicrophone: true,
  enableEchoCancellation: true,
  enableNoiseSuppression: true,
  enableAutoGainControl: true,
}

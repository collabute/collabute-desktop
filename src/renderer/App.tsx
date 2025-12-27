import { useEffect, useState, useRef, useCallback } from 'react'
import type {
  PermissionState,
  RecordingState,
  TranscriptSegment,
  QAStreamEvent,
  AuthUser,
} from '../shared/types'
import type {} from '../shared/types/preload'

export function App() {
  const [permissions, setPermissions] = useState<PermissionState | null>(null)
  const [recording, setRecording] = useState<RecordingState | null>(null)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    async function initialize() {
      try {
        const [permState, authUser, authenticated] = await Promise.all([
          window.collabute.permissions.check(),
          window.collabute.auth.getUser(),
          window.collabute.auth.isAuthenticated(),
        ])
        setPermissions(permState)
        setUser(authUser)
        setIsAuthenticated(authenticated)
      } catch (error) {
        console.error('Failed to initialize:', error)
      } finally {
        setLoading(false)
      }
    }

    initialize()

    const unsubRecording = window.collabute.recording.onStateChanged((state) => {
      setRecording(state)
    })

    const unsubLogin = window.collabute.auth.onLogin(({ user: authUser }) => {
      setUser(authUser)
      setIsAuthenticated(true)
      setAuthError(null)
    })

    const unsubLogout = window.collabute.auth.onLogout(() => {
      setUser(null)
      setIsAuthenticated(false)
    })

    const unsubAuthError = window.collabute.auth.onError((error) => {
      setAuthError(error.message)
    })

    return () => {
      unsubRecording()
      unsubLogin()
      unsubLogout()
      unsubAuthError()
    }
  }, [])

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-950">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-700 border-t-white" />
          <p className="text-sm text-neutral-400">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-white">
      <header className="drag-region flex h-12 items-center justify-between border-b border-neutral-800 px-4">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500" />
          <span className="text-sm font-medium">Collabute</span>
        </div>
        <div className="flex items-center gap-3">
          {recording?.status === 'recording' && (
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              <span className="text-xs text-neutral-400">Recording</span>
            </div>
          )}
          {isAuthenticated && user && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400">{user.email}</span>
              <button
                onClick={() => window.collabute.auth.logout()}
                className="text-xs text-neutral-500 hover:text-neutral-300"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
        {!isAuthenticated ? (
          <LoginScreen authError={authError} />
        ) : (
          <>
            <div className="flex flex-col items-center gap-2">
              <h1 className="text-2xl font-semibold">Welcome to Collabute</h1>
              <p className="text-neutral-400">
                AI-powered meeting transcription and task extraction
              </p>
            </div>

            {permissions && (
              <div className="flex flex-col gap-2 rounded-lg bg-neutral-900 p-4">
                <h2 className="text-sm font-medium text-neutral-300">Permissions</h2>
                <div className="flex gap-4">
                  <PermissionBadge label="Microphone" status={permissions.microphone} permissionType="microphone" />
                  <PermissionBadge label="Screen" status={permissions.screen} permissionType="screen" />
                </div>
              </div>
            )}

            <MeetingControls recording={recording} />
          </>
        )}
      </main>
    </div>
  )
}

function LoginScreen({ authError }: { authError: string | null }) {
  const [isLoggingIn, setIsLoggingIn] = useState(false)

  const handleLogin = async () => {
    setIsLoggingIn(true)
    try {
      await window.collabute.auth.login()
    } catch (error) {
      console.error('Login failed:', error)
    } finally {
      setIsLoggingIn(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <div className="h-16 w-16 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500" />
        <h1 className="text-2xl font-semibold">Welcome to Collabute</h1>
        <p className="text-neutral-400">Sign in to start recording meetings</p>
      </div>

      {authError && (
        <div className="rounded-lg bg-red-900/30 px-4 py-2 text-sm text-red-400">
          {authError}
        </div>
      )}

      <button
        onClick={handleLogin}
        disabled={isLoggingIn}
        className="flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-medium transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoggingIn ? (
          <>
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            Opening browser...
          </>
        ) : (
          'Sign in with WorkOS'
        )}
      </button>

      <p className="text-xs text-neutral-500">
        Your browser will open to complete authentication
      </p>
    </div>
  )
}

function PermissionBadge({ 
  label, 
  status, 
  permissionType 
}: { 
  label: string
  status: string
  permissionType: 'microphone' | 'screen' | 'camera' | 'accessibility'
}) {
  const isGranted = status === 'granted'
  const [isRequesting, setIsRequesting] = useState(false)

  const handleRequestPermission = async () => {
    setIsRequesting(true)
    try {
      await window.collabute.permissions.request(permissionType)
    } catch (error) {
      console.error('Failed to request permission:', error)
    } finally {
      setIsRequesting(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <div
        className={`h-2 w-2 rounded-full ${
          isGranted ? 'bg-green-500' : 'bg-amber-500'
        }`}
      />
      <span className="text-xs text-neutral-400">{label}</span>
      {!isGranted && (
        <button
          onClick={handleRequestPermission}
          disabled={isRequesting}
          className="ml-1 text-xs text-violet-400 hover:text-violet-300 disabled:opacity-50"
        >
          {isRequesting ? '...' : 'Grant'}
        </button>
      )}
    </div>
  )
}

interface AudioDevice {
  deviceId: string
  label: string
}

function AudioLevelBars({ level, isActive }: { level: number; isActive: boolean }) {
  const BAR_COUNT = 12
  const clampedLevel = Math.min(1, Math.max(0, level))
  const [barHeights, setBarHeights] = useState<number[]>(Array(BAR_COUNT).fill(0.1))

  useEffect(() => {
    if (!isActive || clampedLevel < 0.01) {
      setBarHeights(Array(BAR_COUNT).fill(0.1))
      return
    }

    const interval = setInterval(() => {
      setBarHeights(
        Array.from({ length: BAR_COUNT }, (_, i) => {
          const position = i / (BAR_COUNT - 1)
          const centerDistance = Math.abs(position - 0.5) * 2
          const baseHeight = 0.3 + (1 - centerDistance) * 0.7
          const jitter = Math.random() * 0.15
          return Math.max(0.1, clampedLevel * baseHeight + jitter * clampedLevel)
        })
      )
    }, 80)

    return () => clearInterval(interval)
  }, [clampedLevel, isActive])

  const getBarColor = (height: number): string => {
    if (height < 0.2) return 'bg-neutral-600'
    if (height < 0.4) return 'bg-green-500'
    if (height < 0.7) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  return (
    <div className="flex h-16 items-end justify-center gap-1">
      {barHeights.map((height, i) => (
        <div
          key={i}
          className={`w-2 rounded-t transition-all duration-100 ${getBarColor(height)}`}
          style={{ height: `${height * 100}%` }}
        />
      ))}
    </div>
  )
}

function AudioInputSelector({
  devices,
  selectedDeviceId,
  onDeviceChange,
  disabled,
}: {
  devices: AudioDevice[]
  selectedDeviceId: string
  onDeviceChange: (deviceId: string) => void
  disabled: boolean
}) {
  return (
    <div className="w-full">
      <label className="mb-1 block text-xs text-neutral-400">Audio Input</label>
      <select
        value={selectedDeviceId}
        onChange={(e) => onDeviceChange(e.target.value)}
        disabled={disabled}
        className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">Default Microphone</option>
        {devices.map((device) => (
          <option key={device.deviceId} value={device.deviceId}>
            {device.label || `Microphone ${device.deviceId.slice(0, 8)}`}
          </option>
        ))}
      </select>
    </div>
  )
}

function AudioSourceIndicators({ audioLevel }: { audioLevel: number }) {
  const isActive = audioLevel > 0.01

  return (
    <div className="flex gap-4">
      <div className="flex items-center gap-2">
        <div
          className={`h-2 w-2 rounded-full transition-colors ${
            isActive ? 'bg-green-500' : 'bg-neutral-600'
          }`}
        />
        <span className="text-xs text-neutral-400">System Audio</span>
      </div>
      <div className="flex items-center gap-2">
        <div
          className={`h-2 w-2 rounded-full transition-colors ${
            isActive ? 'bg-green-500' : 'bg-neutral-600'
          }`}
        />
        <span className="text-xs text-neutral-400">Microphone</span>
      </div>
    </div>
  )
}

function MeetingControls({ recording }: { recording: RecordingState | null }) {
  const [audioUpdateCount, setAudioUpdateCount] = useState(0)
  const [realtimeLevel, setRealtimeLevel] = useState(0)
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [enableStreaming, setEnableStreaming] = useState(true)
  const [meetingTitle, setMeetingTitle] = useState('')
  const [transcripts, setTranscripts] = useState<TranscriptSegment[]>([])
  const [qaQuestion, setQaQuestion] = useState('')
  const [qaAnswer, setQaAnswer] = useState('')
  const [qaLoading, setQaLoading] = useState(false)
  const transcriptRef = useRef<HTMLDivElement>(null)

  const isRecording = recording?.status === 'recording'
  const isProcessing =
    recording?.status === 'processing' ||
    recording?.status === 'starting' ||
    recording?.status === 'stopping'

  useEffect(() => {
    async function loadAudioDevices() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const audioInputs = devices
          .filter((d) => d.kind === 'audioinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }))
        setAudioDevices(audioInputs)
      } catch (error) {
        console.error('Failed to enumerate audio devices:', error)
      }
    }
    loadAudioDevices()

    navigator.mediaDevices.addEventListener('devicechange', loadAudioDevices)
    return () => navigator.mediaDevices.removeEventListener('devicechange', loadAudioDevices)
  }, [])

  useEffect(() => {
    const unsubscribe = window.collabute.recording.onAudioLevel((level) => {
      setRealtimeLevel(level)
      if (level > 0) {
        setAudioUpdateCount((prev) => prev + 1)
      }
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const unsubscribe = window.collabute.transcription.onUpdate((segment) => {
      setTranscripts((prev) => {
        const existing = prev.findIndex((s) => s.id === segment.id)
        if (existing >= 0) {
          const updated = [...prev]
          updated[existing] = segment
          return updated
        }
        return [...prev, segment]
      })
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight
    }
  }, [transcripts])

  useEffect(() => {
    if (recording?.status === 'starting') {
      setAudioUpdateCount(0)
      setTranscripts([])
      setQaAnswer('')
    }
  }, [recording?.status])

  // Q&A stream handler
  useEffect(() => {
    const unsubscribe = window.collabute.qa.onStream((event: QAStreamEvent) => {
      switch (event.type) {
        case 'chunk':
          setQaAnswer((prev) => prev + (event.content ?? ''))
          break
        case 'done':
          setQaLoading(false)
          break
        case 'error':
          setQaLoading(false)
          console.error('Q&A error:', event.error)
          break
      }
    })

    return () => unsubscribe()
  }, [])

  const handleStartRecording = async () => {
    // Check and request microphone permission before starting
    const permissions = await window.collabute.permissions.check()
    
    if (permissions.microphone !== 'granted') {
      console.log('Requesting microphone permission...')
      const micStatus = await window.collabute.permissions.request('microphone')
      if (micStatus !== 'granted') {
        console.error('Microphone permission denied')
        return
      }
    }

    // Optionally check screen recording permission for system audio
    if (permissions.screen !== 'granted') {
      console.log('Requesting screen recording permission...')
      await window.collabute.permissions.request('screen')
      // Don't block on screen permission - system audio is optional
    }

    const result = await window.collabute.recording.start({
      title: meetingTitle || undefined,
      enableStreaming,
    })

    if (!result.success) {
      console.error('Failed to start recording:', result.error)
    }
  }

  const handleStopRecording = async () => {
    await window.collabute.recording.stop()
  }

  const handleAskQuestion = useCallback(async () => {
    if (!qaQuestion.trim() || !recording?.meetingId) return

    setQaLoading(true)
    setQaAnswer('')

    const result = await window.collabute.qa.askQuestion(recording.meetingId, {
      question: qaQuestion,
      contextMinutes: 10,
    })

    if (!result.success) {
      console.error('Q&A failed:', result.error)
      setQaLoading(false)
    }

    setQaQuestion('')
  }, [qaQuestion, recording?.meetingId])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const displayLevel = realtimeLevel || recording?.audioLevel || 0

  return (
    <div className="flex flex-col items-center gap-4">
      {isRecording && recording && (
        <>
          <div className="flex items-center gap-3 rounded-lg bg-neutral-900 px-4 py-2">
            <div className="h-3 w-3 animate-pulse rounded-full bg-red-500" />
            <span className="font-mono text-lg">{formatTime(recording.elapsedSeconds)}</span>
            {recording.meetingName && (
              <span className="text-sm text-neutral-400">{recording.meetingName}</span>
            )}
          </div>

          <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-neutral-900 p-4">
            <AudioLevelBars level={displayLevel} isActive={audioUpdateCount > 0} />

            <div className="flex items-center justify-between border-t border-neutral-800 pt-3">
              <AudioSourceIndicators audioLevel={displayLevel} />
            </div>

            <div className="flex items-center justify-between border-t border-neutral-800 pt-3">
              <span className="text-xs text-neutral-400">Audio Updates</span>
              <span className="font-mono text-sm text-neutral-300">{audioUpdateCount}</span>
            </div>
          </div>

          {enableStreaming && (
            <>
              <div className="w-full max-w-sm rounded-lg bg-neutral-900 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-300">Live Transcript</span>
                  <span className="text-xs text-neutral-500">{transcripts.length} segments</span>
                </div>
                <div
                  ref={transcriptRef}
                  className="h-32 overflow-y-auto rounded border border-neutral-800 bg-neutral-950 p-2"
                >
                  {transcripts.length === 0 ? (
                    <p className="text-center text-xs text-neutral-500">Waiting for speech...</p>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {transcripts.map((segment) => (
                        <p
                          key={segment.id}
                          className={`text-xs ${
                            segment.isFinal ? 'text-white' : 'text-neutral-400 italic'
                          }`}
                        >
                          <span className="mr-1 text-violet-400">[{segment.speaker}]</span>
                          {segment.text}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full max-w-sm rounded-lg bg-neutral-900 p-4">
                <div className="mb-2 text-xs font-medium text-neutral-300">Ask Q&A</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={qaQuestion}
                    onChange={(e) => setQaQuestion(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAskQuestion()}
                    placeholder="Ask about this meeting..."
                    disabled={qaLoading}
                    className="flex-1 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
                  />
                  <button
                    onClick={handleAskQuestion}
                    disabled={qaLoading || !qaQuestion.trim()}
                    className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {qaLoading ? '...' : 'Ask'}
                  </button>
                </div>
                {qaAnswer && (
                  <div className="mt-3 rounded border border-neutral-800 bg-neutral-950 p-2 text-xs text-neutral-300">
                    {qaAnswer}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {!isRecording && (
        <div className="flex w-full max-w-md flex-col gap-4 rounded-lg bg-neutral-900 p-4">
          <div className="w-full">
            <label className="mb-1 block text-xs text-neutral-400">Meeting Title</label>
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Weekly Standup"
              disabled={isProcessing}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-violet-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <AudioInputSelector
            devices={audioDevices}
            selectedDeviceId={selectedDeviceId}
            onDeviceChange={setSelectedDeviceId}
            disabled={isProcessing}
          />

          <div className="flex items-center justify-between border-t border-neutral-800 pt-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={enableStreaming}
                onChange={(e) => setEnableStreaming(e.target.checked)}
                disabled={isProcessing}
                className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-violet-500 focus:ring-violet-500"
              />
              <span className="text-sm text-neutral-300">Live Transcription</span>
            </label>
            {enableStreaming && <span className="text-xs text-green-500">Using env config</span>}
          </div>
        </div>
      )}

      <div className="flex gap-3">
        {!isRecording ? (
          <button
            disabled={isProcessing}
            onClick={handleStartRecording}
            className="flex items-center gap-2 rounded-lg bg-red-600 px-6 py-3 text-sm font-medium transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div className="h-3 w-3 rounded-full bg-white" />
            Start Recording
          </button>
        ) : (
          <button
            disabled={isProcessing}
            onClick={handleStopRecording}
            className="flex items-center gap-2 rounded-lg bg-neutral-700 px-6 py-3 text-sm font-medium transition-colors hover:bg-neutral-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div className="h-3 w-3 rounded bg-white" />
            Stop Recording
          </button>
        )}
      </div>

      {isProcessing && <p className="text-sm text-neutral-400">Processing...</p>}
    </div>
  )
}

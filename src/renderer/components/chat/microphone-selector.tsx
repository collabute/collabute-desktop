import { useState, useEffect, useCallback, useRef } from 'react'
import type { AudioDevice } from '../../../shared/types'

interface MicrophoneSelectorProps {
  disabled?: boolean
  onDeviceSelect?: (device: AudioDevice | null) => void
}

export function MicrophoneSelector({
  disabled = false,
  onDeviceSelect,
}: MicrophoneSelectorProps) {
  const [devices, setDevices] = useState<AudioDevice[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const fetchDevices = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const allDevices = await window.collabute.audio.listDevices()
      // Filter to only input devices (microphones)
      const inputDevices = allDevices.filter((d) => d.isInput)
      setDevices(inputDevices)

      // Auto-select first device if none selected
      if (!selectedDeviceId && inputDevices.length > 0) {
        setSelectedDeviceId(inputDevices[0].id)
        onDeviceSelect?.(inputDevices[0])
      }
    } catch (err) {
      setError('Failed to load devices')
      console.error('[MicrophoneSelector] Error fetching devices:', err)
    } finally {
      setIsLoading(false)
    }
  }, [selectedDeviceId, onDeviceSelect])

  // Fetch devices on mount
  useEffect(() => {
    fetchDevices()
  }, [fetchDevices])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleDeviceSelect = (device: AudioDevice) => {
    setSelectedDeviceId(device.id)
    onDeviceSelect?.(device)
    setIsOpen(false)
  }

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId)

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={disabled || isLoading}
        className="flex h-10 items-center gap-2 rounded-full bg-neutral-800 px-3 text-sm text-neutral-300 transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
        aria-label="Select microphone"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <MicrophoneIcon />
        <span className="max-w-[120px] truncate">
          {isLoading ? 'Loading...' : selectedDevice?.name ?? 'Select mic'}
        </span>
        <ChevronIcon isOpen={isOpen} />
      </button>

      {isOpen && (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-64 rounded-lg border border-neutral-700 bg-neutral-900 py-1 shadow-lg">
          <div className="flex items-center justify-between border-b border-neutral-700 px-3 py-2">
            <span className="text-xs font-medium text-neutral-400">Microphones</span>
            <button
              type="button"
              onClick={fetchDevices}
              disabled={isLoading}
              className="text-xs text-violet-400 hover:text-violet-300 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {error && (
            <div className="px-3 py-2 text-xs text-red-400">{error}</div>
          )}

          {devices.length === 0 && !error && !isLoading && (
            <div className="px-3 py-2 text-xs text-neutral-500">
              No microphones found
            </div>
          )}

          <ul role="listbox" className="max-h-48 overflow-y-auto">
            {devices.map((device) => (
              <li key={device.id} role="option" aria-selected={device.id === selectedDeviceId}>
                <button
                  type="button"
                  onClick={() => handleDeviceSelect(device)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
                    device.id === selectedDeviceId
                      ? 'bg-violet-600/20 text-violet-300'
                      : 'text-neutral-300 hover:bg-neutral-800'
                  }`}
                >
                  {device.id === selectedDeviceId && <CheckIcon />}
                  <span className={device.id === selectedDeviceId ? '' : 'pl-5'}>
                    {device.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function MicrophoneIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  )
}

function ChevronIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg className="h-4 w-4 text-violet-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

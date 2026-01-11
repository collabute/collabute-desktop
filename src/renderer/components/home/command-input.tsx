import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Sparkles, Workflow, Send, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";
import type { RecordingState, AudioDevice } from "../../../shared/types";

interface CommandInputProps {
  recording: RecordingState | null;
  isLoading?: boolean;
  onSend: (message: string) => void;
  onStartRecording: (microphoneDeviceId?: string) => void;
  onStopRecording: () => void;
  className?: string;
}

export function CommandInput({
  recording,
  isLoading = false,
  onSend,
  onStartRecording,
  onStopRecording,
  className,
}: CommandInputProps) {
  const [input, setInput] = useState("");
  const [selectedMic, setSelectedMic] = useState<AudioDevice | null>(null);
  const [showMicMenu, setShowMicMenu] = useState(false);
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const micMenuRef = useRef<HTMLDivElement>(null);

  const isRecording = recording?.status === "recording";
  const isProcessing =
    recording?.status === "starting" || recording?.status === "stopping";
  const audioLevel = recording?.audioLevel ?? 0;

  // Fetch audio devices
  const fetchDevices = useCallback(async () => {
    setIsLoadingDevices(true);
    try {
      const allDevices = await window.collabute.audio.listDevices();
      const inputDevices = allDevices.filter((d) => d.isInput);
      setDevices(inputDevices);
      if (!selectedMic && inputDevices.length > 0) {
        setSelectedMic(inputDevices[0]);
      }
    } catch (error) {
      console.error("[CommandInput] Error fetching devices:", error);
    } finally {
      setIsLoadingDevices(false);
    }
  }, [selectedMic]);

  useEffect(() => {
    fetchDevices();
  }, []);

  // Close mic menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (micMenuRef.current && !micMenuRef.current.contains(e.target as Node)) {
        setShowMicMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isLoading) return;
      onSend(trimmed);
      setInput("");
    },
    [input, isLoading, onSend]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  const handleRecordingToggle = useCallback(() => {
    if (isProcessing) return;
    if (isRecording) {
      onStopRecording();
    } else {
      onStartRecording(selectedMic?.id);
    }
  }, [isRecording, isProcessing, onStartRecording, onStopRecording, selectedMic]);

  const handleMicSelect = useCallback((device: AudioDevice) => {
    setSelectedMic(device);
    setShowMicMenu(false);
  }, []);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className={cn("border-t border-border p-4 relative z-10", className)}>
      <div className="max-w-3xl mx-auto relative">
        <form onSubmit={handleSubmit} className="relative">
          <div className="relative bg-card border border-border rounded-xl">
            {/* Main input row */}
            <div className="flex items-center gap-2 p-3">
              {/* Attachment button */}
              <button
                type="button"
                className="p-1.5 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
              >
                <span className="text-lg leading-none">+</span>
              </button>

              {/* Text input */}
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isRecording
                    ? "Ask about this meeting..."
                    : "Ask about meetings, tickets, decisions..."
                }
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                disabled={isLoading}
              />

              {/* Recording controls - only show start button when not recording */}
              {!isRecording && (
                <RecordingButton
                  isProcessing={isProcessing}
                  onStart={handleRecordingToggle}
                />
              )}

              {/* Send button */}
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className={cn(
                  "p-2 rounded-lg transition-colors",
                  input.trim() && !isLoading
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "text-muted-foreground cursor-not-allowed"
                )}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {/* Footer row */}
            <div className="flex items-center gap-3 px-3 pb-3 text-xs text-muted-foreground overflow-visible">
              {/* Microphone selector */}
              <div ref={micMenuRef} className="relative" style={{ zIndex: showMicMenu ? 9999 : 'auto' }}>
                <button
                  type="button"
                  onClick={() => setShowMicMenu(!showMicMenu)}
                  disabled={isRecording || isProcessing}
                  className={cn(
                    "flex items-center gap-1.5 px-2 py-1 rounded-md transition-colors",
                    isRecording || isProcessing
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:bg-muted hover:text-foreground"
                  )}
                >
                  <MicrophoneIcon className="w-3.5 h-3.5" />
                  <span className="max-w-[100px] truncate">
                    {selectedMic?.name ?? "Select mic"}
                  </span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {showMicMenu && (
                  <MicrophoneMenu
                    devices={devices}
                    selectedId={selectedMic?.id ?? null}
                    onSelect={handleMicSelect}
                    onRefresh={fetchDevices}
                    isLoading={isLoadingDevices}
                  />
                )}
              </div>

              <div className="h-3 w-px bg-border" />

              <button
                type="button"
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                Quick Actions
              </button>

              <button
                type="button"
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <Workflow className="w-3 h-3" />
                Workflows
              </button>

              <span className="ml-auto flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">⌘</kbd>
                <span>+</span>
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">R</kbd>
                <span>to record</span>
              </span>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// Simple recording button component
interface RecordingButtonProps {
  isProcessing: boolean;
  onStart: () => void;
}

function RecordingButton({ isProcessing, onStart }: RecordingButtonProps) {
  if (isProcessing) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted text-muted-foreground">
        <div className="w-3.5 h-3.5 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
        <span className="text-xs">Processing...</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onStart}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      title="Start recording (⌘R)"
    >
      <RecordIcon className="w-4 h-4" />
      <span className="text-xs">Record</span>
    </button>
  );
}

// Microphone dropdown menu
interface MicrophoneMenuProps {
  devices: AudioDevice[];
  selectedId: string | null;
  onSelect: (device: AudioDevice) => void;
  onRefresh: () => void;
  isLoading: boolean;
}

function MicrophoneMenu({ devices, selectedId, onSelect, onRefresh, isLoading }: MicrophoneMenuProps) {
  return (
    <div className="absolute bottom-full left-0 mb-2 w-56 rounded-lg border border-border bg-card shadow-xl z-[9999]">
      <div className="flex items-center justify-between p-2 border-b border-border">
        <span className="text-xs font-medium text-muted-foreground">
          Select Microphone
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="text-xs text-primary hover:text-primary/80 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? "Loading..." : "Refresh"}
        </button>
      </div>
      <div className="max-h-48 overflow-y-auto p-1">
        {devices.length === 0 ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">
            No microphones found
          </div>
        ) : (
          devices.map((device) => (
            <button
              key={device.id}
              type="button"
              onClick={() => onSelect(device)}
              className={cn(
                "w-full flex items-center gap-2 px-3 py-2 text-left text-sm rounded-md transition-colors",
                device.id === selectedId
                  ? "bg-primary/10 text-primary"
                  : "text-foreground hover:bg-muted"
              )}
            >
              {device.id === selectedId && <CheckIcon className="w-3.5 h-3.5" />}
              <span className={device.id === selectedId ? "" : "pl-5"}>
                {device.name}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

// Icons
function MicrophoneIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function RecordIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

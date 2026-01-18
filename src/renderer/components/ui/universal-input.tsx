import {
  useState,
  useRef,
  useCallback,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils";

type InputContext = "home" | "recording" | "meeting" | "general";

interface UniversalInputProps {
  context: InputContext;
  placeholder?: string;
  isLoading?: boolean;
  onSend: (message: string) => void;
  // Recording-specific
  isRecording?: boolean;
  recordingTime?: string;
  audioLevel?: number;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  onMicSelect?: () => void;
  onShowTranscript?: () => void;
  // Quick action button
  quickAction?: {
    label: string;
    icon?: ReactNode;
    onClick: () => void;
  };
  className?: string;
}

export function UniversalInput({
  context,
  placeholder,
  isLoading = false,
  onSend,
  isRecording = false,
  recordingTime,
  audioLevel = 0,
  onStartRecording,
  onStopRecording,
  onMicSelect,
  onShowTranscript,
  quickAction,
  className,
}: UniversalInputProps) {
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const defaultPlaceholder = getDefaultPlaceholder(context, isRecording);

  const handleSubmit = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setInput("");
  }, [input, isLoading, onSend]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleLeftButtonClick = () => {
    if (isRecording) {
      onStopRecording?.();
    } else if (context === "home") {
      onStartRecording?.();
    }
  };

  return (
    <div
      className={cn(
        "flex items-center gap-2 h-12 px-3 rounded-full",
        "bg-neutral-900 border border-neutral-800",
        "transition-colors focus-within:border-neutral-700",
        className
      )}
    >
      {/* Left section: Mic/Recording indicator */}
      <LeftSection
        context={context}
        isRecording={isRecording}
        recordingTime={recordingTime}
        audioLevel={audioLevel}
        onMicSelect={onMicSelect}
        onClick={handleLeftButtonClick}
      />

      {/* Divider */}
      <div className="w-px h-5 bg-neutral-800" />

      {/* Input */}
      <input
        ref={inputRef}
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || defaultPlaceholder}
        disabled={isLoading}
        className="flex-1 bg-transparent text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none disabled:opacity-50"
      />

      {/* Right section: Quick action or Send */}
      <RightSection
        input={input}
        isLoading={isLoading}
        quickAction={quickAction}
        onShowTranscript={onShowTranscript}
        isRecording={isRecording}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

// Left section component
function LeftSection({
  context,
  isRecording,
  recordingTime,
  audioLevel,
  onMicSelect,
  onClick,
}: {
  context: InputContext;
  isRecording: boolean;
  recordingTime?: string;
  audioLevel: number;
  onMicSelect?: () => void;
  onClick: () => void;
}) {
  if (isRecording) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-2 text-red-400 hover:text-red-300 transition-colors"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
        </span>
        <span className="text-sm font-medium tabular-nums">{recordingTime}</span>
        <AudioWaveform level={audioLevel} />
      </button>
    );
  }

  if (context === "home") {
    return (
      <button
        type="button"
        onClick={onMicSelect || onClick}
        className="flex items-center gap-1 text-neutral-400 hover:text-neutral-200 transition-colors"
      >
        <MicIcon className="w-4 h-4" />
        <ChevronDownIcon className="w-3 h-3" />
      </button>
    );
  }

  // Meeting or general context
  return (
    <div className="text-neutral-500">
      <ChatIcon className="w-4 h-4" />
    </div>
  );
}

// Right section component
function RightSection({
  input,
  isLoading,
  quickAction,
  onShowTranscript,
  isRecording,
  onSubmit,
}: {
  input: string;
  isLoading: boolean;
  quickAction?: { label: string; icon?: ReactNode; onClick: () => void };
  onShowTranscript?: () => void;
  isRecording: boolean;
  onSubmit: () => void;
}) {
  const hasInput = input.trim().length > 0;

  // Show send button when typing
  if (hasInput) {
    return (
      <button
        type="button"
        onClick={onSubmit}
        disabled={isLoading}
        className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-50 transition-colors"
      >
        {isLoading ? <LoadingSpinner /> : <SendIcon className="w-4 h-4" />}
      </button>
    );
  }

  // Show transcript button when recording
  if (isRecording && onShowTranscript) {
    return (
      <button
        type="button"
        onClick={onShowTranscript}
        className="flex items-center gap-1.5 px-3 h-8 rounded-full text-sm text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
      >
        <TranscriptIcon className="w-4 h-4" />
        <span>Transcript</span>
      </button>
    );
  }

  // Show quick action if provided
  if (quickAction) {
    return (
      <button
        type="button"
        onClick={quickAction.onClick}
        className="flex items-center gap-1.5 px-3 h-8 rounded-full text-sm text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
      >
        {quickAction.icon}
        <span>{quickAction.label}</span>
      </button>
    );
  }

  // Show keyboard shortcut hint
  return (
    <span className="text-xs text-neutral-600 px-2">⌘K</span>
  );
}

// Audio waveform visualization
function AudioWaveform({ level }: { level: number }) {
  const bars = [0.3, 0.5, 0.8, 0.6, 0.4];
  const clampedLevel = Math.min(1, Math.max(0, level));

  return (
    <div className="flex items-center gap-0.5 h-4">
      {bars.map((baseHeight, i) => {
        const height = baseHeight * (0.3 + clampedLevel * 0.7);
        return (
          <div
            key={i}
            className="w-0.5 bg-red-400 rounded-full transition-all duration-75"
            style={{ height: `${height * 100}%` }}
          />
        );
      })}
    </div>
  );
}

// Helper function
function getDefaultPlaceholder(context: InputContext, isRecording: boolean): string {
  if (isRecording) return "Ask about this meeting...";
  
  switch (context) {
    case "home":
      return "Ask anything or start recording...";
    case "meeting":
      return "Ask about this meeting...";
    case "recording":
      return "Ask about this meeting...";
    default:
      return "Ask anything...";
  }
}

// Icons
function MicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
      <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function ChatIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22L11 13L2 9L22 2Z" />
    </svg>
  );
}

function TranscriptIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function LoadingSpinner() {
  return (
    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
  );
}

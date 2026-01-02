import { useState, useCallback, useRef, useEffect } from "react";
import type { RecordingState, AudioDevice } from "../../../shared/types";
import { MicrophoneSelector } from "./microphone-selector";

interface ChatInputProps {
  recording: RecordingState | null;
  isLoading: boolean;
  onSend: (message: string) => void;
  onStartRecording: (microphoneDeviceId?: string) => void;
  onStopRecording: () => void;
}

export function ChatInput({
  recording,
  isLoading,
  onSend,
  onStartRecording,
  onStopRecording,
}: ChatInputProps) {
  const [input, setInput] = useState("");
  const [selectedMic, setSelectedMic] = useState<AudioDevice | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isRecording = recording?.status === "recording";
  const isProcessing =
    recording?.status === "starting" || recording?.status === "stopping";
  const audioLevel = recording?.audioLevel ?? 0;

  const handleSubmit = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    onSend(trimmed);
    setInput("");
  }, [input, isLoading, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  const handleRecordingClick = useCallback(() => {
    if (isProcessing) return;

    if (isRecording) {
      onStopRecording();
    } else {
      onStartRecording(selectedMic?.id);
    }
  }, [
    isRecording,
    isProcessing,
    onStartRecording,
    onStopRecording,
    selectedMic,
  ]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleMicSelect = useCallback((device: AudioDevice | null) => {
    setSelectedMic(device);
    console.log("[ChatInput] Selected microphone:", device?.name ?? "none");
  }, []);

  return (
    <div className="sticky bottom-0 border-t border-neutral-800 bg-neutral-950 px-4 py-4">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        {/* Microphone Selector */}
        <MicrophoneSelector
          disabled={isRecording || isProcessing}
          onDeviceSelect={handleMicSelect}
        />

        {/* Recording Indicator */}
        <RecordingIndicator
          isRecording={isRecording}
          isProcessing={isProcessing}
          audioLevel={audioLevel}
          onClick={handleRecordingClick}
        />

        {/* Input Field */}
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about this meeting..."
            disabled={isLoading}
            className="w-full rounded-full border border-neutral-700 bg-neutral-900 px-4 py-3 pr-12 text-sm text-white placeholder:text-neutral-500 focus:border-violet-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        {/* Send Button */}
        <button
          onClick={handleSubmit}
          disabled={!input.trim() || isLoading}
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-violet-600 text-white transition-all hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send message"
        >
          {isLoading ? <LoadingSpinner /> : <SendIcon />}
        </button>
      </div>
    </div>
  );
}

interface RecordingIndicatorProps {
  isRecording: boolean;
  isProcessing: boolean;
  audioLevel: number;
  onClick: () => void;
}

function RecordingIndicator({
  isRecording,
  isProcessing,
  audioLevel,
  onClick,
}: RecordingIndicatorProps) {
  return (
    <button
      onClick={onClick}
      disabled={isProcessing}
      className="flex h-10 items-center gap-2 rounded-full bg-neutral-800 px-3 transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
      aria-label={isRecording ? "Stop recording" : "Start recording"}
    >
      {isProcessing ? (
        <LoadingSpinner />
      ) : isRecording ? (
        <>
          <AudioLevelBars level={audioLevel} />
          <StopIcon />
        </>
      ) : (
        <PlayIcon />
      )}
    </button>
  );
}

interface AudioLevelBarsProps {
  level: number;
}

function AudioLevelBars({ level }: AudioLevelBarsProps) {
  // Clamp level between 0 and 1
  const clampedLevel = Math.min(1, Math.max(0, level));

  // Generate heights for 3 bars with slight variation
  const getBarHeight = (index: number): number => {
    const baseHeight = 0.3;
    const maxAddition = 0.7;
    // Create wave effect with offset per bar
    const offset = index * 0.2;
    const jitter = Math.sin(Date.now() / 100 + offset * 10) * 0.1;
    return (
      baseHeight + clampedLevel * maxAddition * (0.7 + jitter + index * 0.1)
    );
  };

  return (
    <div className="flex h-4 items-end gap-0.5">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-1 rounded-full bg-green-500 transition-all duration-100"
          style={{
            height: `${getBarHeight(i) * 100}%`,
            minHeight: "4px",
          }}
        />
      ))}
    </div>
  );
}

function PlayIcon() {
  return (
    <svg
      className="h-5 w-5 text-neutral-300"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      className="h-4 w-4 text-red-500"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
    </svg>
  );
}

function LoadingSpinner() {
  return (
    <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-500 border-t-white" />
  );
}

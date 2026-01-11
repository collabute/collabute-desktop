import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
  type HTMLAttributes,
} from "react";
import { cn } from "../../lib/utils";
import type { RecordingState, AudioDevice } from "../../../shared/types";
import { MicrophoneSelector } from "./microphone-selector";
import { TranscriptPopover } from "./transcript-popover";

type ChatStatus = "idle" | "submitted" | "streaming" | "error";

interface PromptInputProps extends Omit<
  HTMLAttributes<HTMLFormElement>,
  "onSubmit"
> {
  recording: RecordingState | null;
  isLoading: boolean;
  onSend: (message: string) => void;
  onStartRecording: (microphoneDeviceId?: string) => void;
  onStopRecording: () => void;
}

export function PromptInput({
  recording,
  isLoading,
  onSend,
  onStartRecording,
  onStopRecording,
  className,
  ...props
}: PromptInputProps) {
  const [input, setInput] = useState("");
  const [selectedMic, setSelectedMic] = useState<AudioDevice | null>(null);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const transcriptButtonRef = useRef<HTMLButtonElement>(null);

  const isRecording = recording?.status === "recording";
  const isProcessing =
    recording?.status === "starting" || recording?.status === "stopping";
  const audioLevel = recording?.audioLevel ?? 0;

  const status: ChatStatus = isLoading ? "streaming" : "idle";

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isLoading) return;
      onSend(trimmed);
      setInput("");
    },
    [input, isLoading, onSend],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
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

  const handleMicSelect = useCallback((device: AudioDevice | null) => {
    setSelectedMic(device);
    console.log("[PromptInput] Selected microphone:", device?.name ?? "none");
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [input]);

  // Focus input on mount
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // Close transcript popover when recording stops
  useEffect(() => {
    if (!isRecording) {
      setIsTranscriptOpen(false);
    }
  }, [isRecording]);

  return (
    <div
      className={cn(
        "relative border-t border-neutral-800 bg-neutral-950 p-4",
        className,
      )}
    >
      {/* Transcript Popover */}
      <TranscriptPopover
        isOpen={isTranscriptOpen}
        onClose={() => setIsTranscriptOpen(false)}
        anchorRef={transcriptButtonRef}
      />

      <form onSubmit={handleSubmit} className="mx-auto max-w-3xl" {...props}>
        <div className="relative flex flex-col rounded-xl border border-neutral-700 bg-neutral-900 shadow-lg transition-colors focus-within:border-violet-500/50">
          {/* Textarea */}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about this meeting..."
            disabled={isLoading}
            rows={1}
            className="max-h-48 min-h-[56px] w-full resize-none bg-transparent px-4 py-4 text-sm text-white placeholder:text-neutral-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          {/* Footer with tools and submit */}
          <div className="flex items-center justify-between border-t border-neutral-800 px-3 py-2">
            <div className="flex items-center gap-1">
              {/* Microphone Selector */}
              <MicrophoneSelector
                disabled={isRecording || isProcessing}
                onDeviceSelect={handleMicSelect}
              />

              {/* Recording Button */}
              <RecordingButton
                isRecording={isRecording}
                isProcessing={isProcessing}
                audioLevel={audioLevel}
                onToggleRecording={handleRecordingClick}
                onToggleTranscript={() => setIsTranscriptOpen((prev) => !prev)}
                transcriptButtonRef={transcriptButtonRef}
              />
            </div>

            {/* Submit Button */}
            <SubmitButton
              disabled={!input.trim() || isLoading}
              status={status}
            />
          </div>
        </div>
      </form>
    </div>
  );
}

// Recording button component
interface RecordingButtonProps {
  isRecording: boolean;
  isProcessing: boolean;
  audioLevel: number;
  onToggleRecording: () => void;
  onToggleTranscript: () => void;
  transcriptButtonRef: React.RefObject<HTMLButtonElement>;
}

function RecordingButton({
  isRecording,
  isProcessing,
  audioLevel,
  onToggleRecording,
  onToggleTranscript,
  transcriptButtonRef,
}: RecordingButtonProps) {
  if (isProcessing) {
    return (
      <div className="flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium text-neutral-400">
        <LoadingSpinner />
      </div>
    );
  }

  if (!isRecording) {
    return (
      <button
        type="button"
        onClick={onToggleRecording}
        className="flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200 transition-all"
        aria-label="Start recording"
      >
        <PlayIcon />
        <span className="text-xs">Record</span>
      </button>
    );
  }

  // Recording state: show audio level indicator (clickable for transcript) + stop button
  return (
    <div className="flex items-center gap-1">
      {/* Audio level indicator - click to show transcript */}
      <button
        ref={transcriptButtonRef}
        type="button"
        onClick={onToggleTranscript}
        className="flex h-8 items-center gap-2 rounded-lg px-2 text-sm font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all"
        aria-label="Show live transcript"
        title="Show live transcript"
      >
        <AudioLevelBars level={audioLevel} />
        <span className="text-xs">Recording</span>
        <TranscriptIcon />
      </button>

      {/* Stop button */}
      <button
        type="button"
        onClick={onToggleRecording}
        className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-all"
        aria-label="Stop recording"
        title="Stop recording"
      >
        <StopIcon />
      </button>
    </div>
  );
}

// Submit button component
interface SubmitButtonProps {
  disabled: boolean;
  status: ChatStatus;
}

function SubmitButton({ disabled, status }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg transition-all",
        disabled
          ? "cursor-not-allowed text-neutral-600"
          : "bg-violet-600 text-white hover:bg-violet-500",
      )}
      aria-label="Send message"
    >
      {status === "streaming" || status === "submitted" ? (
        <LoadingSpinner />
      ) : (
        <SendIcon />
      )}
    </button>
  );
}

// Audio level bars
interface AudioLevelBarsProps {
  level: number;
}

function AudioLevelBars({ level }: AudioLevelBarsProps) {
  const clampedLevel = Math.min(1, Math.max(0, level));

  return (
    <div className="flex h-4 items-end gap-0.5">
      {[0, 1, 2].map((i) => {
        const baseHeight = 0.3;
        const maxAddition = 0.7;
        const offset = i * 0.2;
        const jitter = Math.sin(Date.now() / 100 + offset * 10) * 0.1;
        const height =
          baseHeight + clampedLevel * maxAddition * (0.7 + jitter + i * 0.1);

        return (
          <div
            key={i}
            className="w-1 rounded-full bg-red-400 transition-all duration-100"
            style={{
              height: `${height * 100}%`,
              minHeight: "4px",
            }}
          />
        );
      })}
    </div>
  );
}

// Icons
function PlayIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22L11 13L2 9L22 2Z" />
    </svg>
  );
}

function LoadingSpinner() {
  return (
    <div className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-500 border-t-current" />
  );
}

function TranscriptIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M4 6h16M4 12h16M4 18h10" strokeLinecap="round" />
    </svg>
  );
}

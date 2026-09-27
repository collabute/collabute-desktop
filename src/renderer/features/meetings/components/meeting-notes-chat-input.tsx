import type { RecordingState } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";

interface MeetingNotesChatInputProps {
  isLoading: boolean;
  onSend: (message: string) => void;
  onStop?: () => void;
  prefillMessage?: string;
  prefillNonce?: number;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  className?: string;
}

export function MeetingNotesChatInput({
  isLoading,
  onSend,
  onStop,
  prefillMessage,
  prefillNonce,
  recording,
  onStartRecording,
  onStopRecording,
  className,
}: MeetingNotesChatInputProps) {
  const showRecording = Boolean(onStartRecording && onStopRecording);

  return (
    <EnhancedChatInput
      recording={recording ?? null}
      isLoading={isLoading}
      onSend={(message) => onSend(message)}
      onStopGenerating={onStop}
      onStartRecording={onStartRecording}
      onStopRecording={onStopRecording}
      contextType="meeting"
      showRecording={showRecording}
      showAttachments={false}
      showCommands={false}
      showSuggestions={false}
      showSpeechInput
      showFooterHints={false}
      placeholder="Ask about this meeting..."
      prefillMessage={prefillMessage}
      prefillNonce={prefillNonce}
      className={cn("bg-transparent p-0", className)}
    />
  );
}

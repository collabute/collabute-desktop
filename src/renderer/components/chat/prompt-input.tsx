import { useCallback } from "react";
import { cn } from "../../lib/utils";
import type { RecordingState } from "../../../shared/types";
import { EnhancedChatInput } from "./enhanced-input/enhanced-chat-input";

interface PromptInputProps {
  recording: RecordingState | null;
  isLoading: boolean;
  onSend: (message: string) => void;
  onStartRecording: () => void; // Simplified - no deviceId parameter
  onStopRecording: () => void;
  className?: string;
}

export function PromptInput({
  recording,
  isLoading,
  onSend,
  onStartRecording,
  onStopRecording,
  className,
}: PromptInputProps) {
  const handleSend = useCallback(
    (message: string, _attachments?: File[]) => {
      // For now, attachments are not yet supported in the backend
      // Will be implemented in Phase 4
      onSend(message);
    },
    [onSend],
  );

  return (
    <EnhancedChatInput
      recording={recording}
      isLoading={isLoading}
      onSend={handleSend}
      onStartRecording={onStartRecording}
      onStopRecording={onStopRecording}
      contextType="meeting"
      meetingId={null} // Will be passed from parent component
      showRecording={true}
      showAttachments={true}
      showCommands={true}
      showSuggestions={true}
      placeholder="Ask about this meeting..."
      className={cn("relative", className)}
    />
  );
}

import { useCallback } from "react";
import { cn } from "../../lib/utils";
import type { RecordingState } from "../../../shared/types";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";

interface CommandInputProps {
  recording: RecordingState | null;
  isLoading?: boolean;
  onSend: (message: string) => void;
  onStartRecording: () => void; // Simplified - no deviceId parameter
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
      contextType="home"
      showRecording={true}
      showAttachments={true}
      showCommands={true}
      showSuggestions={true}
      className={cn("relative z-10", className)}
    />
  );
}

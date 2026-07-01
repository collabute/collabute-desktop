import { useCallback } from "react";
import { cn } from "@renderer/lib/utils";
import type { RecordingState } from "@shared/types";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";

interface CommandInputProps {
  recording: RecordingState | null;
  isLoading?: boolean;
  onSend: (
    message: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => void;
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
    (message: string, attachments?: File[], options?: ChatSendOptions) => {
      onSend(message, attachments, options);
    },
    [onSend]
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

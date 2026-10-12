import { useCallback, type ReactNode } from "react";
import type { RecordingState } from "@shared/types";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import type {
  RedirectHomeChatContext,
  RedirectToHomeChatHandler,
} from "@renderer/features/chat/lib/redirect-home-chat";

interface HomeRedirectChatInputProps {
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  placeholder?: string;
  className?: string;
  redirectContext?: RedirectHomeChatContext;
  topContent?: ReactNode;
}

export function HomeRedirectChatInput({
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
  placeholder = t("Ask anything"),
  className,
  redirectContext,
  topContent,
}: HomeRedirectChatInputProps) {
  const handleSend = useCallback(
    (message: string, attachments?: File[], options?: ChatSendOptions) => {
      void onRedirectToHomeChat(message, attachments, options, redirectContext);
    },
    [onRedirectToHomeChat, redirectContext]
  );

  const showRecording = Boolean(onStartRecording && onStopRecording);

  return (
    <EnhancedChatInput
      recording={recording ?? null}
      isLoading={false}
      onSend={handleSend}
      onStartRecording={onStartRecording}
      onStopRecording={onStopRecording}
      contextType="home"
      showRecording={showRecording}
      showAttachments
      showCommands
      showSuggestions={false}
      showSpeechInput
      showFooterHints={false}
      placeholder={placeholder}
      className={cn("bg-transparent p-0", className)}
      topContent={topContent}
    />
  );
}

import { memo } from "react";
import type { RecordingState } from "@shared/types";
import { HomeRedirectChatInput } from "@renderer/features/chat/components/home-redirect-chat-input";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";

interface FloatingAskBarProps {
  /** What to ask about here: "Ask about this task…". */
  placeholder: string;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

/**
 * The composer that floats at the bottom of a page (Tasks, a task, Routines,
 * a routine). Questions open in Home chat.
 */
export const FloatingAskBar = memo(function FloatingAskBar({
  placeholder,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: FloatingAskBarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        <HomeRedirectChatInput
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
          placeholder={placeholder}
        />
      </div>
    </div>
  );
});

import { memo } from "react";
import type { RecordingState } from "@shared/types";
import { HomeRedirectChatInput } from "@renderer/features/chat/components/home-redirect-chat-input";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";

interface TasksAiBarProps {
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

export const TasksAiBar = memo(function TasksAiBar({
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: TasksAiBarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        <HomeRedirectChatInput
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
          placeholder="Ask AI about your tasks…"
        />
      </div>
    </div>
  );
});

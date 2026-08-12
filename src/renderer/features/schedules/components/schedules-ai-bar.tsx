import { memo } from "react";
import type { RecordingState } from "@shared/types";
import { HomeRedirectChatInput } from "@renderer/features/chat/components/home-redirect-chat-input";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";

interface SchedulesAiBarProps {
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

export const SchedulesAiBar = memo(function SchedulesAiBar({
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: SchedulesAiBarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        <HomeRedirectChatInput
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
          placeholder="Describe an automation, e.g. every Monday summarize my open tasks…"
        />
      </div>
    </div>
  );
});

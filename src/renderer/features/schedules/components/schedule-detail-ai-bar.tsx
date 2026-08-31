import { memo } from "react";
import type { RecordingState } from "@shared/types";
import { HomeRedirectChatInput } from "@renderer/features/chat/components/home-redirect-chat-input";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";

interface ScheduleDetailAiBarProps {
  scheduleId: string;
  scheduleName: string;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

export const ScheduleDetailAiBar = memo(function ScheduleDetailAiBar({
  scheduleId,
  scheduleName,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: ScheduleDetailAiBarProps) {
  const handleRedirect: RedirectToHomeChatHandler = (
    message,
    attachments,
    options
  ) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    void onRedirectToHomeChat(
      `Regarding my routine "${scheduleName}": ${trimmed}`,
      attachments,
      options,
      { scheduleId }
    );
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        <HomeRedirectChatInput
          onRedirectToHomeChat={handleRedirect}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
          placeholder="Ask about this routine…"
        />
      </div>
    </div>
  );
});

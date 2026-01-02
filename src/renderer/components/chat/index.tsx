import { useCallback, useEffect, useState } from "react";
import type { RecordingState } from "../../../shared/types";
import { useChat } from "../../hooks/use-chat";
import { ChatMessageList } from "./chat-message-list";
import { ChatInput } from "./chat-input";

interface ChatInterfaceProps {
  recording: RecordingState | null;
  onStartRecording: (microphoneDeviceId?: string) => Promise<void>;
  onStopRecording: () => Promise<void>;
}

export function ChatInterface({
  recording,
  onStartRecording,
  onStopRecording,
}: ChatInterfaceProps) {
  const meetingId = recording?.meetingId ?? null;
  const hasActiveRecording = recording?.status === "recording" && !!meetingId;
  const [audioLevel, setAudioLevel] = useState(0);

  const { messages, isLoading, sendMessage, clearMessages } = useChat({
    meetingId,
  });

  // Subscribe to audio level updates for real-time indicator
  useEffect(() => {
    const unsubscribe = window.collabute.recording.onAudioLevel((level) => {
      setAudioLevel(level);
    });
    return () => unsubscribe();
  }, []);

  // Clear messages when meeting changes
  useEffect(() => {
    clearMessages();
  }, [meetingId, clearMessages]);

  const handleSuggestionClick = useCallback(
    (question: string) => {
      if (hasActiveRecording) {
        sendMessage(question);
      }
    },
    [hasActiveRecording, sendMessage],
  );

  const handleSend = useCallback(
    (message: string) => {
      if (hasActiveRecording) {
        sendMessage(message);
      }
    },
    [hasActiveRecording, sendMessage],
  );

  // Create a recording state with live audio level
  const recordingWithLiveLevel: RecordingState | null = recording
    ? { ...recording, audioLevel }
    : null;

  return (
    <div className="flex h-full flex-col">
      <ChatMessageList
        messages={messages}
        hasActiveRecording={hasActiveRecording}
        onSuggestionClick={handleSuggestionClick}
      />
      <ChatInput
        recording={recordingWithLiveLevel}
        isLoading={isLoading}
        onSend={handleSend}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />
    </div>
  );
}

export { ChatMessage } from "./chat-message";
export { ChatMessageList } from "./chat-message-list";
export { ChatInput } from "./chat-input";
export type { ChatMessage as ChatMessageType } from "./types";

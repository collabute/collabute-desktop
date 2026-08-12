import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";

export interface RedirectHomeChatContext {
  meetingId?: string | null;
  scheduleId?: string | null;
}

export type RedirectToHomeChatHandler = (
  message: string,
  attachments?: File[],
  options?: ChatSendOptions,
  context?: RedirectHomeChatContext
) => void | Promise<void>;

export interface PendingHomeChatSend {
  message: string;
  attachments?: File[];
  options?: ChatSendOptions;
}

import type { MemoryTrace, TaskSuggestion } from "../../../shared/types";

// Message part types following Vercel AI SDK conventions
export interface TextPart {
  type: "text";
  text: string;
}

export interface FilePart {
  type: "file";
  mediaType: string;
  url: string;
  filename?: string;
}

export type MessagePart = TextPart | FilePart;

// Artifact types for tool call results
export type ArtifactType =
  | "calendar_events"
  | "meetings"
  | "meeting_summary"
  | "task_suggestions"
  | "task_preview"
  | "bulk_task_preview"
  | "calendar_event_preview"
  | "email_preview"
  | "connect_prompt";
export type ArtifactStatus = "loading" | "complete" | "error";

export type IntegrationType = "linear" | "google" | "slack" | "gmail";

export interface CalendarEventArtifactData {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  attendees: string[];
}

export interface MeetingArtifactData {
  id: string;
  title: string | null;
  status: string;
  actualStart: string | null;
  scheduledStart: string | null;
  createdAt: string;
  participantCount: number;
  hasTranscription: boolean;
}

export interface MeetingSummaryArtifactData {
  id: string;
  title: string | null;
  status: string;
  actualStart: string | null;
  scheduledStart: string | null;
  createdAt: string;
  participantCount: number;
  hasTranscription: boolean;
  brief: string | null;
}

export interface TaskSuggestionArtifactData {
  suggestions: TaskSuggestion[];
  meetingId: string | null;
  meetingTitle: string | null;
}

export interface ConnectPromptArtifactData {
  notConnected: true;
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
}

export interface TaskPreviewArtifactData {
  type: "task_preview";
  action: "create" | "update" | "assign";
  pendingId: string;
  notConnected?: boolean;
  task?: {
    title: string;
    description?: string;
    priority?: string;
    assigneeEmail?: string;
    assigneeName?: string;
    dueDate?: string;
  };
  taskIdentifier?: string;
  currentValues?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
  currentAssignee?: string | null;
  proposedAssignee?: { name: string; email: string };
  requiresConfirmation: boolean;
  error?: string;
}

export interface BulkTaskPreviewArtifactData {
  type: "bulk_task_preview";
  action: "create";
  pendingId: string;
  notConnected?: boolean;
  tasks: Array<{
    title: string;
    description?: string;
    priority?: string;
    assigneeEmail?: string;
    assigneeName?: string;
    dueDate?: string;
  }>;
  count: number;
  requiresConfirmation: boolean;
  error?: string;
}

export interface CalendarEventPreviewArtifactData {
  type: "calendar_event_preview";
  action?: "create" | "update";
  pendingId: string;
  notConnected?: boolean;
  event?: {
    title: string;
    startTime: string;
    endTime: string;
    attendees?: string[];
    description?: string;
    location?: string;
  };
  currentValues?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
  requiresConfirmation: boolean;
  error?: string;
}

export interface EmailPreviewArtifactData {
  type: "email_preview";
  pendingId: string;
  notConnected?: boolean;
  email?: {
    to: string[];
    subject: string;
    body: string;
    cc?: string[];
    bcc?: string[];
  };
  requiresConfirmation: boolean;
  error?: string;
}

export interface Artifact {
  id: string;
  type: ArtifactType;
  status: ArtifactStatus;
  toolName: string;
  defaultExpanded?: boolean;
  data?:
    | CalendarEventArtifactData[]
    | MeetingArtifactData[]
    | MeetingSummaryArtifactData
    | TaskSuggestionArtifactData
    | TaskPreviewArtifactData
    | BulkTaskPreviewArtifactData
    | CalendarEventPreviewArtifactData
    | EmailPreviewArtifactData
    | ConnectPromptArtifactData
    | unknown;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string; // Legacy text content (kept for backward compatibility)
  parts?: MessagePart[]; // New format: array of text and file parts
  timestamp: number;
  isStreaming?: boolean;
  error?: string;
  artifacts?: Artifact[];
  traces?: MemoryTrace[];
}

export interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
}

export const SUGGESTED_QUESTIONS = [
  "Summarize the meeting",
  "What were the action items?",
  "What were the key decisions made?",
  "Who participated in the discussion?",
] as const;

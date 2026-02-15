import type { MemoryTrace, TaskSuggestion } from "../../../shared/types";

// Message part types following Vercel AI SDK conventions
export interface TextPart {
  type: 'text';
  text: string;
}

export interface FilePart {
  type: 'file';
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

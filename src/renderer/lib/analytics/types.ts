/**
 * Analytics event types and interfaces
 */

export type ContextType =
  | "home"
  | "meeting"
  | "ticket"
  | "search"
  | "settings"
  | "dashboard";

export type UserRole =
  | "product_manager"
  | "cto"
  | "engineering_lead"
  | "developer"
  | "other";

export interface BaseEventProperties {
  // User context
  userId?: string;
  organizationId?: string;
  userRole?: UserRole;

  // Session context
  sessionId?: string;
  timestamp?: number;

  // Feature context
  feature?: string;
  contextType?: ContextType;

  // Performance metrics (when applicable)
  duration?: number;
  latency?: number;

  // Error context (when applicable)
  errorType?: string;
  errorMessage?: string;

  // Additional custom properties
  [key: string]: unknown;
}

export interface RecordingEventProperties extends BaseEventProperties {
  meetingId?: string;
  meetingName?: string;
  recordingDuration?: number;
  audioSource?: "microphone" | "system" | "both";
  captureConfig?: {
    captureSystemAudio?: boolean;
    captureMicrophone?: boolean;
  };
}

export interface MeetingEventProperties extends BaseEventProperties {
  meetingId: string;
  meetingName?: string;
  meetingDuration?: number;
  participantCount?: number;
  source?: "manual" | "calendar" | "auto-detected";
}

export interface TicketEventProperties extends BaseEventProperties {
  ticketId?: string;
  ticketTitle?: string;
  integrationType?: "linear" | "jira" | "other" | string;
  meetingId?: string;
  suggestionId?: string;
}

export interface SearchEventProperties extends BaseEventProperties {
  query?: string;
  resultCount?: number;
  searchTime?: number;
  filterType?: string;
  sortType?: string;
}

export interface AIEventProperties extends BaseEventProperties {
  query?: string;
  responseLength?: number;
  processingTime?: number;
  model?: string;
  contextLength?: number;
}

export interface ErrorEventProperties extends BaseEventProperties {
  errorType: string;
  errorMessage: string;
  errorStack?: string;
  component?: string;
  action?: string;
}

export interface PerformanceEventProperties extends BaseEventProperties {
  metric: string;
  value: number;
  unit?: "ms" | "s" | "bytes" | "count";
  threshold?: number;
}

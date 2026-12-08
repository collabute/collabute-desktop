import type {
  ChatProviderContext,
  AutonomyDecision,
  CodingAgentProvider,
  HomeChatAssistantConfirmationReceiptDisplayPart,
  HomeChatDisplayPart,
  IntegrationMentionProvider,
  MemoryTrace,
  RetrievalSummaryPayload,
  StreamStepInfo,
  TaskSuggestion,
} from "@shared/types";
import type { ChatArtifactKind } from "@shared/types/artifacts";
import type {
  BookingActionPreviewPayload,
  BookingRescheduleLinkPayload,
} from "@shared/types/calendar-actions";
import { t } from "@renderer/lib/i18n";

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

export interface IntegrationMention {
  provider: IntegrationMentionProvider;
  label: string;
  iconSrc: string;
  subtitle?: string;
}

export type IntegrationRequirementProvider =
  | IntegrationMentionProvider
  | "google"
  | "TASK_PROVIDER"
  | "gmail";

export type IntegrationRequirementReason =
  | "not_connected"
  | "reconnect_required"
  | "default_project_required"
  | "scope_missing"
  | "permission_denied"
  | "billing_required"
  | "provider_conflict"
  | "setup_required";

export type IntegrationRequirementAction =
  | "connect"
  | "reconnect"
  | "select_default_project"
  | "select_project"
  | "ask_admin"
  | "upgrade"
  | "resolve_conflict"
  | "open_settings";

export interface IntegrationRequirementResumeContext {
  message: string;
  providerContext?: ChatProviderContext;
}

// Artifact types for tool call results
export type ArtifactType =
  | "calendar_events"
  | "meetings"
  | "meeting_summary"
  | "task_suggestions"
  | "task_preview"
  | "bulk_task_preview"
  | "calendar_event_preview"
  | "booking_action_preview"
  | "booking_reschedule_link"
  | "schedule_preview"
  | "email_preview"
  | "notion_page_preview"
  | "connector_action_preview"
  | "company_brain_preview"
  | "implementation_preview"
  | "connect_prompt"
  | "vercel_project_selection"
  | "vercel_deployment_status"
  | "vercel_build_log_summary"
  | "vercel_runtime_incident_summary"
  | "vercel_billing_summary"
  | "provider_result"
  | "disambiguation_prompt"
  | "generated_file"
  | "mac_agent_job"
  | "mac_action";
export type ArtifactStatus = "loading" | "complete" | "error";
export type ConfirmationState =
  | "pending"
  | "executing"
  | "done"
  | "cancelled"
  | "failed";

export type IntegrationType = IntegrationRequirementProvider;

export interface CalendarEventArtifactData {
  id: string;
  provider?: "google" | "outlook";
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  sourceUrl?: string | null;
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
  snippet?: string | null;
  matchType?: string | null;
  score?: number | null;
  startTime?: number | null;
  endTime?: number | null;
  speakerLabel?: string | null;
  primarySegmentId?: string | null;
  segmentIds?: string[] | null;
  extractedItemType?: "decision" | "action" | null;
  extractedItemId?: string | null;
  highlightText?: string | null;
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

export interface ConnectPromptOption {
  provider: IntegrationType;
  name?: string;
  /** False when the provider can't do this ask yet: shown, but not connectable. */
  supported?: boolean;
  note?: string;
}

export interface ConnectPromptArtifactData {
  type: "connect_prompt";
  notConnected: true;
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
  reason?: IntegrationRequirementReason;
  requiredAction?: IntegrationRequirementAction;
  scope?: string | string[];
  toolName?: string;
  resume?: IntegrationRequirementResumeContext;
  availableProjects?: Array<{
    id: string;
    name: string;
    organizationId?: string | null;
    organizationName?: string | null;
  }>;
  /** Every provider that fits the ask, so the card can offer each one. */
  options?: ConnectPromptOption[];
  skipped?: boolean;
  setup?: {
    providerConflictWith?: IntegrationMentionProvider;
    missingScope?: string;
    requiredTier?: string;
  };
}

export interface ConnectIntegrationOptions {
  projectId?: string;
  provider?: IntegrationType;
  artifactId?: string;
}

export interface TaskPreviewArtifactData {
  type: "task_preview";
  action: "create" | "update" | "assign";
  pendingId: string;
  notConnected?: boolean;
  providerType?: string;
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
  autonomyDecision?: AutonomyDecision;
  trustLevel?: AutonomyDecision["trust"]["level"];
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
}

export interface BulkTaskPreviewBaseRow {
  title: string;
  description?: string;
  priority?: string;
  assigneeEmail?: string;
  assigneeName?: string;
  assigneeAvatarUrl?: string;
  assigneeExternalId?: string;
  dueDate?: string;
  warnings?: string[];
}

export interface BulkTaskCreatePreviewRow extends BulkTaskPreviewBaseRow {
  mode?: "create";
}

export interface BulkTaskUpdatePreviewRow extends BulkTaskPreviewBaseRow {
  mode: "update";
  taskIdentifier: string;
  currentValues?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
  status?: string;
}

export type BulkTaskPreviewRow =
  | BulkTaskCreatePreviewRow
  | BulkTaskUpdatePreviewRow;

export interface BulkTaskExecutionResult {
  success: boolean;
  index?: number;
  taskIdentifier?: string;
  task?: {
    key?: string;
    title?: string;
    url?: string;
    priority?: string;
    dueDate?: string;
    assignee?: string;
    status?: string;
  };
  title?: string;
  error?: string;
  code?: string;
  appliedChanges?: string[];
}

export interface BulkTaskPreviewArtifactData {
  type: "bulk_task_preview";
  action: "create" | "update";
  pendingId: string;
  notConnected?: boolean;
  providerType?: string;
  tasks: BulkTaskPreviewRow[];
  count: number;
  requiresConfirmation: boolean;
  autonomyDecision?: AutonomyDecision;
  trustLevel?: AutonomyDecision["trust"]["level"];
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
}

export interface BulkRetryRequest {
  action: BulkTaskPreviewArtifactData["action"];
  pendingId?: string;
  tasks: BulkTaskPreviewRow[];
  failed: Array<{
    index: number;
    taskIdentifier?: string;
    title?: string;
    error?: string;
    code?: string;
  }>;
}

export type CalendarPreviewProvider = "google" | "outlook" | "caldav";

export interface CalendarEventPreviewArtifactData {
  type: "calendar_event_preview";
  /** "delete" is CalDAV-only and always destructive. */
  action?: "create" | "update" | "delete";
  provider?: CalendarPreviewProvider;
  /** CalDAV: the calendar the event lands in or is removed from. */
  calendarName?: string;
  /** CalDAV: the change applies to the whole repeating series. */
  applyToSeries?: boolean;
  destructive?: boolean;
  pendingId: string;
  notConnected?: boolean;
  event?: {
    title: string;
    startTime: string;
    endTime: string;
    attendees?: string[];
    description?: string;
    location?: string;
    /** CalDAV create only. */
    timeZone?: string;
  };
  currentValues?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
  requiresConfirmation: boolean;
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
  /** On an error: calendars the user can pick from ("which calendar?"). */
  calendars?: string[];
}

export type BookingActionPreviewArtifactData = BookingActionPreviewPayload & {
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
};

export type BookingRescheduleLinkArtifactData = BookingRescheduleLinkPayload;

export interface SchedulePreviewArtifactData {
  type: "schedule_preview";
  action?: "create";
  pendingId: string;
  schedule?: {
    kind: "ONE_SHOT" | "RECURRING";
    name: string;
    prompt: string;
    timezone: string;
    scheduleSpec:
      | { type: "once"; runAt: string }
      | { type: "cron"; expression: string }
      | { type: "rrule"; rrule: string };
    deadlineSpec?: {
      type: "absolute" | "offset_hours";
      value: string | number;
    } | null;
    trustMode: "ask_first" | "confirm_preview" | "auto_execute";
    delivery?: {
      inbox?: boolean;
      email?: boolean;
      slack?: boolean;
      imessage?: boolean;
    };
    context?: Record<string, unknown> | null;
    source?: "chat" | "meeting" | "manual";
    sourceMeetingId?: string | null;
  };
  requiresConfirmation: boolean;
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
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
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
}

export interface NotionPagePreviewArtifactData {
  type: "notion_page_preview";
  action?: "create" | "append" | "update_properties";
  pendingId: string;
  notConnected?: boolean;
  page?: {
    // create
    parent?: { kind: "page" | "data_source"; id: string; name?: string };
    title?: string;
    // update
    pageId?: string;
    pageTitle?: string;
    pageUrl?: string;
    mode?: "append" | "properties";
    archived?: boolean;
    // shared
    markdown?: string;
    properties?: Record<string, unknown>;
  };
  requiresConfirmation: boolean;
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
}

/**
 * A write through the user's remote MCP connector (Linear today), prepared by
 * a `prepare_<provider>_<tool>` call and run on confirmAction. The server runs
 * the previewed arguments as they are; there is nothing to edit.
 */
export interface ConnectorActionPreviewArtifactData {
  type: "connector_action_preview";
  pendingId: string;
  /** Connector id, e.g. "linear". */
  provider: string;
  providerName?: string;
  /** The connector's tool, e.g. "linear.create_issue". */
  toolName: string;
  /** First line of the tool's description. */
  title?: string;
  arguments?: Record<string, unknown>;
  /** Meeting action item the confirm also marks as filed (from the server's handoff record, not the model). */
  linkedActionItem?: { id: string; title: string };
  requiresConfirmation: boolean;
  confirmationState?: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
  error?: string;
}

/**
 * A Mac action Flow held for the user's OK (a `mac_*` tool's result):
 * what it does, and the text it would type, paste or run.
 */
export interface MacActionArtifactData {
  type: "mac_action";
  pendingId?: string;
  tool?: string;
  title?: string;
  preview?: string;
  /** The server's name for `preview`: from the screen or the model, so shown as data only. */
  untrustedPreview?: string;
  requiresConfirmation?: boolean;
  confirmationState?: ConfirmationState;
  confirmationError?: string;
  error?: string;
}

export interface VercelProjectSelectionArtifactData {
  type: "vercel_project_selection";
  selectionKind?: "team" | "project" | "project_detail";
  teamId?: string;
  teams?: Array<{ id: string | null; name: string; slug?: string | null }>;
  projects?: Array<{
    id: string | null;
    name: string;
    slug?: string | null;
    framework?: string | null;
    latestDeploymentUrl?: string | null;
  }>;
  project?: {
    id: string;
    name: string;
    slug?: string | null;
    framework?: string | null;
    domains?: string[];
    latestDeploymentUrl?: string | null;
  } | null;
  teamCount?: number;
  projectCount?: number;
  error?: string;
}

export interface VercelDeploymentStatusArtifactData {
  type: "vercel_deployment_status";
  projectId?: string;
  teamId?: string;
  deploymentCount?: number;
  latestDeployment?: {
    id?: string | null;
    url?: string | null;
    state?: string;
    target?: string | null;
    createdAt?: string | null;
  } | null;
  deployments?: Array<{
    id?: string | null;
    url?: string | null;
    state?: string;
    target?: string | null;
    createdAt?: string | null;
  }>;
  deployment?: {
    id?: string | null;
    url?: string | null;
    state?: string;
    target?: string | null;
    createdAt?: string | null;
    readyAt?: string | null;
    projectId?: string | null;
  } | null;
  error?: string;
}

export interface VercelBuildLogSummaryArtifactData {
  type: "vercel_build_log_summary";
  idOrUrl: string;
  teamId: string;
  totalLines: number;
  rootCauses: Array<{ label: string; count: number }>;
  likelyFixes: string[];
  sampleLogs: string[];
  error?: string;
}

export interface VercelRuntimeIncidentSummaryArtifactData {
  type: "vercel_runtime_incident_summary";
  projectId: string;
  teamId: string;
  totalEntries: number;
  incidentCount: number;
  incidents: Array<{
    signature: string;
    level: string;
    statusCode: string | null;
    source: string | null;
    count: number;
    latestTimestamp: string | null;
    sampleMessage: string;
    requestIds: string[];
  }>;
  filters?: {
    deploymentId?: string | null;
    environment?: string | null;
    level?: string[] | null;
    statusCode?: string | null;
    since?: string;
    until?: string;
    query?: string | null;
    requestId?: string | null;
  };
  error?: string;
}

export interface VercelBillingSummaryArtifactData {
  type: "vercel_billing_summary";
  from: string;
  to: string;
  teamId?: string | null;
  totalCost: { amount: number; currency: string };
  topServices: Array<{ name: string; amount: number; pct: number }>;
  topProjects: Array<{ project: string; amount: number; pct: number }>;
  dailyTrend: Array<{ date: string; amount: number }>;
  optimizationGaps: Array<{
    title: string;
    impactUsd: number;
    suggestion: string;
  }>;
  notes: string[];
  error?: string;
}

export interface ImplementationPreviewArtifactData {
  type: "implementation_preview";
  pendingId?: string;
  confirmationState?: ConfirmationState;
  taskId: string;
  taskKey?: string;
  title?: string;
  suggestedRepo?: string | null;
  suggestedProvider?: CodingAgentProvider | null;
  suggestedBranch?: string | null;
  requiresConfirmation: boolean;
  error?: string;
}

/** A file the agent created (createArtifact), live while it is written. */
export interface GeneratedFileArtifactData {
  toolCallId?: string;
  /** Set once the server row exists; needed for every action. */
  artifactId?: string;
  kind: ChatArtifactKind;
  title: string;
  version: number;
  status: "generating" | "ready" | "error";
  /** Source streamed so far: HTML for html/pdf, Markdown for docx. */
  source?: string;
  mimeType?: string;
  sizeBytes?: number | null;
  hasFile?: boolean;
  error?: string;
}

export interface DisambiguationPromptArtifactData {
  type: "disambiguation_prompt";
  pendingId: string;
  scope: string;
  title: string;
  description?: string;
  required: boolean;
  expiresAt: string;
  conversationId?: string;
  originTool?: string;
  options: Array<{
    id: string;
    label: string;
    description?: string;
    metadata?: Record<string, unknown>;
  }>;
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
    | SchedulePreviewArtifactData
    | EmailPreviewArtifactData
    | ConnectPromptArtifactData
    | VercelProjectSelectionArtifactData
    | VercelDeploymentStatusArtifactData
    | VercelBuildLogSummaryArtifactData
    | VercelRuntimeIncidentSummaryArtifactData
    | VercelBillingSummaryArtifactData
    | ImplementationPreviewArtifactData
    | DisambiguationPromptArtifactData
    | GeneratedFileArtifactData
    | unknown;
  error?: string;
}

export type AssistantMessagePart =
  | { id: string; type: "text_chunk"; text: string }
  | {
      id: string;
      type: "tool_call";
      toolCallId: string;
      toolName: string;
      args?: Record<string, unknown>;
    }
  | {
      id: string;
      type: "tool_result";
      toolCallId: string;
      toolName: string;
      resultPreview?: string;
      error?: string;
    }
  | { id: string; type: "retrieval_summary" };

export interface ChatMessage {
  id: string;
  traceId?: string;
  role: "user" | "assistant";
  content: string; // Legacy text content (kept for backward compatibility)
  confirmationReceipt?: Omit<
    HomeChatAssistantConfirmationReceiptDisplayPart,
    "type"
  >;
  parts?: MessagePart[]; // New format: array of text and file parts
  displayParts?: HomeChatDisplayPart[]; // UI-only metadata, excluded from model history
  integrationMentions?: IntegrationMention[];
  timestamp: number;
  isStreaming?: boolean;
  error?: string;
  artifacts?: Artifact[];
  assistantParts?: AssistantMessagePart[];
  traceSteps?: StreamStepInfo[];
  traces?: MemoryTrace[];
  retrievalSummary?: RetrievalSummaryPayload;
  followUpSuggestions?: string[];
  /** Model thinking streamed live for this turn. UI-only, never persisted. */
  reasoning?: string;
  reasoningStartedAt?: number;
  reasoningUpdatedAt?: number;
}

export interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
}

export const SUGGESTED_QUESTIONS = [
  t("Summarize the meeting"),
  t("What were the action items?"),
  t("What were the key decisions made?"),
  t("Who participated in the discussion?"),
] as const;

import type { DictationShortcut } from "../dictation-shortcut";
import type { DictationHistoryEntry } from "../dictation-history";
import type { DictationAllowance } from "../dictation-allowance";
import { isAppLanguage, type AppLanguage } from "../i18n/languages";

export type { DictationShortcut, DictationHistoryEntry, DictationAllowance };

export type PermissionType =
  | "microphone"
  | "screen"
  | "camera"
  | "accessibility"
  | "notifications";

export type PermissionStatus =
  | "granted"
  | "denied"
  | "not-determined"
  | "restricted"
  | "unknown";

export interface PermissionState {
  microphone: PermissionStatus;
  screen: PermissionStatus;
  camera: PermissionStatus;
  accessibility: PermissionStatus;
  notifications: PermissionStatus;
}

export type TrayState =
  | "idle"
  | "meeting-soon"
  | "recording"
  | "processing"
  | "error";

export interface TrayStateInfo {
  state: TrayState;
  tooltip: string;
  meetingName?: string;
  elapsedTime?: number;
  errorMessage?: string;
}

export interface TrayAnalyticsEvent {
  type:
    | "clicked"
    | "menu-opened"
    | "menu-closed"
    | "start-recording"
    | "stop-recording"
    | "quit-requested"
    | "state-changed";
  state?: TrayState;
  tooltip?: string;
  meetingName?: string;
}

export interface NativeNotificationEvent {
  type: "shown" | "clicked" | "dismissed" | "snoozed" | "action-clicked";
  notificationType:
    | "meeting-starting"
    | "processing-complete"
    | "tickets-ready"
    | "assignment-received"
    | "error"
    | "generic";
  surface: "native" | "inbox";
  title?: string;
  eventId?: string;
  meetingId?: string;
  meetingUrl?: string | null;
  hasSound?: boolean;
  actionId?: string;
}

export type BehaviorEventCategory =
  | "feature_usage"
  | "navigation"
  | "ai_suggestion_confirmation"
  | "ai_suggestion_correction"
  | "ai_suggestion_outcome"
  | "dismissal";

export type BehaviorEventSource =
  | "desktop"
  | "mobile"
  | "web"
  | "service"
  | "mcp";

export interface BehaviorEventInput {
  eventType: string;
  category: BehaviorEventCategory;
  source?: BehaviorEventSource;
  surface?: string;
  targetType?: string;
  targetId?: string;
  sessionId?: string;
  occurredAt?: string;
  metadata?: Record<string, unknown>;
}

export interface BehaviorRecordResponse {
  recorded: number;
  skipped?: boolean;
  error?: string;
}

export interface BehaviorSummary {
  featureUsage: Record<string, number>;
  navigation: Record<string, number>;
  confirmations: number;
  corrections: number;
  dismissals: number;
  preferredSurfaces: string[];
  topFeatures: string[];
}

export interface BehaviorResponseStyle {
  detailLevel: "concise" | "balanced" | "detailed";
  proactivity: "low" | "medium" | "high";
  confirmationHandling:
    | "normal"
    | "ask_before_actions"
    | "proceed_when_reversible";
  evidenceStyle: "normal" | "evidence_first";
}

export const AI_BEHAVIOR_PROACTIVITY_LEVELS = [
  "only_when_asked",
  "suggest",
  "proactive",
] as const;

export type AiBehaviorProactivityLevel =
  (typeof AI_BEHAVIOR_PROACTIVITY_LEVELS)[number];

export const AI_BEHAVIOR_RESPONSE_STYLES = ["concise", "detailed"] as const;

export type AiBehaviorResponseStyle =
  (typeof AI_BEHAVIOR_RESPONSE_STYLES)[number];

export const AI_BEHAVIOR_FOCUS_DOMAINS = [
  "pre-meeting-briefing",
  "post-meeting-share",
  "meeting-quality",
  "task-triage",
  "stale-task-detection",
  "decision-to-task",
  "weekly-digest",
  "decision-tracker",
  "topic-intelligence",
] as const;

export type AiBehaviorFocusDomain = (typeof AI_BEHAVIOR_FOCUS_DOMAINS)[number];

export interface AiBehaviorPreferences {
  proactivityLevel: AiBehaviorProactivityLevel;
  responseStyle: AiBehaviorResponseStyle;
  focusDomains: AiBehaviorFocusDomain[];
  updatedAt: string | null;
}

export type UpdateAiBehaviorPreferencesInput = Partial<
  Pick<
    AiBehaviorPreferences,
    "proactivityLevel" | "responseStyle" | "focusDomains"
  >
>;

export const NOTIFICATION_CATEGORIES = [
  "MEETING_SUMMARY",
  "TICKET_UPDATE",
  "BLOCKER_ALERT",
  "INTEGRATIONS",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_DELIVERY_MODES = [
  "IMMEDIATE",
  "BATCHED",
  "OFF",
] as const;

export type NotificationDeliveryMode =
  (typeof NOTIFICATION_DELIVERY_MODES)[number];

export interface NotificationPreference {
  category: NotificationCategory;
  deliveryMode: NotificationDeliveryMode;
  updatedAt: string | null;
}

export interface NotificationPreferencesResponse {
  preferences: NotificationPreference[];
}

export interface UpdateNotificationPreferencesInput {
  preferences: Array<{
    category: NotificationCategory;
    deliveryMode: NotificationDeliveryMode;
  }>;
}

export type TrustOutcome = "accepted" | "edited" | "dismissed";

export type TrustLevel = "learning" | "low" | "medium" | "high";

export type TrustPolicy =
  | "ask_first"
  | "confirm_preview"
  | "auto_execute_reversible";

export interface TrustProfile {
  score: number;
  level: TrustLevel;
  policy: TrustPolicy;
  reasons: string[];
  outcomes: {
    accepted: number;
    edited: number;
    dismissed: number;
    total: number;
    windowDays: number;
  };
  requirements: {
    minOutcomesRequired: number;
    minActiveDaysRequired: number;
  };
}

export interface AutonomyDecision {
  allowed: boolean;
  mode: "ask_first" | "confirm_preview" | "auto_execute";
  reason: string;
  reasons: string[];
  trust: TrustProfile;
}

export interface BehaviorAdaptationProfile {
  status: "insufficient_data" | "ready";
  userId: string;
  organizationId: string;
  generatedAt: string;
  observedDays: number;
  activeDays: number;
  eventCount: number;
  minEventsRequired: number;
  minObservedDaysRequired: number;
  minActiveDaysRequired: number;
  eligibleAt?: string;
  summary: BehaviorSummary;
  trust: TrustProfile;
  responseStyle: BehaviorResponseStyle;
  systemPromptAddendum: string;
}

export type RecordingStatus =
  | "idle"
  | "starting"
  | "recording"
  | "paused"
  | "stopping"
  | "processing";

export type MeetingMode = "STANDARD" | "MEETING_ROOM";

export interface RecordingState {
  status: RecordingStatus;
  meetingId: string | null;
  meetingName: string | null;
  startTime: number | null;
  elapsedSeconds: number;
  isPaused: boolean;
  audioLevel: number;
  mode: MeetingMode | null;
  modeConfidence: number;
  lastMicSpeechAt: number | null;
  lastSystemSpeechAt: number | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  twoAttendeeSpeakerAttribution: boolean;
}

export type UpdateErrorCode =
  | "configuration"
  | "integrity"
  | "network"
  | "recording-active"
  | "timeout"
  | "unknown";

export interface UpdateError {
  code: UpdateErrorCode;
  message: string;
}

export type UpdateAction = "check" | "download" | "install";

export type UpdateStatus =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "not-available"; version?: string }
  | {
      status: "downloading";
      progress: number;
      transferredBytes: number;
      totalBytes: number;
      bytesPerSecond: number;
      version?: string;
    }
  | { status: "downloaded"; version: string }
  | { status: "error"; error: UpdateError; failedAction: UpdateAction };

export type UpdateActionResult =
  | { success: true }
  | { success: false; error: UpdateError };

export interface RecordingConfig {
  sampleRate: number;
  channels: number;
  chunkIntervalMs: number;
}

export interface CaptureConfig {
  sampleRate?: number;
  chunkDurationMs?: number;
  captureSystemAudio?: boolean;
  captureMicrophone?: boolean;
  microphoneDeviceId?: string;
}

export type DesktopCaptureMode = "LOCAL_SYSTEM_AUDIO" | "BOT";

export type DesktopCaptureOrigin = "MANUAL" | "TRAY" | "PROMPT" | "AUTO";

/** Main-process decision state; renderer presentation is intentionally deferred. */
export interface DesktopCaptureOrchestrationState {
  origin: DesktopCaptureOrigin;
  requestedMode: DesktopCaptureMode;
  selectedTransport: "LOCAL_SYSTEM_AUDIO" | "BOT" | null;
  botReservationReadiness:
    | "NOT_REQUESTED"
    | "UNAVAILABLE"
    | "REAUTHENTICATION_REQUIRED"
    | "RESERVED";
}

export interface RecordingStartOptions {
  title?: string;
  serverUrl?: string;
  wsUrl?: string;
  token?: string;
  enableStreaming?: boolean;
  captureConfig?: CaptureConfig;
  calendarEventId?: string;
  /** Calendar event scheduled end (ISO), used for Granola-like auto-end. */
  scheduledEnd?: string | null;
  meetingUrl?: string | null;
  calendarAttendees?: string[];
  calendarAttendeeDetails?: CalendarAttendeeDetail[];
  calendarCounterpartEmail?: string | null;
  twoAttendeeSpeakerAttribution?: boolean;
  /**
   * Local audio is the current desktop default. BOT is intentionally rejected
   * until the desktop bot flow is wired, and is always provenance-gated.
   */
  captureMode?: DesktopCaptureMode;
  /** Preserved by the orchestrator for a future server-side BOT reservation. */
  captureIdempotencyKey?: string;
}

export interface CalendarAttendeeDetail {
  email: string;
  displayName?: string | null;
  isSelf?: boolean;
}

export interface RecordingStartResponse {
  success: boolean;
  meetingId?: string;
  error?: string;
  code?: string;
  activeMeetingId?: string;
  activeMeetingName?: string;
  captureOrchestration?: DesktopCaptureOrchestrationState;
  platformDetails?: {
    platform: NodeJS.Platform | string;
    captureBackend: "native-swift" | "windows-webaudio" | "unsupported";
    missingCapabilities?: string[];
  };
}

export interface RecordingControlResponse {
  success: boolean;
  error?: string;
  code?: string;
}

export type SpeechInputStatus =
  | "idle"
  | "requesting-permission"
  | "connecting"
  | "listening"
  | "finalizing"
  | "error";

export interface SpeechInputState {
  status: SpeechInputStatus;
  sessionId: string | null;
  error: string | null;
  audioLevel: number;
  startedAt: number | null;
}

export type DictationOverlayCommand =
  | {
      type: "start";
      finishHint: string;
      /** "agent": the transcript goes to the voice agent instead of the cursor. */
      mode?: "dictate" | "agent";
      /** Listening right after a spoken reply; gives up if nobody speaks. */
      followUp?: boolean;
      /**
       * Opened as Sarah starts a reply, so the user can talk over her.
       * spokenText is what she's saying, to tell her voice from theirs.
       */
      overSpeech?: boolean;
      spokenText?: string;
      /** Headphones are the output: none of her voice reaches the mic. */
      headphones?: boolean;
    }
  | { type: "stop" }
  | { type: "cancel" }
  | { type: "notice"; message: string }
  // A spoken reply, streamed as PCM chunks (s16le, mono, 24 kHz).
  | { type: "speak-start" }
  | { type: "speak-chunk"; data: Uint8Array }
  | { type: "speak-end" }
  | { type: "speak-stop" }
  // The voice agent asks the voice window to run an integration sign-in,
  // the same flow as a chat connect card. It answers with connectResult.
  | { type: "connect"; requestId: string; provider: string; name: string }
  // Flow Live (experiment): a speech-to-speech session holds the conversation.
  | {
      type: "live-start";
      instructions: string;
      voice: string;
      /** Headphones are the output: the mic never hears Flow. */
      headphones: boolean;
    }
  | { type: "live-stop" }
  /** Something happened outside the conversation (a click) Flow should say. */
  | { type: "live-note"; text: string };

/** How a sign-in the voice agent started ended. */
export type VoiceConnectResult =
  | { requestId: string; status: "connected" }
  | { requestId: string; status: "needs-settings" }
  | { requestId: string; status: "failed"; error: string };

export interface SpeechInputStartResponse {
  success: boolean;
  sessionId?: string;
  error?: string;
  code?: string;
}

export interface SpeechInputTranscriptEvent {
  id: string;
  sessionId: string;
  text: string;
  isFinal: boolean;
  createdAt: number;
}

export interface SpeechInputErrorEvent {
  sessionId: string;
  utteranceIndex: number;
  code: string;
  message: string;
  status?: number;
  providerCode?: string;
  requestId?: string;
  retryable: boolean;
}

export interface VoiceTranscriptionTokenResponse {
  token: string;
  url: string;
  model: string;
  expiresAt?: number;
}

// API Types aligned with backend (uppercase enums to match Prisma schema)
export type MeetingSource = "MANUAL" | "GOOGLE_MEET" | "ZOOM";

export type MeetingStatus =
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "PROCESSING"
  | "TRANSCRIPT_READY"
  | "COMPLETED"
  | "FAILED";

export interface CreateMeetingRequest {
  title: string;
  source: MeetingSource;
  scheduledStart?: string;
  scheduledEnd?: string;
  externalId?: string;
  meetingUrl?: string;
}

export interface Meeting {
  id: string;
  title: string;
  status: MeetingStatus;
  source: MeetingSource;
  organizationId: string;
  externalId?: string;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface StartMeetingResponse {
  id: string;
  status: "IN_PROGRESS";
  startedAt: string;
}

export interface EndMeetingResponse {
  id: string;
  status: "PROCESSING";
  endedAt: string;
}

export interface AddParticipantRequest {
  displayName: string;
  email?: string;
}

export interface Participant {
  id: string;
  displayName: string;
  email?: string;
  meetingId: string;
}

export interface MeetingParticipant {
  id: string;
  displayName: string;
  email: string | null;
  matchedUserId: string | null;
  matchConfidence: number | null;
  joinedAt: string | null;
  leftAt: string | null;
  avatarUrl?: string | null;
  avatarSource?: "google" | "profile" | "fallback";
}

export interface MeetingParticipantPreview {
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  avatarSource: "google" | "profile" | "fallback";
}

export interface MeetingUserSummary {
  userId: string;
  name: string | null;
  email: string | null;
  image?: string | null;
}

export type MeetingViewerAccessKind =
  | "participant"
  | "shared_direct"
  | "shared_org";

export interface MeetingViewerAccess {
  kind: MeetingViewerAccessKind;
  sharedBy: MeetingUserSummary | null;
  canShare: boolean;
  canRegenerateSummary: boolean;
  canDelete: boolean;
}

export function createDefaultMeetingViewerAccess(): MeetingViewerAccess {
  return {
    kind: "participant",
    sharedBy: null,
    canShare: true,
    canRegenerateSummary: true,
    canDelete: false,
  };
}

export interface MeetingListItem {
  id: string;
  title: string | null;
  source: MeetingSource;
  status: MeetingStatus;
  externalId?: string | null;
  meetingUrl?: string | null;
  scheduledStart: string | null;
  scheduledEnd?: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  createdAt: string;
  participantCount: number;
  taskCount: number;
  hasTranscription: boolean;
  mode: MeetingMode;
  participantsPreview?: MeetingParticipantPreview[];
  viewerAccess: MeetingViewerAccess;
  /** Present when the matching calendar event already has a prep note. */
  prep?: { mode: "question" | "report" } | null;
}

export interface MeetingListResponse {
  meetings: MeetingListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MeetingListQuery {
  page?: number;
  limit?: number;
  status?: MeetingStatus;
}

export interface MeetingTopic {
  id: string;
  name: string;
  description: string;
}

export interface MeetingDetail extends MeetingListItem {
  brief: string | null;
  participants: MeetingParticipant[];
  qualityScore: "productive" | "moderate" | "needs-attention" | null;
  qualitySignals: QualitySignal[] | null;
  topics?: MeetingTopic[];
  // Cached public share link (null until the meeting is processed and a token is generated).
  shareUrl?: string | null;
}

export interface MeetingInternalDirectShareEntry {
  id: string;
  scope: "direct";
  recipient: MeetingUserSummary;
  sharedBy: MeetingUserSummary;
  createdAt: string;
  canRevoke: boolean;
}

export interface MeetingInternalOrganizationShareEntry {
  id: string;
  scope: "organization";
  sharedBy: MeetingUserSummary;
  createdAt: string;
  recipientCount: number;
  canRevoke: boolean;
}

export type MeetingInternalShareEntry =
  | MeetingInternalDirectShareEntry
  | MeetingInternalOrganizationShareEntry;

export type CreateMeetingInternalShareInput =
  | {
      scope: "direct";
      recipientUserIds: string[];
    }
  | {
      scope: "organization";
    };

export interface CreateMeetingInternalShareResult {
  created: number;
  skipped: number;
  shares: MeetingInternalShareEntry[];
}

export type RevokeMeetingInternalShareInput =
  | {
      kind: "direct";
      shareId: string;
    }
  | {
      kind: "organization";
      sharedByUserId: string;
    };

export interface QualitySignal {
  type: string;
  message: string;
  severity: "positive" | "neutral" | "warning";
}

export interface TranscriptSegmentResponse {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  speakerLabel: string | null;
  speakerId: string | null;
  speakerDisplayName?: string | null;
}

export interface MeetingTranscriptResponse {
  meetingId: string;
  fullText: string;
  segments: TranscriptSegmentResponse[];
  durationSeconds: number | null;
  wordCount: number | null;
}

export interface MeetingNotes {
  meetingId: string;
  content: string;
  updatedAt: string;
  lastSyncedAt: string | null;
  syncState: "synced" | "pending" | "local_only" | "error";
  remoteSupported: boolean;
}

export interface SaveMeetingNotesRequest {
  content: string;
  updatedAt: string;
}

export interface EnsureMeetingFromCalendarEventRequest {
  eventId: string;
  title: string;
  startTime: string;
  endTime?: string;
  meetingUrl: string | null;
}

export interface EnsureMeetingFromCalendarEventResponse {
  meetingId: string;
}

export interface MeetingPrepSubject {
  kind: "person" | "company";
  label: string;
  domain: string | null;
}

export type MeetingPrepAnswerSource = "desktop" | "imessage";

export interface MeetingPrepReport {
  id: string;
  calendarEventId: string;
  meetingId: string | null;
  mode: "question" | "report";
  imessage: string;
  note: string;
  subjects: MeetingPrepSubject[];
  /** Optional so older meeting-service builds without answers still render. */
  answer?: string | null;
  answeredAt?: string | null;
  answerSource?: MeetingPrepAnswerSource | null;
  deliveredAt?: string | null;
  deliveredVia?: "imessage" | "slack" | "teams" | null;
  sources?: Array<{ meetingId: string; title: string }> | null;
  createdAt: string;
}

export interface MeetingPrepReadyEvent {
  calendarEventId: string;
  meetingId: string | null;
}

export interface UpcomingMeetingContext {
  meetingId: string;
  calendarEventId?: string;
  meetingUrl: string | null;
  startTime: string;
  endTime: string;
  calendarAttendees?: string[];
  participantCount: number;
  participantsPreview: MeetingParticipantPreview[];
}

export interface UpcomingMeeting extends Meeting {
  minutesUntilStart: number;
  isStartingSoon: boolean;
}

export type SpeakerLabel = "me" | "unknown" | "room" | `them-${number}`;

// Aligned with backend transcript:realtime event
export interface TranscriptSegment {
  id: string;
  meetingId: string;
  text: string;
  speaker: SpeakerLabel;
  speakerDisplayName?: string;
  startTime: number;
  endTime: number;
  confidence: number;
  isFinal: boolean;
  source: "microphone" | "system";
}

// Audio chunk payload aligned with backend AudioChunkSchema
export interface AudioChunkPayload {
  meetingId: string;
  sequenceNumber: number; // 0, 1, 2, ...
  source: "microphone" | "system";
  timestamp: number; // Date.now()
  duration: number; // chunk duration in seconds
  sampleRate: number; // 16000
  channels: number; // 1
  samples: number; // number of samples
  data: string; // base64 encoded Float32Array
}

export interface AudioDevice {
  id: string;
  name: string;
  isInput: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  expiresAt?: number; // Unix timestamp when token expires
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  image?: string | null;
  organizationId: string | null;
  organizationName: string | null;
  needsOnboarding?: boolean;
  needsPersonalOnboarding?: boolean;
  /** User role in the organization */
  role?: string;
  /** Job title selected during onboarding */
  jobTitle?: string | null;
  /** Role-specific briefing profile derived by gateway from jobTitle/org role */
  briefingProfile?: BriefingProfile | null;
  /** IANA timezone captured from the user's device, e.g. America/New_York */
  timezone?: string | null;
  /** Effective permissions for the user */
  permissions?: string[];
}

/** Public account row for the device account switcher. Tokens stay in main. */
export interface StoredAccountSnapshot {
  id: string;
  email: string;
  name: string | null;
  image?: string | null;
  organizationId: string | null;
  organizationName: string | null;
}

export type LoginMode = "replace" | "add";

export type AccountSwitchError =
  | "recording_active"
  | "unknown_account"
  | "not_authenticated"
  | "account_limit"
  | "login_in_progress";

// Organization permissions (mirrored from gateway)
export const OrgPermission = {
  // Organization profile management
  ORG_VIEW: "org:view",
  ORG_UPDATE: "org:update",
  ORG_DELETE: "org:delete",

  // Member management
  MEMBER_VIEW: "member:view",
  MEMBER_INVITE: "member:invite",
  MEMBER_REMOVE: "member:remove",
  MEMBER_ROLE_UPDATE: "member:role_update",

  // Integration management
  INTEGRATION_VIEW: "integration:view",
  INTEGRATION_CONNECT: "integration:connect",
  INTEGRATION_DISCONNECT: "integration:disconnect",
  INTEGRATION_CONFIGURE: "integration:configure",

  // Meeting management
  MEETING_VIEW: "meeting:view",
  MEETING_CREATE: "meeting:create",
  MEETING_DELETE: "meeting:delete",
  MEETING_EXPORT: "meeting:export",
  MEETING_SHARE: "meeting:share",

  // Task management
  TASK_VIEW: "task:view",
  TASK_CREATE: "task:create",
  TASK_DELETE: "task:delete",
  TASK_SYNC: "task:sync",

  // Activity/audit log
  ACTIVITY_VIEW: "activity:view",

  // Policies management
  POLICY_VIEW: "policy:view",
  POLICY_UPDATE: "policy:update",
} as const;

export type OrgPermissionValue =
  (typeof OrgPermission)[keyof typeof OrgPermission];

/**
 * Check if user has a specific permission
 */
export function hasPermission(
  user: AuthUser | null,
  permission: OrgPermissionValue
): boolean {
  if (!user?.permissions) return false;
  return user.permissions.includes(permission);
}

/**
 * Check if user is admin or owner
 */
export function isAdminOrOwner(user: AuthUser | null): boolean {
  if (!user?.role) return false;
  return user.role === "admin" || user.role === "owner";
}

// Organization Settings Types
export interface OrgSettings {
  id: string;
  organizationId: string;
  displayName: string | null;
  timezone: string | null;
  allowMemberInvites: boolean;
  requireAdminApproval: boolean;
  meetingAutoShareMode: "off" | "organization" | "selected";
  meetingAutoShareUserIds: string[];
  defaultTaskDestination: TaskDestination;
  createdAt: string;
  updatedAt: string;
}

export type TaskDestination = "COLLABUTE" | "LINEAR" | "JIRA";

export interface IntegrationSettings {
  id: string;
  organizationId: string;
  integrationType: string;
  enabled: boolean;
  allowedRoles: string[];
  config: Record<string, unknown>;
  installedBy: string | null;
  installedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  organizationId: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

// Team Management Types
export interface TeamMember {
  id: string;
  userId: string;
  name: string | null;
  email: string;
  role: string;
  jobTitle: string | null;
  image: string | null;
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
  inviterName: string | null;
}

export type BillingTier = "starter" | "teams" | "businesses";

export type BillingInterval = "monthly" | "annual";

export interface BillingTierChange {
  tier: BillingTier;
  billingInterval?: BillingInterval;
  effectiveAt?: string;
  direction?: "upgrade" | "downgrade";
}

export interface TeamBillingError {
  code: string;
  message: string;
  requiredTier?: BillingTier;
  billingTeamSize?: number;
}

export interface TeamInvitationMutationResult {
  success: boolean;
  invitation?: TeamInvitation;
  error?: string;
  billingError?: TeamBillingError;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

// Q&A Types
export type RetrievalMode = "memory_first";
export type RetrievalContextScope = "home" | "meeting" | "task" | "task-list";
export type RetrievalFallbackReason =
  | "no_memory_items"
  | "low_confidence"
  | "insufficient_coverage";
export type RetrievalItemType =
  | "meeting"
  | "decision"
  | "topic"
  | "task"
  | "outcome"
  | "feedback"
  | "insight";
export type RetrievalItemSource =
  | "graph_memory"
  | "neo4j_memory"
  | "meeting_transcript"
  | "task_service"
  | "feedback_store";

export interface RetrievalThresholds {
  minScoreToAnswer: number;
  minItemsToSkipFallback: number;
}

export interface RetrievalLimits {
  memoryTopK: number;
  fallbackTopK: number;
}

export interface RetrievalConfig {
  mode: RetrievalMode;
  contextScope: RetrievalContextScope;
  query: string;
  meetingId?: string;
  taskId?: string;
  thresholds: RetrievalThresholds;
  limits: RetrievalLimits;
}

export interface RetrievalItem {
  id: string;
  type: RetrievalItemType;
  text: string;
  score: number;
  source: RetrievalItemSource;
  timestamp?: string;
  metadata?: Record<string, unknown>;
}

export interface RetrievalTrace {
  nodeId: string;
  relationPath?: string[];
  whySelected: string;
}

export interface RetrievalSummaryPayload {
  mode: RetrievalMode;
  contextScope: RetrievalContextScope;
  memory: {
    items: RetrievalItem[];
    traces: RetrievalTrace[];
    maxScore: number;
  };
  fallback: {
    used: boolean;
    reason?: RetrievalFallbackReason;
    items: RetrievalItem[];
  };
}

export interface QARequest {
  question?: string;
  contextMinutes?: number;
  context?: string; // Additional context like meeting brief/summary
  parts?: ChatMessagePart[];
  providerContext?: ChatProviderContext;
  selection?: {
    pendingId: string;
    optionId: string;
  };
  retrieval: RetrievalConfig;
}

export interface QAStatusResponse {
  available: boolean;
  rateLimitRemaining: number;
  transcriptAvailable: boolean;
}

export type QAStreamEventType =
  | "chunk"
  | "reasoning"
  | "done"
  | "error"
  | "tool_call"
  | "tool_result"
  | "step"
  | "retrieval_summary"
  | "follow_up_suggestions"
  | "artifact";

export type StreamStepStatus = "started" | "complete" | "error";

export type StreamStepSource = "system" | "context" | "tool" | "model";

export interface StreamStepInfo {
  id: string;
  key: string;
  label: string;
  status: StreamStepStatus;
  source: StreamStepSource;
  toolCallId?: string;
  detail?: string;
}

export interface QAStreamEvent {
  type: QAStreamEventType;
  sessionId?: string;
  content?: string;
  error?: string;
  toolCall?: ToolCallInfo;
  toolResult?: ToolResultInfo;
  step?: StreamStepInfo;
  retrievalSummary?: RetrievalSummaryPayload;
  suggestions?: string[];
  artifact?: import("./artifacts").ChatArtifactStreamUpdate;
}

// General chat types (context-aware AI chat without meeting)
export type ChatStreamEventType =
  | "chunk"
  | "reasoning"
  | "done"
  | "error"
  | "tool_call"
  | "tool_result"
  | "step"
  | "retrieval_summary"
  | "conversation_id"
  | "follow_up_suggestions"
  | "client_tool_call"
  // Progress of a file the agent is writing (createArtifact).
  | "artifact"
  // Sent by the main process (not the server) while a client tool call such
  // as a fill review is in flight, so the renderer's stall watchdog holds.
  | "keepalive";

export interface ToolCallInfo {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResultInfo {
  id: string;
  name?: string;
  result: {
    type: string;
    openByDefault?: boolean;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  };
}

export interface ChatStreamEvent {
  type: ChatStreamEventType;
  sessionId?: string;
  content?: string;
  conversationId?: string;
  error?: string;
  toolCall?: ToolCallInfo;
  toolResult?: ToolResultInfo;
  step?: StreamStepInfo;
  retrievalSummary?: RetrievalSummaryPayload;
  suggestions?: string[];
  // Set on "client_tool_call": the server wants the desktop to run a tool.
  // The main process runs it and posts the result; the renderer may show status.
  clientToolCall?: import("./browser").ClientToolCall;
  // Set on "artifact": generation progress, keyed by the tool call id.
  artifact?: import("./artifacts").ChatArtifactStreamUpdate;
}

export type IntegrationMentionProvider =
  | "google_calendar"
  | "outlook_calendar"
  | "caldav_calendar"
  | "calendly"
  | "calcom"
  | "linear"
  | "jira"
  | "slack"
  | "microsoft_teams"
  | "vercel"
  | "github"
  | "posthog"
  | "notion";

export interface ChatProviderContext {
  mentionedIntegrations?: IntegrationMentionProvider[];
  skippedIntegrations?: string[];
  posthog?: {
    projectId?: string;
  };
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  documentContext?: import("./documents").DocumentContext;
  message?: string;
  conversationId?: string;
  meetingId?: string;
  scheduleId?: string;
  providerType?: TaskProviderType;
  providerContext?: ChatProviderContext;
  history?: ChatHistoryMessage[];
  parts?: ChatMessagePart[];
  selection?: {
    pendingId: string;
    optionId: string;
  };
  retrieval: RetrievalConfig;
  // Set by the main process (not the renderer) when browserAgentEnabled is on.
  clientCapabilities?: import("./browser").ClientCapabilities;
}

export interface HomeChatSessionSummary {
  id: string;
  title: string;
  preview: string;
  /** Missing from servers older than chat history sorting. */
  createdAt?: string;
  updatedAt: string;
}

/** The user's conversation in a meeting's chat tab. */
export interface MeetingChatSummary {
  meetingId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface HomeChatHistoryResponse {
  sessions: HomeChatSessionSummary[];
  meetingChats: MeetingChatSummary[];
}

/** One row in the sidebar chat history: a home chat or a meeting chat. */
export type ChatHistoryItem =
  | {
      kind: "home";
      id: string;
      title: string;
      createdAt: string;
    }
  | {
      kind: "meeting";
      id: string;
      meetingId: string;
      title: string;
      createdAt: string;
    };

export interface HomeChatPastedTextDisplayPart {
  type: "pasted_text";
  label: string;
  text: string;
}

/** A saved document the user attached to their message from Documents. */
export interface HomeChatAttachedDocumentDisplayPart {
  type: "attached_document";
  documentId: string;
  name: string;
}

export type HomeChatAssistantConfirmationArtifactType =
  | "company_brain_preview"
  | "task_preview"
  | "bulk_task_preview"
  | "calendar_event_preview"
  | "booking_action_preview"
  | "schedule_preview"
  | "email_preview"
  | "notion_page_preview";

export interface HomeChatAssistantConfirmationDisplayPart {
  type: "assistant_confirmation";
  pendingId: string;
  artifactType: HomeChatAssistantConfirmationArtifactType;
  toolName: string;
  preview: {
    action?:
      | "ingest"
      | "correct"
      | "remove"
      | "create"
      | "update"
      | "assign"
      | "append"
      | "update_properties"
      | "delete"
      | "cancel"
      | "book_meeting"
      | "create_scheduling_link"
      | "reschedule";
    title?: string;
    description?: string;
    providerType?: string;
    destructive?: boolean;
    requiresConfirmation?: boolean;
  };
  confirmationState: "pending";
}

export interface HomeChatAssistantConfirmationReceiptDisplayPart {
  type: "assistant_confirmation_receipt";
  pendingId: string;
  state: "succeeded" | "failed" | "cancelled" | "in_progress";
  retryable: boolean;
}

export interface HomeChatFollowUpSuggestionsDisplayPart {
  type: "follow_up_suggestions";
  suggestions: string[];
}

/** A file the agent created. The card refetches its content on demand. */
export interface HomeChatGeneratedArtifactDisplayPart {
  type: "generated_artifact";
  artifactId: string;
  kind: import("./artifacts").ChatArtifactKind;
  title: string;
  version: number;
  mimeType: string;
}

/**
 * Presentation-only message metadata. These parts are deliberately separate
 * from `content` so large pasted context is not replayed into model history.
 */
export type HomeChatDisplayPart =
  | HomeChatPastedTextDisplayPart
  | HomeChatAttachedDocumentDisplayPart
  | HomeChatAssistantConfirmationDisplayPart
  | HomeChatAssistantConfirmationReceiptDisplayPart
  | HomeChatFollowUpSuggestionsDisplayPart
  | HomeChatGeneratedArtifactDisplayPart;

export interface HomeChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  displayParts?: HomeChatDisplayPart[];
  createdAt: string;
}

export interface HomeChatSessionMessagesResponse {
  sessionId: string;
  messages: HomeChatMessage[];
}

export interface HomeChatSyncMessage {
  role: "user" | "assistant";
  content: string;
  displayParts?: HomeChatDisplayPart[];
}

export type ChatMessagePart =
  | { type: "text"; text: string }
  | { type: "file"; mediaType: string; url: string; filename?: string };

// Task AI Types
export interface TaskAIInsightRequest {
  taskId: string;
  providerType: TaskProviderType;
}

export interface TaskAIInsightSuggestion {
  label: string;
  prompt: string;
}

export interface TaskAIInsightResponse {
  insight: string;
  suggestions: TaskAIInsightSuggestion[];
  stale: boolean;
}

export interface TaskChatRequest {
  taskId: string;
  message?: string;
  conversationId?: string;
  parts?: ChatMessagePart[];
  providerType: TaskProviderType;
  providerContext?: ChatProviderContext;
  retrieval: RetrievalConfig;
}

export type TaskChatStreamEvent = ChatStreamEvent;

export interface TaskChatMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** Files this reply made; their content loads on demand. */
  artifacts?: HomeChatGeneratedArtifactDisplayPart[];
}

export interface SuggestionContext {
  suggestionId: string;
  title: string;
  description: string | null;
  priority: NormalizedTaskPriority | null;
  assigneeName: string | null;
  triageTier: TriageTier | null;
  dueDate: string | null;
}

export interface SuggestionSummary {
  id: string;
  title: string;
  priority: NormalizedTaskPriority | null;
  assigneeName: string | null;
  triageTier: TriageTier | null;
}

export interface TaskListChatRequest {
  message: string;
  conversationId?: string;
  parts?: ChatMessagePart[];
  providerType: TaskProviderType;
  providerContext?: ChatProviderContext;
  retrieval: RetrievalConfig;
  /** The specific suggestion being edited, if any */
  suggestionContext?: SuggestionContext;
  /** Summary of all pending suggestions for AI queue awareness */
  suggestions?: SuggestionSummary[];
}

export type TaskListChatStreamEvent = ChatStreamEvent;

export type TaskListChatMessage = TaskChatMessage;

export const IPC_CHANNELS = {
  // Built-in browser for the chat agent
  BROWSER_GET_STATE: "browser:get-state",
  BROWSER_SET_BOUNDS: "browser:set-bounds",
  BROWSER_NAVIGATE: "browser:navigate",
  BROWSER_NEW_TAB: "browser:new-tab",
  BROWSER_CLOSE_TAB: "browser:close-tab",
  BROWSER_ACTIVATE_TAB: "browser:activate-tab",
  BROWSER_BACK: "browser:back",
  BROWSER_FORWARD: "browser:forward",
  BROWSER_RELOAD: "browser:reload",
  BROWSER_STOP_AGENT: "browser:stop-agent",
  BROWSER_FINISH_USER_STEP: "browser:finish-user-step",
  BROWSER_TAKE_OVER: "browser:take-over",
  BROWSER_KEEP_CONTROL: "browser:keep-control",
  BROWSER_RESPOND_FILL_REVIEW: "browser:respond-fill-review",
  BROWSER_GET_PENDING_FILL_REVIEWS: "browser:get-pending-fill-reviews",
  BROWSER_FILL_REVIEW_ENDED: "browser:fill-review-ended",
  BROWSER_STATE: "browser:state",
  BROWSER_REVEAL_REQUEST: "browser:reveal-request",
  BROWSER_FILL_REVIEW: "browser:fill-review",

  DOCUMENTS_CAPABILITIES: "documents:capabilities",
  DOCUMENTS_LIST: "documents:list",
  DOCUMENTS_GET: "documents:get",
  DOCUMENTS_CONTEXT: "documents:context",
  DOCUMENTS_UPLOAD: "documents:upload",
  DOCUMENTS_PROGRESS: "documents:progress",
  DOCUMENTS_RETRY: "documents:retry",
  DOCUMENTS_UPDATE: "documents:update",
  DOCUMENTS_DELETE: "documents:delete",
  DOCUMENTS_DOWNLOAD: "documents:download",

  ARTIFACTS_GET: "artifacts:get",
  ARTIFACTS_VERSIONS: "artifacts:versions",
  ARTIFACTS_FETCH_FILE: "artifacts:fetch-file",
  ARTIFACTS_SET_PREVIEW: "artifacts:set-preview",
  ARTIFACTS_RELEASE_PREVIEW: "artifacts:release-preview",
  ARTIFACTS_SAVE: "artifacts:save",
  ARTIFACTS_OPEN: "artifacts:open",
  ARTIFACTS_COPY_IMAGE: "artifacts:copy-image",
  ARTIFACTS_ADD_TO_DOCUMENTS: "artifacts:add-to-documents",
  // Meeting lifecycle
  MEETING_CREATE: "meeting:create",
  MEETING_START: "meeting:start",
  MEETING_END: "meeting:end",
  MEETING_ADD_PARTICIPANT: "meeting:add-participant",
  MEETING_GET: "meeting:get",

  // Meeting list & detail
  MEETINGS_LIST: "meetings:list",
  MEETINGS_GET_DETAIL: "meetings:get-detail",
  MEETINGS_DELETE: "meetings:delete",
  MEETINGS_GET_TRANSCRIPT: "meetings:get-transcript",
  MEETINGS_GET_MESSAGES: "meetings:get-messages",
  MEETINGS_GET_PREP_REPORT: "meetings:get-prep-report",
  MEETINGS_PREPARE_PREP_REPORT: "meetings:prepare-prep-report",
  MEETINGS_ANSWER_PREP_QUESTION: "meetings:answer-prep-question",
  MEETING_PREP_READY: "meeting:prep-ready",
  MEETINGS_GET_NOTES: "meetings:get-notes",
  MEETINGS_SAVE_NOTES: "meetings:save-notes",
  MEETINGS_SYNC_NOTES: "meetings:sync-notes",
  MEETINGS_ENSURE_FROM_CALENDAR_EVENT: "meetings:ensure-from-calendar-event",
  MEETINGS_REGENERATE_SUMMARY: "meetings:regenerate-summary",
  MEETINGS_GET_INTERNAL_SHARES: "meetings:get-internal-shares",
  MEETINGS_CREATE_INTERNAL_SHARES: "meetings:create-internal-shares",
  MEETINGS_REVOKE_INTERNAL_SHARE: "meetings:revoke-internal-share",

  // Recording (audio capture control)
  RECORDING_START: "recording:start",
  RECORDING_STOP: "recording:stop",
  RECORDING_PAUSE: "recording:pause",
  RECORDING_RESUME: "recording:resume",
  RECORDING_GET_STATE: "recording:get-state",
  RECORDING_STATE_CHANGED: "recording:state-changed",

  // Speech input
  SPEECH_INPUT_START: "speech-input:start",
  SPEECH_INPUT_STOP: "speech-input:stop",
  SPEECH_INPUT_GET_STATE: "speech-input:get-state",
  SPEECH_INPUT_STATE_CHANGED: "speech-input:state-changed",
  SPEECH_INPUT_TRANSCRIPT: "speech-input:transcript",
  VOICE_TRANSCRIPTION_GET_TOKEN: "voice-transcription:get-token",
  DICTATION_COMMAND: "dictation:command",
  DICTATION_READY: "dictation:ready",
  DICTATION_COMMIT: "dictation:commit",
  DICTATION_DISCARD: "dictation:discard",
  DICTATION_FAILED: "dictation:failed",
  DICTATION_GET_SHORTCUT: "dictation:get-shortcut",
  DICTATION_SET_SHORTCUT: "dictation:set-shortcut",
  DICTATION_BEGIN_CAPTURE: "dictation:begin-capture",
  DICTATION_END_CAPTURE: "dictation:end-capture",
  DICTATION_GET_HISTORY: "dictation:get-history",
  DICTATION_HISTORY_CHANGED: "dictation:history-changed",
  DICTATION_CLEAR_HISTORY: "dictation:clear-history",
  DICTATION_GET_STATS: "dictation:get-stats",
  DICTATION_STATS_CHANGED: "dictation:stats-changed",
  DICTATION_GET_DICTIONARY: "dictation:get-dictionary",
  DICTATION_SET_DICTIONARY: "dictation:set-dictionary",
  DICTATION_GET_ALLOWANCE: "dictation:get-allowance",
  DICTATION_GET_SYSTEM_KEY: "dictation:get-system-key",
  DICTATION_HUD: "dictation:hud",
  VOICE_AGENT_SUBMIT: "voice-agent:submit",
  VOICE_AGENT_SPOKEN: "voice-agent:spoken",
  VOICE_AGENT_CONNECT_RESULT: "voice-agent:connect-result",
  VOICE_AGENT_BARGE_IN: "voice-agent:barge-in",
  VOICE_LIVE_TOKEN: "voice-live:token",
  VOICE_LIVE_TOOL: "voice-live:tool",
  VOICE_LIVE_EVENT: "voice-live:event",
  /** Flow's state for the main window (mirrors the notch). */
  VOICE_GET_STATE: "voice:get-state",
  VOICE_STATE_CHANGED: "voice:state",
  VOICE_START_FLOW: "voice:start-flow",
  VOICE_STOP_FLOW: "voice:stop-flow",
  /** Flow's background jobs for the main window. */
  AGENT_JOBS_LIST: "agentJobs:list",
  AGENT_JOBS_ACT: "agentJobs:act",
  AGENT_JOBS_CHANGED: "agentJobs:changed",
  CLOUD_BROWSER_STATUS: "cloud-browser:status",
  FLOW_CHROME_STATUS: "flow-chrome:status",
  FLOW_CHROME_CONNECT: "flow-chrome:connect",
  FLOW_CHROME_STATUS_CHANGED: "flow-chrome:status-changed",
  CLOUD_BROWSER_CONNECT: "cloud-browser:connect",
  CLOUD_BROWSER_FORGET: "cloud-browser:forget",
  CLOUD_BROWSER_STATUS_CHANGED: "cloud-browser:status-changed",
  LOCAL_AGENTS_STATE: "local-agents:state",
  LOCAL_AGENTS_UPDATE: "local-agents:update",
  LOCAL_AGENTS_SIGN_IN: "local-agents:sign-in",
  LOCAL_AGENTS_INSTALL: "local-agents:install",
  LOCAL_AGENTS_ADD_PROJECT: "local-agents:add-project",
  LOCAL_AGENTS_REMOVE_PROJECT: "local-agents:remove-project",
  LOCAL_AGENTS_FIND_PROJECTS: "local-agents:find-projects",
  LOCAL_AGENTS_CHANGED: "local-agents:changed",
  DICTATION_OPEN_KEYBOARD_SETTINGS: "dictation:open-keyboard-settings",
  DICTATION_ALLOWANCE: "dictation:allowance",
  DICTATION_PAYWALL: "dictation:paywall",

  // Audio
  AUDIO_LEVEL: "audio:level",
  AUDIO_CHUNK: "audio:chunk",
  AUDIO_LIST_DEVICES: "audio:list-devices",

  // Permissions
  PERMISSIONS_CHECK: "permissions:check",
  PERMISSIONS_REQUEST: "permissions:request",
  PERMISSIONS_CHANGED: "permissions:changed",
  PERMISSIONS_START_MONITORING: "permissions:start-monitoring",
  PERMISSIONS_STOP_MONITORING: "permissions:stop-monitoring",

  // Tray
  TRAY_STATE_CHANGED: "tray:state-changed",
  TRAY_CLICKED: "tray:clicked",
  TRAY_EVENT: "tray:event",
  TRAY_START_RECORDING: "tray:start-recording",
  TRAY_STOP_RECORDING: "tray:stop-recording",
  TRAY_NAVIGATE: "tray:navigate",

  // Calendar
  CALENDAR_SYNC: "calendar:sync",
  CALENDAR_UPCOMING: "calendar:upcoming",
  MEETING_NOTIFICATION: "meeting:notification",
  MEETING_STARTING_SOON: "meeting:starting-soon",

  // Transcription
  TRANSCRIPTION_UPDATE: "transcription:update",
  TRANSCRIPTION_COMPLETE: "transcription:complete",
  MEETING_MODE_CHANGED: "meeting:mode-changed",
  MEETING_STATUS_CHANGED: "meeting:status-changed",
  MEETING_OVERVIEW_STARTED: "meeting:overview-started",
  MEETING_OVERVIEW_DELTA: "meeting:overview-delta",
  MEETING_OVERVIEW_COMPLETED: "meeting:overview-completed",
  MEETING_OVERVIEW_FAILED: "meeting:overview-failed",

  // Q&A
  QA_ASK: "qa:ask",
  QA_ASK_WITH_FILES: "qa:ask-with-files",
  QA_STREAM: "qa:stream",
  QA_CANCEL: "qa:cancel",
  QA_STATUS: "qa:status",

  // General Chat
  CHAT_SEND: "chat:send",
  CHAT_SEND_WITH_FILES: "chat:send-with-files",
  CHAT_CANCEL: "chat:cancel",
  CHAT_STREAM: "chat:stream",
  CHAT_CONFIRM_ACTION: "chat:confirm-action",
  HOME_CHAT_SESSIONS_LIST: "home-chat:sessions-list",
  HOME_CHAT_SESSION_MESSAGES: "home-chat:session-messages",
  HOME_CHAT_SESSION_SYNC: "home-chat:session-sync",
  HOME_CHAT_SESSION_DELETE: "home-chat:session-delete",
  HOME_CHAT_SESSION_RENAME: "home-chat:session-rename",
  MEETING_CHAT_DELETE: "meeting-chat:delete",
  PROACTIVE_DECK_GET: "proactive-deck:get",
  BLOCKER_ESCALATION_PREPARE: "blocker-escalation:prepare",
  BLOCKER_ESCALATION_SLACK_DRAFT: "blocker-escalation:slack-draft",
  DAILY_BRIEFING_GET: "daily-briefing:get",
  MORNING_BRIEFING_GET: "morning-briefing:get",

  // Auth
  AUTH_LOGIN: "auth:login",
  AUTH_USER_UPDATED: "auth:user-updated",
  AUTH_LOGIN_START: "auth:login-start",
  AUTH_LOGOUT: "auth:logout",
  AUTH_GET_TOKEN: "auth:get-token",
  AUTH_SET_TOKEN: "auth:set-token",
  AUTH_CLEAR_TOKEN: "auth:clear-token",
  AUTH_GET_USER: "auth:get-user",
  AUTH_IS_AUTHENTICATED: "auth:is-authenticated",
  AUTH_VALIDATE_SESSION: "auth:validate-session",
  AUTH_REFRESH_SESSION: "auth:refresh-session",
  AUTH_ERROR: "auth:error",
  AUTH_LIST_ACCOUNTS: "auth:list-accounts",
  AUTH_ADD_ACCOUNT: "auth:add-account",
  AUTH_SWITCH_ACCOUNT: "auth:switch-account",
  AUTH_ACCOUNT_SWITCHED: "auth:account-switched",

  // Window
  WINDOW_SHOW: "window:show",
  WINDOW_HIDE: "window:hide",
  WINDOW_TOGGLE: "window:toggle",

  // App
  APP_VERSION: "app:version",
  APP_ENVIRONMENT: "app:environment",
  APP_QUIT: "app:quit",
  UI_PREFERENCES_GET: "ui:preferences:get",
  UI_PREFERENCES_SET: "ui:preferences:set",
  MEETING_CAPTURE_AUTOMATION_GET: "meeting-capture:automation:get",
  MEETING_CAPTURE_AUTOMATION_SET: "meeting-capture:automation:set",
  MEETING_CAPTURE_UPCOMING_GET: "meeting-capture:upcoming:get",
  MEETING_CAPTURE_RETRY: "meeting-capture:retry",
  UI_THEME_SET: "ui:theme:set",
  RECORDING_PILL_DISMISS: "recording-pill:dismiss",
  RECORDING_PILL_SET_BOUNDS: "recording-pill:set-bounds",
  RECORDING_PILL_DRAG_MOVE: "recording-pill:drag-move",
  RECORDING_PILL_SNAP_EDGE: "recording-pill:snap-edge",
  LIVE_CUE_CHANGED: "live-cue:changed",
  LIVE_CUE_GET: "live-cue:get",
  LIVE_CUE_DISMISS: "live-cue:dismiss",
  LIVE_CUE_DISPATCH: "live-cue:dispatch",
  LIVE_CUE_REQUEST_CATCH_UP: "live-cue:request-catch-up",
  LIVE_CUE_SET_COLLAPSE_HELD: "live-cue:set-collapse-held",
  MEETING_PROMPT_SHOW: "meeting-prompt:show",
  MEETING_PROMPT_HIDE: "meeting-prompt:hide",
  MEETING_PROMPT_START_RECORDING: "meeting-prompt:start-recording",
  MEETING_PROMPT_DISMISS: "meeting-prompt:dismiss",
  MEETING_PROMPT_SHOW_ACTIONS: "meeting-prompt:show-actions",
  MEETING_END_PROMPT_SHOW: "meeting-end-prompt:show",
  MEETING_END_PROMPT_HIDE: "meeting-end-prompt:hide",
  MEETING_END_PROMPT_CANCEL: "meeting-end-prompt:cancel",

  // Network
  NETWORK_STATUS: "network:status",
  NETWORK_GET_STATUS: "network:get-status",

  // Updates
  UPDATE_CHECK: "update:check",
  UPDATE_DOWNLOAD: "update:download",
  UPDATE_INSTALL: "update:install",
  UPDATE_STATUS: "update:status",
  UPDATE_STATUS_CHANGED: "update:status-changed",

  // Integrations
  INTEGRATION_CONNECT: "integration:connect",
  INTEGRATION_DISCONNECT: "integration:disconnect",
  INTEGRATION_STATUS: "integration:status",
  INTEGRATION_CALLBACK: "integration:callback",

  // Calendar Events
  CALENDAR_EVENTS: "calendar:events",
  CALENDAR_EVENT_REMINDER: "calendar:event-reminder",
  CALENDAR_WATCH_SYNC_STARTED: "calendar:watch-sync-started",
  CALENDAR_WATCH_SYNC_COMPLETED: "calendar:watch-sync-completed",
  CALENDAR_DISMISS_EVENT: "calendar:dismiss-event",

  // Notifications
  NOTIFICATION_SHOW: "notification:show",
  NOTIFICATION_CLICKED: "notification:clicked",
  NOTIFICATION_EVENT: "notification:event",
  NOTIFICATION_SETTINGS_GET: "notification:settings:get",
  NOTIFICATION_SETTINGS_SET: "notification:settings:set",
  NOTIFICATION_PREFERENCES_GET: "notification:preferences:get",
  NOTIFICATION_PREFERENCES_UPDATE: "notification:preferences:update",

  // Widgets (WorkOS Pipes)
  WIDGET_TOKEN: "widget:token",

  // Folders/Collections
  FOLDERS_LIST: "folders:list",
  FOLDERS_CREATE: "folders:create",
  FOLDERS_UPDATE: "folders:update",
  FOLDERS_DELETE: "folders:delete",
  FOLDERS_ADD_ITEMS: "folders:add-items",
  FOLDERS_REMOVE_ITEM: "folders:remove-item",
  FOLDERS_GET_ITEM_FOLDERS: "folders:get-item-folders",
  FOLDERS_GET_ITEMS: "folders:get-items",
  FOLDERS_REORDER: "folders:reorder",
  FOLDERS_SHOW_CONTEXT_MENU: "folders:show-context-menu",

  // Google Calendar OAuth
  GOOGLE_CALENDAR_CONNECT: "google-calendar:connect",
  GOOGLE_CALENDAR_CALLBACK: "google-calendar:callback",
  GOOGLE_CALENDAR_DISCONNECT: "google-calendar:disconnect",
  GOOGLE_CALENDAR_STATUS: "google-calendar:status",

  // Outlook Calendar OAuth
  OUTLOOK_CALENDAR_CONNECT: "outlook-calendar:connect",
  OUTLOOK_CALENDAR_CALLBACK: "outlook-calendar:callback",
  OUTLOOK_CALENDAR_DISCONNECT: "outlook-calendar:disconnect",
  OUTLOOK_CALENDAR_STATUS: "outlook-calendar:status",

  // CalDAV calendars (iCloud, Fastmail, Yahoo, Zoho, Nextcloud, any server)
  CALDAV_LIST_ACCOUNTS: "caldav:list-accounts",
  CALDAV_CONNECT: "caldav:connect",
  CALDAV_UPDATE_CALENDARS: "caldav:update-calendars",
  CALDAV_REAUTH: "caldav:reauth",
  CALDAV_DISCONNECT: "caldav:disconnect",
  CALDAV_STATUS: "caldav:status",

  // Calendly OAuth (booking source)
  CALENDLY_CONNECT: "calendly:connect",
  CALENDLY_CALLBACK: "calendly:callback",
  CALENDLY_DISCONNECT: "calendly:disconnect",
  CALENDLY_STATUS: "calendly:status",

  // Cal.com OAuth (booking source)
  CALCOM_CONNECT: "calcom:connect",
  CALCOM_CALLBACK: "calcom:callback",
  CALCOM_DISCONNECT: "calcom:disconnect",
  CALCOM_STATUS: "calcom:status",

  // Inbox (user notifications)
  INBOX_LIST: "inbox:list",
  INBOX_MARK_READ: "inbox:mark-read",
  INBOX_MARK_ALL_READ: "inbox:mark-all-read",
  INBOX_UNREAD_COUNT: "inbox:unread-count",
  INBOX_DELETE: "inbox:delete",
  INBOX_ON_NEW: "inbox:on-new",

  // Schedules / Automations
  SCHEDULES_LIST: "schedules:list",
  SCHEDULES_GET: "schedules:get",
  SCHEDULES_CREATE: "schedules:create",
  SCHEDULES_UPDATE: "schedules:update",
  SCHEDULES_DELETE: "schedules:delete",
  SCHEDULES_LIST_RUNS: "schedules:list-runs",
  SCHEDULES_RUN_NOW: "schedules:run-now",
  SCHEDULES_CANCEL_RUN: "schedules:cancel-run",

  // Task AI Chat (per-task)
  TASK_CHAT_INSIGHT: "task-chat:insight",
  TASK_CHAT_SEND: "task-chat:send",
  TASK_CHAT_STREAM: "task-chat:stream",
  TASK_CHAT_MESSAGES: "task-chat:messages",
  TASK_CHAT_CONFIRM_ACTION: "task-chat:confirm-action",

  // Task List AI Chat (task-list-level co-pilot)
  TASK_LIST_CHAT_SEND: "task-list-chat:send",
  TASK_LIST_CHAT_STREAM: "task-list-chat:stream",
  TASK_LIST_CHAT_MESSAGES: "task-list-chat:messages",
  TASK_LIST_CHAT_CONFIRM_ACTION: "task-list-chat:confirm-action",

  // External Tasks (Linear, Jira, etc.)
  EXTERNAL_TASKS_LIST: "external-tasks:list",
  EXTERNAL_TASKS_GET: "external-tasks:get",
  EXTERNAL_TASKS_SYNC: "external-tasks:sync",
  EXTERNAL_TASKS_AUTO_ASSIGN: "external-tasks:auto-assign",
  EXTERNAL_TASKS_UPDATE: "external-tasks:update",
  EXTERNAL_TASKS_SYNC_STATUS: "external-tasks:sync-status",

  // Linear Integration
  LINEAR_STATUS: "linear:status",
  LINEAR_CONNECT: "linear:connect",
  LINEAR_CALLBACK: "linear:callback",
  LINEAR_DISCONNECT: "linear:disconnect",
  LINEAR_TEAMS: "linear:teams",
  LINEAR_SET_DEFAULT_TEAM: "linear:set-default-team",
  LINEAR_TEAM_MEMBERS: "linear:team-members",
  LINEAR_IMAGE_PROXY: "linear:image-proxy",

  // Jira Integration
  JIRA_STATUS: "jira:status",
  JIRA_CONNECT: "jira:connect",
  JIRA_DISCONNECT: "jira:disconnect",
  JIRA_PROJECTS: "jira:projects",
  JIRA_SET_DEFAULT_PROJECT: "jira:set-default-project",
  JIRA_TEAM_MEMBERS: "jira:team-members",

  // Vercel Integration
  VERCEL_STATUS: "vercel:status",
  VERCEL_CONNECT: "vercel:connect",
  VERCEL_DISCONNECT: "vercel:disconnect",

  // Provider MCP Integrations
  GITHUB_MCP_STATUS: "github-mcp:status",
  GITHUB_MCP_CONNECT: "github-mcp:connect",
  GITHUB_MCP_DISCONNECT: "github-mcp:disconnect",
  GITHUB_MCP_REPOS: "github-mcp:repos",
  GITHUB_MCP_BRANCHES: "github-mcp:branches",
  CODING_AGENT_STATUS: "coding-agent:status",
  CODING_AGENT_CONNECT: "coding-agent:connect",
  CODING_AGENT_DISCONNECT: "coding-agent:disconnect",
  GRANOLA_STATUS: "granola:status",
  GRANOLA_CONNECT: "granola:connect",
  GRANOLA_DISCONNECT: "granola:disconnect",
  GRANOLA_IMPORT_PREVIEW: "granola:import-preview",
  GRANOLA_IMPORT_PREVIEW_CSV: "granola:import-preview-csv",
  GRANOLA_IMPORT_START: "granola:import-start",
  GRANOLA_IMPORT_STATUS: "granola:import-status",
  IMPLEMENTATIONS_LIST: "implementations:list",
  IMPLEMENTATIONS_CREATE: "implementations:create",
  IMPLEMENTATIONS_CANCEL: "implementations:cancel",
  IMPLEMENTATIONS_SUGGEST: "implementations:suggest",
  IMPLEMENTATIONS_PREFLIGHT: "implementations:preflight",
  IMPLEMENTATIONS_REVIEW_GET: "implementations:review-get",
  IMPLEMENTATIONS_REVIEW: "implementations:review",
  REPO_BINDINGS_LIST: "repo-bindings:list",
  REPO_BINDINGS_CREATE: "repo-bindings:create",
  REPO_BINDINGS_UPDATE: "repo-bindings:update",
  REPO_BINDINGS_DELETE: "repo-bindings:delete",
  AGENT_PROPOSALS_APPROVE: "agent-proposals:approve",
  AGENT_PROPOSALS_REJECT: "agent-proposals:reject",
  POSTHOG_MCP_STATUS: "posthog-mcp:status",
  POSTHOG_MCP_CONNECT: "posthog-mcp:connect",
  POSTHOG_MCP_PROJECTS: "posthog-mcp:projects",
  POSTHOG_MCP_SELECT_PROJECT: "posthog-mcp:select-project",
  POSTHOG_MCP_DISCONNECT: "posthog-mcp:disconnect",

  // Notion Integration
  NOTION_STATUS: "notion:status",
  NOTION_CONNECT: "notion:connect",
  NOTION_DISCONNECT: "notion:disconnect",
  NOTION_CALLBACK: "notion:callback",

  // Slack Integration
  SLACK_STATUS: "slack:status",
  SLACK_CONNECT: "slack:connect",
  SLACK_DISCONNECT: "slack:disconnect",
  INTEGRATIONS_ALL_STATUS: "integrations:all-status",
  SLACK_CHANNELS: "slack:channels",
  SLACK_CALLBACK: "slack:callback",

  // Suggestions (AI task suggestions)
  SUGGESTIONS_LIST: "suggestions:list",
  SUGGESTIONS_PENDING_COUNT: "suggestions:pending-count",
  SUGGESTIONS_PENDING_COUNTS_BY_MEETING:
    "suggestions:pending-counts-by-meeting",
  SUGGESTIONS_APPROVE: "suggestions:approve",
  SUGGESTIONS_REJECT: "suggestions:reject",
  SUGGESTIONS_MODIFY: "suggestions:modify",
  SUGGESTIONS_GET: "suggestions:get",
  SUGGESTIONS_TRANSFORM: "suggestions:transform",
  SUGGESTION_CREATED: "suggestion:created",

  // Smart action layer (meeting action map)
  MEETING_ACTIONS_LIST: "meeting-actions:list",
  MEETING_ACTIONS_DETECT_SELECTION: "meeting-actions:detect-selection",
  MEETING_ACTIONS_DISPATCH: "meeting-actions:dispatch",
  MEETING_ACTIONS_SET_STATUS: "meeting-actions:set-status",
  MEETING_TRAIL_GET: "meeting-trail:get",
  MEETING_TRAIL_RECORD_SHARE: "meeting-trail:record-share",

  // Slack Channel Monitors
  SLACK_MONITORS_LIST: "slack:monitors:list",
  SLACK_MONITORS_CREATE: "slack:monitors:create",
  SLACK_MONITORS_UPDATE: "slack:monitors:update",
  SLACK_MONITORS_DELETE: "slack:monitors:delete",

  // Slack Suggestions
  SLACK_SUGGESTIONS_LIST: "slack:suggestions:list",
  SLACK_SUGGESTIONS_GET: "slack:suggestions:get",
  SLACK_SUGGESTIONS_SEND: "slack:suggestions:send",
  SLACK_SUGGESTIONS_SKIP: "slack:suggestions:skip",
  SLACK_SUGGESTIONS_EDIT: "slack:suggestions:edit",
  SLACK_SUGGESTIONS_SNOOZE: "slack:suggestions:snooze",
  SLACK_SUGGESTIONS_PENDING_COUNT: "slack:suggestions:pending-count",
  SLACK_SUGGESTION_READY: "slack:suggestion:ready",

  // Slack Participant Matching
  SLACK_MATCH_PARTICIPANTS: "slack:match-participants",

  // Slack Proactive
  SLACK_PROACTIVE_CONFIG_GET: "slack:proactive:config:get",
  SLACK_PROACTIVE_CONFIG_UPDATE: "slack:proactive:config:update",
  SLACK_PROACTIVE_RUN: "slack:proactive:run",

  // Microsoft Teams Integration
  TEAMS_STATUS: "teams:status",
  TEAMS_CONNECT: "teams:connect",
  TEAMS_DISCONNECT: "teams:disconnect",
  TEAMS_CALLBACK: "teams:callback",
  TEAMS_TEAMS_LIST: "teams:teams:list",
  TEAMS_CHANNELS: "teams:channels",

  // iMessage Agent
  IMESSAGE_STATUS: "imessage:status",
  IMESSAGE_SETUP_CODE: "imessage:setup-code",
  IMESSAGE_SETTINGS_UPDATE: "imessage:settings:update",
  IMESSAGE_DISABLE: "imessage:disable",

  // Teams Channel Monitors
  TEAMS_MONITORS_LIST: "teams:monitors:list",
  TEAMS_MONITORS_CREATE: "teams:monitors:create",
  TEAMS_MONITORS_UPDATE: "teams:monitors:update",
  TEAMS_MONITORS_DELETE: "teams:monitors:delete",

  // Teams Suggestions
  TEAMS_SUGGESTIONS_LIST: "teams:suggestions:list",
  TEAMS_SUGGESTIONS_SEND: "teams:suggestions:send",
  TEAMS_SUGGESTIONS_DISMISS: "teams:suggestions:dismiss",
  TEAMS_SUGGESTIONS_PENDING_COUNT: "teams:suggestions:pending-count",
  TEAMS_SUGGESTION_READY: "teams:suggestion:ready",

  // Teams Participant Matching
  TEAMS_MATCH_PARTICIPANTS: "teams:match-participants",

  // Teams Proactive
  TEAMS_PROACTIVE_CONFIG_GET: "teams:proactive:config:get",
  TEAMS_PROACTIVE_CONFIG_UPDATE: "teams:proactive:config:update",
  TEAMS_PROACTIVE_RUN: "teams:proactive:run",

  // Shell
  SHELL_OPEN_EXTERNAL: "shell:open-external",

  // Onboarding
  ONBOARDING_COMPLETE: "onboarding:complete",
  ONBOARDING_COMPLETE_PERSONAL: "onboarding:complete-personal",
  ONBOARDING_SKIP: "onboarding:skip",

  // Referral
  REFERRAL_GET_INFO: "referral:get-info",
  REFERRAL_GET_HISTORY: "referral:get-history",
  REFERRAL_CREDITS_BALANCE: "referral:credits-balance",
  REFERRAL_CREDITS_TRANSACTIONS: "referral:credits-transactions",

  // Agent access (MCP apps and API keys)
  AGENT_ACCESS_LIST_MCP_CONNECTIONS: "agent-access:list-mcp-connections",
  AGENT_ACCESS_REVOKE_MCP_CONNECTION: "agent-access:revoke-mcp-connection",
  AGENT_ACCESS_LIST_API_KEYS: "agent-access:list-api-keys",
  AGENT_ACCESS_REVOKE_API_KEY: "agent-access:revoke-api-key",

  // Team
  TEAM_LIST_MEMBERS: "team:list-members",
  TEAM_LIST_INVITATIONS: "team:list-invitations",
  TEAM_SEND_INVITATION: "team:send-invitation",
  TEAM_REVOKE_INVITATION: "team:revoke-invitation",
  TEAM_UPDATE_MEMBER_ROLE: "team:update-member-role",
  TEAM_REMOVE_MEMBER: "team:remove-member",
  TEAM_APPROVE_INVITATION: "team:approve-invitation",
  TEAM_REJECT_INVITATION: "team:reject-invitation",

  // Billing
  BILLING_GET_STATUS: "billing:get-status",
  BILLING_GET_ENTITLEMENT: "billing:get-entitlement",
  BILLING_CREATE_CHECKOUT: "billing:create-checkout",
  BILLING_CREATE_PORTAL: "billing:create-portal",
  BILLING_REQUEST_UPGRADE: "billing:request-upgrade",
  BILLING_SUCCESS: "billing:success",
  BILLING_CANCEL: "billing:cancel",

  // Organization Settings
  ORG_GET_SETTINGS: "org:get-settings",
  ORG_UPDATE_SETTINGS: "org:update-settings",
  ORG_GET_ACTIVITY_LOG: "org:get-activity-log",
  ORG_LIST_INTEGRATION_SETTINGS: "org:list-integration-settings",
  ORG_UPDATE_INTEGRATION_SETTINGS: "org:update-integration-settings",
  ORG_GET_MY_PERMISSIONS: "org:get-my-permissions",

  // Meeting Share (post-meeting auto-share)
  MEETING_SHARE_READY: "meeting:share-ready",
  MEETING_SHARE_TO_SLACK: "meeting:share-to-slack",
  MEETING_SHARE_TO_TEAMS: "meeting:share-to-teams",
  MEETING_SHARE_DISMISS: "meeting:share-dismiss",

  // Share Link (copyable URL)
  MEETING_GET_SHARE_LINK: "meeting:get-share-link",
  MEETING_CREATE_SHARE_LINK: "meeting:create-share-link",

  // Clipboard (main process for reliability)
  CLIPBOARD_WRITE_TEXT: "clipboard:write-text",

  // Feedback
  FEEDBACK_UPLOAD: "feedback:upload",
  FEEDBACK_LIST: "feedback:list",
  FEEDBACK_GET: "feedback:get",
  FEEDBACK_SEARCH: "feedback:search",

  // Product Insights
  INSIGHTS_DASHBOARD: "insights:dashboard",
  INSIGHTS_PAIN_POINTS: "insights:pain-points",
  INSIGHTS_FEATURE_REQUESTS: "insights:feature-requests",
  INSIGHTS_DETAIL: "insights:detail",
  INSIGHTS_TRENDS: "insights:trends",

  // Build Recommendations
  RECOMMENDATIONS_LIST: "recommendations:list",
  RECOMMENDATIONS_GENERATE: "recommendations:generate",
  RECOMMENDATIONS_APPROVE: "recommendations:approve",
  RECOMMENDATIONS_REJECT: "recommendations:reject",

  // Behavior Learning
  BEHAVIOR_RECORD_EVENTS: "behavior:record-events",
  BEHAVIOR_GET_PROFILE: "behavior:get-profile",
  AI_BEHAVIOR_PREFERENCES_GET: "ai-behavior:preferences:get",
  AI_BEHAVIOR_PREFERENCES_UPDATE: "ai-behavior:preferences:update",

  // PostHog Analytics (session linking)
  POSTHOG_SET_SESSION_CONTEXT: "posthog:set-session-context",
  POSTHOG_LOG: "posthog:log",
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

// WebSocket events aligned with backend
export const WS_EVENTS = {
  CLIENT: {
    AUTHENTICATE: "authenticate",
    MEETING_JOIN: "meeting:join",
    MEETING_LEAVE: "meeting:leave",
    AUDIO_CHUNK: "audio:chunk",
    AUDIO_END: "audio:end",
    MEETING_MODE_DETECTED: "meeting:mode-detected",
    SPEECH_INPUT_START: "speech-input:start",
    SPEECH_INPUT_CHUNK: "speech-input:chunk",
    SPEECH_INPUT_STOP: "speech-input:stop",
  },
  SERVER: {
    MEETING_JOINED: "meeting:joined",
    MEETING_STARTED: "meeting:started",
    MEETING_MODE_CHANGED: "meeting:mode-changed",
    TRANSCRIPT_REALTIME: "transcript:realtime",
    SPEECH_INPUT_STARTED: "speech-input:started",
    SPEECH_INPUT_TRANSCRIPT: "speech-input:transcript",
    SPEECH_INPUT_ERROR: "speech-input:error",
    SPEECH_INPUT_STOPPED: "speech-input:stopped",
    CALENDAR_EVENT_REMINDER: "calendar:event-reminder",
    CALENDAR_WATCH_SYNC_STARTED: "calendar:watch-sync-started",
    CALENDAR_WATCH_SYNC_COMPLETED: "calendar:watch-sync-completed",
    MEETING_STATUS_CHANGED: "meeting:status-changed",
    MEETING_OVERVIEW_STARTED: "meeting:overview-started",
    MEETING_OVERVIEW_DELTA: "meeting:overview-delta",
    MEETING_OVERVIEW_COMPLETED: "meeting:overview-completed",
    MEETING_OVERVIEW_FAILED: "meeting:overview-failed",
    MEETING_PREP_READY: "meeting:prep-ready",
    ERROR: "error",
    // Inbox notifications
    INBOX_NOTIFICATION: "inbox:notification",
    // A background agent job changed (meeting-service agent-jobs)
    AGENT_JOB_UPDATED: "agent-job:updated",
    SUGGESTION_CREATED: "suggestion:created",
    TASK_UPDATED: "task:updated",
    // Slack suggestions (from communication-service via meeting-service)
    SLACK_SUGGESTION_READY: "slack:suggestion-ready",
    // Teams suggestions (from communication-service via meeting-service)
    TEAMS_SUGGESTION_READY: "teams:suggestion-ready",
    // Post-meeting share content ready
    MEETING_SHARE_READY: "meeting:share-ready",
  },
} as const;

// WebSocket event payloads
export interface InboxNotificationEvent {
  notification: InboxNotification;
}

export interface SuggestionCreatedEvent {
  meetingId: string;
  suggestionCount: number;
  suggestions: TaskSuggestion[];
}

export interface TaskUpdatedEvent {
  taskId: string;
  externalKey: string;
  action: "created" | "updated" | "completed";
}

export interface MeetingStartedEvent {
  meetingId: string;
  title: string | null;
  startedAt: string;
}

export interface MeetingModeDetectedPayload {
  meetingId: string;
  mode: MeetingMode;
  confidence: number;
  detectedAt: string;
}

export interface MeetingModeChangedEvent {
  meetingId: string;
  mode: MeetingMode;
  confidence: number;
  detectedAt: string;
}

export interface MeetingStatusChangedEvent {
  meetingId: string;
  title: string;
  previousStatus: MeetingStatus;
  newStatus: MeetingStatus;
}

export interface MeetingOverviewStartedEvent {
  meetingId: string;
}

export interface MeetingOverviewDeltaEvent {
  meetingId: string;
  sequence: number;
  text: string;
}

export interface MeetingOverviewCompletedEvent {
  meetingId: string;
  title: string;
  brief: string;
  aiModel: string;
}

export interface MeetingOverviewFailedEvent {
  meetingId: string;
  message: string;
}

export interface NotificationClickData {
  type: "meeting-reminder" | "transcript-ready" | "inbox-notification";
  meetingId?: string;
  meetingUrl?: string;
  eventId?: string;
  notificationId?: string;
  actionUrl?: string | null;
}

export interface MeetingDetectedPromptPayload {
  eventId: string;
  title: string;
  meetingUrl: string | null;
  sourceLabel: string;
  sourceApp?: string;
  /** Fingerprint from MeetingDetectorService for auto-end watching. */
  detectionId?: string;
  detectedAt: string;
  calendarAttendees?: string[];
}

export type MeetingEndedPromptReason =
  | "left_signal"
  | "absent"
  | "silence"
  | "calendar_end"
  | "sleep";

export interface MeetingEndedPromptPayload {
  detectionId: string;
  title: string;
  meetingUrl: string | null;
  sourceApp: string;
  reason: MeetingEndedPromptReason;
  endsAt: string;
}

export interface ApiConfig {
  baseUrl: string;
  wsUrl: string;
}

// Integration Types
export type IntegrationProvider =
  | "google-calendar"
  | "slack"
  | "linear"
  | "vercel"
  | "zoom"
  | "outlook"
  | "notion"
  | "granola";

export interface IntegrationCodeResponse {
  code: string;
  expiresIn: number;
  connectUrl: string;
}

export type TokenSource = "workos" | "direct";

export interface IntegrationStatus {
  connected: boolean;
  email: string | null;
  scopes: string[];
  lastSyncedAt: string | null;
  error: string | null;
  tokenSource?: TokenSource | null;
}

export interface CalendarEventReminder {
  eventId: string;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  minutesUntil: number;
  reminderType: "10min" | "1min";
  attendees?: string[];
  /** Set on the 10-minute reminder when a prep note is already stored. */
  prepReady?: boolean;
}

export interface CalendarWatchSyncStartedEvent {
  userId: string;
  reason: "webhook" | "manual" | "freshness" | "connect" | "renewal";
  startedAt: string;
}

export interface CalendarWatchSyncCompletedEvent {
  userId: string;
  reason: "webhook" | "manual" | "freshness" | "connect" | "renewal";
  startedAt: string;
  completedAt: string;
  created: number;
  updated: number;
  deleted: number;
  skipped?: number;
}

export type CalendarEventProvider =
  | "google"
  | "outlook"
  | "caldav"
  | "calendly"
  | "calcom";

export interface CalendarEventBooking {
  provider: BookingProvider;
  bookingId: string;
  eventTypeName: string | null;
  status: string;
  invitees: Array<{
    name: string | null;
    email: string;
    timezone: string | null;
  }>;
  formAnswers: Array<{ question: string; answer: string }>;
  rescheduleUrl: string | null;
  cancelUrl: string | null;
}

export interface CalendarEvent {
  id: string;
  provider?: CalendarEventProvider;
  /** Set when a Calendly or Cal.com booking matches this event. */
  booking?: CalendarEventBooking | null;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  sourceUrl?: string | null;
  attendees: string[];
  prep?: { mode: "question" | "report" } | null;
  attendeeProfiles?: Array<{
    email: string;
    displayName: string | null;
    avatarUrl?: string | null;
  }>;
}

export type SettingsTabId =
  | "profile"
  /** Flow's voice: the ⌘⌘ shortcut, spoken replies, the language you speak. */
  | "voice"
  | "dictation"
  /** Coding agents on this Mac, and repository defaults. */
  | "agents"
  /** Flow in Chrome, the cloud browser, and the built-in browser. */
  | "browsers"
  | "ai-behavior"
  | "notifications"
  | "integrations"
  | "communication-agent"
  | "mcp"
  | "team"
  | "refer"
  | "billing"
  | "organization"
  | "about"
  | "support"
  | "support-requests";

export type TrayNavigationEvent =
  | {
      type: "open-settings";
      tab?: SettingsTabId;
    }
  | {
      /** A home chat session, e.g. a background job's receipt. */
      type: "open-home-chat";
      sessionId: string;
    }
  | {
      type: "open-meeting";
      meetingId: string;
      upcomingContext?: UpcomingMeetingContext | null;
    }
  | {
      type: "open-calendar-event";
      meetingUrl: string | null;
      startTime: string;
      endTime: string;
    }
  | {
      type: "open-schedule";
      scheduleId: string;
      runId?: string;
    };

// Notification settings
export interface NotificationSettings {
  enabled: boolean;
  sound: boolean;
  meetingReminders: boolean;
  reminderMinutesBefore: number[];
}

export type ThemeMode = "system" | "light" | "dark";

export type RecordingPillEdge = "bottom" | "top" | "left" | "right";

/**
 * When the voice agent speaks its replies. Otherwise they show on the notch
 * only, and you can still talk to it either way.
 */
export type VoiceRepliesMode = "always" | "headphones" | "off";

export function normalizeVoiceRepliesMode(value: unknown): VoiceRepliesMode {
  return value === "headphones" || value === "off" ? value : "always";
}

/**
 * The language the user talks to Flow (and dictates) in: "app" follows the
 * interface language. Separate because the speech model takes one language:
 * told to expect English, it writes Persian speech out in Latin letters.
 */
export type VoiceLanguage = "app" | AppLanguage;

export function normalizeVoiceLanguage(value: unknown): VoiceLanguage {
  return isAppLanguage(value) ? value : "app";
}

export function resolveVoiceLanguage(
  voice: VoiceLanguage,
  app: AppLanguage
): AppLanguage {
  return voice === "app" ? app : voice;
}

export interface UiPreferences {
  recordingPillEnabled: boolean;
  autoStartRecordingEnabled: boolean;
  meetingBotAutoCaptureEnabled: boolean;
  recordingPillEdge: RecordingPillEdge;
  meetingDetailSplitNotesTranscript: boolean;
  hideToTrayOnClose: boolean;
  dictationShortcut: DictationShortcut;
  /** Set once the ⌘ double-tap was handed from dictation to the voice agent. */
  dictationShortcutMigratedForAgent?: boolean;
  // Beta: built-in browser the chat agent can read and fill.
  browserAgentEnabled: boolean;
  /** Interface language. The renderer keeps a copy in localStorage for boot. */
  language: AppLanguage;
  /** When the voice agent speaks its replies. */
  voiceReplies: VoiceRepliesMode;
  /** The language the user speaks to Flow and dictates in. */
  voiceLanguage: VoiceLanguage;
}

// Folder/Collection Types
export interface FolderCounts {
  meetings: number;
  tasks: number;
  events: number;
}

export interface Folder {
  id: string;
  name: string;
  color: string;
  icon: string | null;
  sortOrder: number;
  /** Pinned folders sit above the rest. Older gateways leave it out. */
  pinned?: boolean;
  /** Guidance the chat agent follows for anything in this folder. */
  instructions?: string | null;
  counts: FolderCounts;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFolderRequest {
  name: string;
  color?: string;
  icon?: string;
  instructions?: string;
}

export interface UpdateFolderRequest {
  name?: string;
  color?: string;
  icon?: string | null;
  sortOrder?: number;
  pinned?: boolean;
  instructions?: string | null;
}

export type FolderContextMenuAction =
  | "edit"
  | "pin"
  | "unpin"
  | "delete"
  | "none";

export type FolderItemType = "meeting" | "task" | "event";

export interface FolderItem {
  type: FolderItemType;
  id: string;
}

export interface AddItemsToFolderRequest {
  items: FolderItem[];
}

export interface FolderMeetingContent {
  type: "meeting";
  id: string;
  title: string | null;
  source: string;
  status: string;
  scheduledStart: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  createdAt: string;
  participantCount: number;
  taskCount: number;
  hasTranscription: boolean;
}

export interface FolderTaskContent {
  type: "task";
  id: string;
  title: string;
  status: string;
  priority: string;
  createdAt: string;
  meetingId: string | null;
}

export interface FolderEventContent {
  type: "event";
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  attendees: string[];
}

export type FolderContentItem =
  | FolderMeetingContent
  | FolderTaskContent
  | FolderEventContent;

export interface GetFolderItemsResponse {
  items: FolderContentItem[];
  total: number;
  folder: Folder;
}

// Google Calendar OAuth Types
export interface GoogleCalendarStatus {
  connected: boolean;
  email?: string;
  needsReauth?: boolean;
}

export interface GoogleCalendarConnectResult {
  success: boolean;
  email?: string;
  error?: string;
}

export interface GoogleCalendarCallbackResult {
  success: boolean;
  email?: string;
  error?: string;
}

export interface OutlookCalendarStatus {
  connected: boolean;
  email?: string;
  needsReauth?: boolean;
}

export interface OutlookCalendarConnectResult {
  success: boolean;
  pending?: boolean;
  email?: string;
  error?: string;
}

export interface OutlookCalendarCallbackResult {
  success: boolean;
  email?: string;
  error?: string;
}

// CalDAV calendar types (gateway /api/caldav)
export const CALDAV_PRESETS = [
  "icloud",
  "fastmail",
  "yahoo",
  "zoho",
  "nextcloud",
  "generic",
] as const;

export type CaldavPreset = (typeof CALDAV_PRESETS)[number];

export interface CaldavCalendar {
  id: string;
  url: string;
  displayName: string | null;
  color: string | null;
  readOnly: boolean;
  syncEnabled: boolean;
  isDefaultForWrites: boolean;
  lastSyncAt: string | null;
}

export interface CaldavAccount {
  id: string;
  preset: CaldavPreset;
  serverUrl: string;
  username: string;
  email: string | null;
  displayName: string | null;
  status: "active" | "needs_reauth" | "error";
  lastError: string | null;
  lastSyncAt: string | null;
  calendars: CaldavCalendar[];
}

/** Gateway codes, plus the desktop-only offline / auth / input failures. */
export type CaldavErrorCode =
  | "invalid_credentials"
  | "server_not_found"
  | "not_caldav"
  | "needs_server_url"
  | "rate_limited"
  | "unknown"
  | "offline"
  | "not_authenticated"
  | "invalid_input";

export interface CaldavError {
  code: CaldavErrorCode;
  message: string;
}

export interface CaldavConnectInput {
  preset: CaldavPreset;
  username: string;
  password: string;
  serverUrl?: string;
}

export interface CaldavCalendarChange {
  id: string;
  syncEnabled?: boolean;
  isDefaultForWrites?: boolean;
}

export type CaldavAccountResult =
  | { success: true; account: CaldavAccount }
  | { success: false; error: CaldavError };

export type CaldavAccountsResult =
  | { success: true; accounts: CaldavAccount[] }
  | { success: false; error: CaldavError };

export type CaldavDisconnectResult =
  | { success: true }
  | { success: false; error: CaldavError };

export interface CaldavStatus {
  connected: boolean;
  accountCount: number;
  needsReauth: boolean;
}

// Calendly / Cal.com booking sources
export type BookingProvider = "calendly" | "calcom";

export interface BookingProviderCapabilities {
  realtimeUpdates: boolean;
  scheduleMeetings: boolean;
  cancelMeetings: boolean;
  rescheduleMeetings: boolean;
  schedulingLinks: boolean;
}

export interface BookingProviderStatus {
  connected: boolean;
  /** False when the gateway has the provider switched off; hide it. */
  available?: boolean;
  email?: string;
  displayName?: string;
  needsReauth?: boolean;
  webhookStatus?: "active" | "unavailable_plan" | "error" | null;
  capabilities?: BookingProviderCapabilities;
}

export interface BookingProviderConnectResult {
  success: boolean;
  pending?: boolean;
  error?: string;
}

export interface BookingProviderCallbackResult {
  success: boolean;
  error?: string;
}

// Inbox Notification Types (AI-generated content from backend)
export type InboxNotificationType =
  | "SUGGESTION_CREATED"
  | "TASK_APPROVED"
  | "TASK_UPDATED"
  | "TASK_CREATED"
  | "MEETING_COMPLETED"
  | "TRANSCRIPT_READY"
  | "SYNC_COMPLETED"
  | "VERCEL_DEPLOY_FAILED"
  | "VERCEL_RUNTIME_ERROR_SPIKE";

export type NotificationSourceType =
  | "MEETING"
  | "SUGGESTION"
  | "EXTERNAL_TASK"
  | "SYSTEM";

export interface InboxNotification {
  id: string;
  title: string; // AI-generated
  description: string | null; // AI-generated
  type: InboxNotificationType;
  category?: NotificationCategory | null;
  sourceType: NotificationSourceType | null;
  sourceId: string | null;
  actionUrl: string | null;
  read: boolean;
  createdAt: string;
  metadata: Record<string, unknown> | null;
}

export interface InboxListResponse {
  notifications: InboxNotification[];
}

export interface InboxUnreadCountResponse {
  count: number;
}

// Task Suggestion Types
export type SuggestionType =
  | "CREATE_TASK"
  | "UPDATE_TASK"
  | "CHANGE_STATUS"
  | "CHANGE_PRIORITY"
  | "UPDATE_DUE_DATE"
  | "ASSIGN_TASK"
  | "ADD_COMMENT"
  | "LINK_TASKS";

export type SuggestionStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "EXPIRED"
  | "EXECUTED"
  | "FAILED";

export type NormalizedTaskPriority =
  | "NONE"
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "URGENT";

export type TaskProviderType =
  | "LINEAR"
  | "JIRA"
  | "ASANA"
  | "MONDAY"
  | "COLLABUTE";

export interface TaskSuggestion {
  id: string;
  type: SuggestionType;
  status: SuggestionStatus;
  title: string;
  description: string | null;
  sourceType: string;
  sourceMeetingId: string | null;
  sourceContext: string | null;
  sourceSegmentId?: string | null;
  sourceStartTime?: number | null;
  sourceEndTime?: number | null;
  suggestedTitle: string | null;
  suggestedDescription: string | null;
  suggestedPriority: NormalizedTaskPriority | null;
  suggestedDueDate: string | null;
  targetExternalTaskId: string | null;
  proposedChanges: Array<{
    field: string;
    oldValue: unknown;
    newValue: unknown;
  }> | null;
  providerType: TaskProviderType | null;
  connectionId: string | null;
  targetProjectId: string | null;
  expiresAt: string | null;
  createdAt: string;

  // Intelligent suggestion fields
  suggestedAssigneeName?: string;
  suggestedAssigneeLinearId?: string;
  rawDueDateExpression?: string;
  duplicateIndicator?: DuplicateIndicator;
  relatedExternalTaskKeys?: string[];
  inferredLabels?: InferredLabel[];

  // Triage metadata
  triageTier?: TriageTier;
  triageReason?: string;
  triageScore?: number;
  triagedAt?: string;
  lastModifiedAt?: string | null;
  lastModificationPrompt?: string | null;
  revisionCount?: number;
}

export type TriageTier = "critical" | "should-do" | "nice-to-have";

export interface DuplicateIndicator {
  likelyDuplicate: boolean;
  matchingIssueKey?: string;
  matchingIssueTitle?: string;
  similarityScore: number;
  recommendation: "update_existing" | "create_new" | "skip";
}

export interface InferredLabel {
  type: "task_type" | "component" | "area";
  value: string;
}

// ─── Smart Action Layer ──────────────────────────────────────────────
// Generalizes TaskSuggestion from "task-only" to any action a meeting
// moment implies. Produced by a single post-meeting Haiku pass (and a
// rolling live pass), stored as a per-meeting "action map". One artifact
// powers both the interactive overview and the inline transcript markers.

/** What kind of moment the detector recognized. */
export type DetectedActionIntent =
  | "COMMITMENT" // action item / promise -> task
  | "DECISION" // a firm call -> log decision
  | "OPEN_QUESTION" // unresolved / blocker -> ask AI or flag
  | "FOLLOW_UP" // loop someone in -> message
  | "REFERENCE" // fact worth keeping -> note
  | "SCHEDULE"; // timed calendar or recurring automation

/**
 * DIRECT  = high-confidence common intent, dispatched straight to an
 *           existing pipeline (one click, no chat round-trip).
 * CHAT    = fuzzy/ambiguous moment (and the on-demand fallback) — opens
 *           AI chat pre-seeded with the span so tool-calling finishes.
 */
export type DetectedActionRouting = "DIRECT" | "CHAT";

/** The concrete action proposed for the moment. */
export type DetectedActionKind =
  | "CREATE_TASK"
  | "LOG_DECISION"
  | "SAVE_NOTE"
  | "SEND_MESSAGE"
  | "ASK_AI"
  | "CREATE_CALENDAR_EVENT"
  | "CREATE_SCHEDULE";

export type DetectedActionStatus =
  | "PENDING"
  | "APPROVED"
  | "DISMISSED"
  /** Claimed by a dispatch that is running now. */
  | "DISPATCHING"
  | "EXECUTED";

/** Anchors the action to a place in the transcript. */
export interface DetectedActionSpan {
  segmentId: string | null;
  startTime: number | null;
  endTime: number | null;
  quote: string;
}

export interface DetectedActionProposal {
  kind: DetectedActionKind;
  title: string;
  body?: string | null;
  /** Destination integration when relevant (linear, slack, ...). */
  destination?: IntegrationMentionProvider | null;
  // Task prefill (reused by the TaskSuggestion approve pipeline)
  providerType?: TaskProviderType | null;
  assigneeName?: string | null;
  assigneeExternalId?: string | null;
  dueDate?: string | null;
  // Message prefill (Slack/Teams)
  channel?: string | null;
  recipientName?: string | null;
  // Schedule / calendar prefill
  runAt?: string | null;
  endTime?: string | null;
  rrule?: string | null;
  scheduleKind?: "ONE_SHOT" | "RECURRING" | null;
  attendees?: string[] | null;
}

export interface DetectedAction {
  id: string;
  meetingId: string;
  intent: DetectedActionIntent;
  /** 0..1 — drives proactive (high) vs quiet/on-demand (low) display. */
  confidence: number;
  routing: DetectedActionRouting;
  status: DetectedActionStatus;
  span: DetectedActionSpan;
  /** Which overview line/topic this backs, for the brief's intent chips. */
  overviewRef?: string | null;
  proposal: DetectedActionProposal;
  /** Set once a CREATE_TASK is handed to the TaskSuggestion pipeline. */
  suggestionId?: string | null;
  /** "true" when produced by the rolling live pass (vs final post pass). */
  fromLivePass?: boolean;
  createdAt: string;
}

export interface MeetingActionsResponse {
  meetingId: string;
  actions: DetectedAction[];
  /** Null until the post-meeting detection pass has run. */
  detectedAt: string | null;
  /** Model that produced the map, e.g. "claude-haiku-4-5". */
  model: string | null;
}

export interface DetectActionSelectionInput {
  text: string;
  segmentId?: string | null;
  startTime?: number | null;
}

export type LiveCueKind = "capture" | "health" | "coach" | "late_join";

export type LiveHealthCode =
  | "mic_only"
  | "system_only"
  | "meeting_room"
  | "calendar_ending";

export interface LiveCue {
  id: string;
  kind: LiveCueKind;
  title: string;
  quote?: string | null;
  footnote?: string | null;
  lines?: string[];
  verb?: string | null;
  healthCode?: LiveHealthCode;
  action?: DetectedAction | null;
  holdsUntilAction: boolean;
}

export interface LiveCueViewState {
  cue: LiveCue | null;
  canRequestCatchUp: boolean;
  feedback: { tone: "success" | "error"; message: string } | null;
  edge: RecordingPillEdge;
}

export interface RecordingPillBounds {
  width: number;
  height: number;
}

// ============================================
// Meeting trail: what happened because of a meeting.
// Mirrors collabute-gateway src/product/meeting-trail/meeting-trail.types.ts.
// ============================================

export type MeetingTrailOriginKind = "decision" | "follow_up" | "action";

export interface MeetingTrailOrigin {
  kind: MeetingTrailOriginKind;
  /** Decision, follow-up or detected action id. */
  sourceId: string;
  title: string;
  quote: string | null;
  speaker: string | null;
  segmentId: string | null;
  /** Seconds from the start of the meeting. */
  startTime: number | null;
}

export type MeetingTrailTicketProvider =
  | "LINEAR"
  | "JIRA"
  | "ASANA"
  | "MONDAY"
  | "COLLABUTE";

export interface MeetingTrailTicketStep {
  type: "ticket";
  at: string;
  /** external_tasks.id; opens task detail. */
  taskId: string;
  provider: MeetingTrailTicketProvider;
  key: string;
  title: string;
  url: string | null;
  status: string;
  assignee: string | null;
}

export type MeetingTrailMessageChannel = "slack" | "teams" | "email" | "link";

export interface MeetingTrailMessageStep {
  type: "message";
  at: string;
  channel: MeetingTrailMessageChannel;
  /** "#launch", "Sara Chen", "dana@acme.com", "Private link". */
  target: string;
  url: string | null;
}

export interface MeetingTrailScheduleStep {
  type: "schedule";
  at: string;
  scheduleId: string;
  name: string;
}

export interface MeetingTrailAgentRunStep {
  type: "agent_run";
  at: string;
  runId: string;
  taskId: string;
  provider: string;
  /** queued, running, in_review, delivered, failed… */
  status: string;
  branch: string | null;
  agentUrl: string | null;
  repoFullName: string;
}

export interface MeetingTrailPullRequestStep {
  type: "pull_request";
  at: string;
  runId: string;
  number: number | null;
  url: string;
  state: "open" | "closed" | "merged";
  mergedAt: string | null;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
}

export type MeetingTrailStep =
  | MeetingTrailTicketStep
  | MeetingTrailMessageStep
  | MeetingTrailScheduleStep
  | MeetingTrailAgentRunStep
  | MeetingTrailPullRequestStep;

export interface MeetingTrailThread {
  id: string;
  origin: MeetingTrailOrigin;
  /** Ticket, messages, run, PR, in the order things happened downstream. */
  steps: MeetingTrailStep[];
}

export interface MeetingTrailResponse {
  meetingId: string;
  /** Furthest along first. */
  threads: MeetingTrailThread[];
  /** Sent about the meeting as a whole, oldest first. */
  meetingSteps: Array<MeetingTrailMessageStep | MeetingTrailScheduleStep>;
  /** False when the memory graph was unreachable; decisions may be missing. */
  decisionsAvailable: boolean;
  generatedAt: string;
}

/** Result of dispatching an approved action to its destination pipeline. */
export interface DetectedActionDispatchResponse {
  success: boolean;
  status: DetectedActionStatus;
  /** Set when a task was created (CREATE_TASK). */
  externalTaskId?: string;
  externalTaskKey?: string;
  externalTaskUrl?: string;
  /** Set when a Slack/Teams message was sent (SEND_MESSAGE). */
  messageUrl?: string;
  /** Where the message went: "#launch", "Maya Ross". */
  messageTarget?: string;
  /** Set when a note/decision was saved (SAVE_NOTE / LOG_DECISION). */
  noteId?: string;
  /** For CHAT-routed actions: a pre-seeded chat prompt the UI should open. */
  chatPrompt?: string;
  /** Set when a schedule was created (CREATE_SCHEDULE). */
  scheduleId?: string;
  /** Set when a calendar event was created (CREATE_CALENDAR_EVENT). */
  calendarEventId?: string;
  error?: string;
}

export interface SuggestionsListResponse {
  suggestions: TaskSuggestion[];
}

export interface SuggestionsPendingCountResponse {
  count: number;
}

export type PendingSuggestionCountsByMeeting = Record<string, number>;

export interface SuggestionApproveResponse {
  result: {
    success: boolean;
    externalTaskId?: string;
    externalTaskKey?: string;
    externalTaskUrl?: string;
    error?: string;
  };
}

export interface SuggestionModifyRequest {
  prompt: string;
}

export interface AssigneeNotInLinearClarification {
  type: "assignee_not_in_linear";
  requestedName: string;
  message: string;
}

export interface SuggestionModifyResponse {
  success: boolean;
  suggestion?: TaskSuggestion | null;
  clarification?: AssigneeNotInLinearClarification;
  error?: string;
}

export interface SuggestionModifications {
  title?: string;
  description?: string;
  priority?: NormalizedTaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
}

/** Options for approving a suggestion, beyond field modifications */
export interface SuggestionApproveOptions {
  modifications?: SuggestionModifications;
  /** Override the provider type when the suggestion's stored providerType
   *  doesn't match the user's active integration (e.g. Jira user with
   *  suggestions created as LINEAR). */
  providerType?: TaskProviderType;
}

export interface LinearTeamMember {
  id: string;
  name: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  active: boolean;
  /** Linear user ID for assigneeExternalId */
  externalId?: string;
}

// External Task Types (Linear, Jira, etc.)
export type NormalizedTaskStatus =
  | "BACKLOG"
  | "TODO"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "DONE"
  | "CANCELLED";

export interface ExternalTask {
  id: string;
  providerType: TaskProviderType;
  externalId: string;
  externalKey: string; // "ENG-123"
  externalUrl: string;
  title: string;
  description: string | null;
  status: NormalizedTaskStatus;
  priority: NormalizedTaskPriority;
  assigneeUserId: string | null;
  assigneeExternalId: string | null;
  assigneeName: string | null;
  assigneeAvatarUrl: string | null;
  dueDate: string | null;
  projectId: string | null;
  projectName: string | null;
  lastSyncedAt: string;
  createdAt: string;
}

export interface ExternalTasksListResponse {
  tasks: ExternalTask[];
  total: number;
}

export interface ExternalTasksListOptions {
  status?: string;
  providerType?: TaskProviderType;
  excludeCompleted?: boolean;
  limit?: number;
  offset?: number;
}

export interface ExternalTaskSyncStatus {
  inProgress: boolean;
  syncStartedAt: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  syncEnabled: boolean;
  providerType: TaskProviderType;
}

export interface ExternalTasksSyncOptions {
  providerType?: TaskProviderType;
  fullSync?: boolean;
}

export type ExternalTasksErrorCode =
  | "LINEAR_RECONNECT_REQUIRED"
  | "JIRA_RECONNECT_REQUIRED";

export interface ExternalTasksApiError {
  code?: ExternalTasksErrorCode;
  message?: string;
}

export interface AssigneeSuggestion {
  memberExternalId: string;
  memberName: string;
  memberAvatarUrl: string | null;
  memberEmail: string;
  reason: string;
  signals: string[];
}

// Linear Integration Status
export interface LinearIntegrationStatus {
  connected: boolean;
  teamId: string | null;
  teamName: string | null;
  lastSyncedAt: string | null;
}

export interface LinearTeam {
  /** Gateway's internal linear_teams row id — NOT accepted by the API. */
  id: string;
  /** Linear team UUID — the value POST /api/linear/teams/default expects. */
  teamId?: string;
  name: string;
  key: string;
}

// Jira Integration Status
export interface JiraIntegrationStatus {
  connected: boolean;
  cloudId: string | null;
  siteUrl: string | null;
  siteName: string | null;
  projectId: string | null;
  projectName: string | null;
  lastSyncedAt: string | null;
}

export interface JiraProject {
  id: string;
  name: string;
  key: string;
}

export interface JiraTeamMember {
  accountId: string;
  displayName: string;
  emailAddress?: string;
  avatarUrls?: Record<string, string>;
  active: boolean;
}

// Slack Integration Status
export interface SlackIntegrationStatus {
  connected: boolean;
  workspaceName: string | null;
  workspaceId: string | null;
  installedAt: string | null;
}

export interface VercelIntegrationStatus {
  connected: boolean;
  accountName: string | null;
  accountEmail: string | null;
  scope: string[] | null;
  capabilities: {
    billingRead: boolean;
    runtimeLogsRead: boolean;
    deploymentsRead: boolean;
  } | null;
  expiresAt: string | null;
  installedAt: string | null;
}

export interface McpProviderIntegrationStatus {
  connected: boolean;
  provider: "github" | "posthog";
  displayName: string | null;
  host: string | null;
  organizationId: string | null;
  projectId: string | null;
  scopes: string[];
  status: "active" | "error" | "disconnected";
  lastValidatedAt: string | null;
  lastValidationError: string | null;
  connectedBy: string | null;
  expiresAt: string | null;
  allowedResources: {
    repositories?: string[];
    owners?: string[];
    projects?: string[];
  };
}

export interface McpProviderConnectInput {
  accessToken?: string;
  host?: string;
  projectId?: string;
  organizationId?: string;
  displayName?: string;
  allowedRepositories?: string[];
  allowedOwners?: string[];
  allowedProjects?: string[];
}

/** Cloud coding agents, in the order the UI lists them. */
export const CODING_AGENT_PROVIDERS = ["cursor", "tembo", "devin"] as const;

export type CodingAgentProvider = (typeof CODING_AGENT_PROVIDERS)[number];

export interface CodingAgentConnectionStatus {
  connected: boolean;
  provider: CodingAgentProvider;
  displayName: string | null;
  validatedAt: string | null;
  lastError: string | null;
  isDefault: boolean;
}

export interface CodingAgentConnectInput {
  apiKey: string;
  displayName?: string;
  isDefault?: boolean;
}

// Granola → company brain import (mirrors gateway /api/granola)
export type GranolaImportSource = "api" | "csv";

export type GranolaImportJobStatus =
  | "draft"
  | "queued"
  | "running"
  | "completed"
  | "failed";

export interface GranolaImportFailure {
  externalId: string;
  title: string;
  error: string;
}

export interface GranolaImportJob {
  id: string;
  source: GranolaImportSource;
  status: GranolaImportJobStatus;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  failures: GranolaImportFailure[];
}

export interface GranolaConnectionStatus {
  connected: boolean;
  keyLastFour: string | null;
  validatedAt: string | null;
  lastError: string | null;
  latestJob: GranolaImportJob | null;
}

export interface GranolaImportPreview {
  jobId: string;
  source: GranolaImportSource;
  noteCount: number;
  /** True when the API list had more notes than the preview sampled. */
  noteCountIsPartial: boolean;
  earliestNoteAt: string | null;
  latestNoteAt: string | null;
  folders: string[];
}

export interface GithubRepoSummary {
  id: string;
  name: string;
  fullName: string;
  private: boolean;
  htmlUrl: string;
  defaultBranch: string | null;
  updatedAt: string | null;
}

export interface GithubBranchSummary {
  name: string;
  protected: boolean;
}

export const IMPLEMENTATION_RUN_STATUSES = [
  "queued",
  "running",
  "awaiting_pr",
  "pr_ready",
  "in_review",
  "changes_requested",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type ImplementationRunStatus =
  (typeof IMPLEMENTATION_RUN_STATUSES)[number];

export const IMPLEMENTATION_REVIEW_ACTIONS = [
  "accept",
  "request_changes",
] as const;

export type ImplementationReviewAction =
  (typeof IMPLEMENTATION_REVIEW_ACTIONS)[number];

export interface ImplementationReviewInput {
  action: ImplementationReviewAction;
  note?: string;
}

export interface ImplementationReviewCi {
  name: string;
  conclusion: string | null;
}

export interface ImplementationReview {
  runId: string;
  status: ImplementationRunStatus;
  prUrl: string | null;
  agentUrl: string | null;
  repoFullName: string | null;
  branch: string | null;
  available: boolean;
  unavailableReason: string | null;
  title: string | null;
  summary: string | null;
  filesChanged: number | null;
  additions: number | null;
  deletions: number | null;
  ci: ImplementationReviewCi[];
}

export interface ImplementationRun {
  id: string;
  taskId: string;
  proposalId: string;
  provider: CodingAgentProvider;
  status: ImplementationRunStatus;
  repoFullName: string;
  branch: string | null;
  prUrl: string | null;
  agentUrl: string | null;
  externalRunId: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImplementationProposal {
  proposalId: string;
  status: string;
  autoApproved: boolean;
  actionType: "launch_implementation";
  provider: CodingAgentProvider;
  repoFullName: string;
  branch: string;
  taskId: string;
  /** Set when the gateway says so; older gateways leave it out. */
  followUp?: boolean;
  /** The reviewer's change request, when the proposal carries it. */
  note?: string;
}

export interface ImplementationReviewResult {
  run: ImplementationRun;
  proposal: ImplementationProposal | null;
}

export interface ImplementationListResult {
  items: ImplementationRun[];
  pendingProposal: ImplementationProposal | null;
}

export interface CreateImplementationInput {
  taskId: string;
  provider?: CodingAgentProvider;
  repo?: string;
  branch?: string;
  followUp?: boolean;
  runId?: string;
  /** Follow-up instructions; the gateway appends them as "What to change". */
  prompt?: string;
}

export interface RepoBinding {
  id: string;
  organizationId?: string;
  repoFullName: string;
  baseBranch: string;
  preferredProvider: CodingAgentProvider | null;
  linearTeamId: string | null;
  jiraProjectId: string | null;
  folderId: string | null;
}

export interface UpsertRepoBindingInput {
  repoFullName: string;
  baseBranch: string;
  preferredProvider: CodingAgentProvider | null;
  linearTeamId: string | null;
  jiraProjectId: string | null;
  folderId: string | null;
}

export interface ImplementationSuggestResult {
  repoFullName: string | null;
  baseBranch: string | null;
  preferredProvider: CodingAgentProvider | null;
}

export interface ImplementationPreflightInput {
  provider?: CodingAgentProvider;
  repo: string;
  branch: string;
}

export interface ImplementationPreflightResult {
  ok: boolean;
  provider: CodingAgentProvider | null;
  repoFullName: string | null;
  branch: string | null;
  errors: string[];
}

export interface PosthogProjectOption {
  id: string;
  name: string;
  organizationId: string | null;
  organizationName: string | null;
}

export interface PosthogMcpStatus {
  connected: boolean;
  status: "disconnected" | "connected" | "error";
  connectedUser: string | null;
  organizationId: string | null;
  organizationName: string | null;
  projectId: string | null;
  projectName: string | null;
  lastValidationError: string | null;
  availableProjects: PosthogProjectOption[];
}

export const IMESSAGE_AGENT_TONES = ["funny", "balanced", "concise"] as const;

export type ImessageAgentTone = (typeof IMESSAGE_AGENT_TONES)[number];

export interface ImessageAgentSettings {
  meetingPrepEnabled: boolean;
  followUpsEnabled: boolean;
  afterMeetingAnnouncementsEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string | null;
  tone: ImessageAgentTone;
}

export type UpdateImessageAgentSettingsInput = Partial<ImessageAgentSettings>;

/** Live (unexpired) setup code, when the backend exposes it on the status payload. */
export interface PendingImessageSetup {
  code: string;
  setupPhoneNumber: string | null;
  setupUrl: string | null;
  expiresAt: string | null;
}

export interface ImessageAgentStatus {
  connected: boolean;
  enabled: boolean;
  status: "disabled" | "pending_setup" | "active" | "error";
  phoneNumber: string | null;
  appleIdEmail: string | null;
  deviceName: string | null;
  lastSeenAt: string | null;
  verifiedAt: string | null;
  settings: ImessageAgentSettings;
  pendingSetup?: PendingImessageSetup | null;
  error: string | null;
}

export interface ImessageAgentSetupResult {
  success: boolean;
  code?: string;
  expiresAt?: string | null;
  expiresInSeconds?: number | null;
  instructions?: string | null;
  setupPhoneNumber?: string | null;
  setupUrl?: string | null;
  verificationId?: string | null;
  error?: string;
}

// Microsoft Teams Integration Status
export interface TeamsIntegrationStatus {
  connected: boolean;
  tenantName: string | null;
  tenantId: string | null;
  installedAt: string | null;
  botInstalled?: boolean;
  warnings?: string[];
}

export interface IntegrationsStatusSnapshot {
  google: GoogleCalendarStatus;
  outlook: OutlookCalendarStatus;
  caldav: CaldavStatus;
  calendly: BookingProviderStatus;
  calcom: BookingProviderStatus;
  linear: LinearIntegrationStatus;
  jira: JiraIntegrationStatus;
  slack: SlackIntegrationStatus;
  teams: TeamsIntegrationStatus;
  imessage: ImessageAgentStatus;
  vercel: VercelIntegrationStatus;
  github: McpProviderIntegrationStatus;
  posthog: PosthogMcpStatus;
  notion: NotionIntegrationStatus;
}

export interface NotionIntegrationStatus {
  connected: boolean;
  workspaceName: string | null;
  workspaceIcon: string | null;
}

export interface NotionConnectResult {
  success: boolean;
  workspaceName?: string;
  error?: string;
}

export interface BillingStatus {
  subscribed: boolean;
  status?: string;
  currentTier: BillingTier;
  billingInterval?: BillingInterval;
  currentPeriodEnd?: string;
  /** Seats billed on the subscription (paid tiers only). */
  seatQuantity?: number;
  /** Subscription is still on a pre-per-seat flat price. */
  legacyPricing?: boolean;
  pendingTierChange?: BillingTierChange | null;
}

export interface BillingSeats {
  purchased: number;
  reserved: number;
  minimum: number;
}

export interface BillingEntitlement {
  subscribed: boolean;
  currentTier: BillingTier;
  requiredTier: BillingTier;
  memberCount: number;
  billingTeamSize: number;
  acceptedMemberCount: number;
  pendingInviteCount: number;
  usagePeriod: {
    periodStart: string;
    periodEnd: string;
  };
  freeQuota: {
    meetingsLimit: number;
    aiActionsLimit: number;
  };
  usage: {
    meetingsUsed: number;
    aiActionsUsed: number;
  };
  seats?: BillingSeats;
  gates: {
    canRecord: boolean;
    canUseAI: boolean;
    canUsePremiumIntegrations: boolean;
    reason?: string;
  };
  requiresPlanUpgrade: boolean;
  requiresSubscription?: boolean;
}

export interface UpgradeRequestResult {
  requested: boolean;
  alreadyRequested: boolean;
  notifiedAdmins: number;
}

export interface SlackWorkspaceInfo {
  id: string;
  name: string;
  domain: string;
}

export interface SlackChannel {
  id: string;
  name: string;
  isPrivate: boolean;
  isMember: boolean;
}

export interface SlackConnectResult {
  success: boolean;
  workspaceName?: string;
  error?: string;
}

export interface ChannelMonitor {
  id: string;
  organizationId: string;
  channelId: string;
  channelName: string | null;
  isActive: boolean;
  filterKeywords: string[] | null;
  monitorThreads: boolean;
  createdAt: string;
  updatedAt: string;
}

// Slack Suggestion types (from communication-service)
export interface SlackSuggestion {
  id: string;
  organizationId: string;
  userId: string;
  trigger: string;
  contextType: "meeting" | "task" | "action_item" | "chat" | "blocker";
  contextId: string;
  suggestionType: "dm" | "channel";
  recipientId: string;
  recipientName: string;
  recipientType: "user" | "channel";
  message: string;
  messageBlocks: Record<string, unknown>[] | null;
  status: "pending" | "sent" | "skipped" | "edited" | "expired" | "snoozed";
  relevanceScore: number;
  aiReasoning?: string;
  metadata: Record<string, unknown>;
  proactiveType?: SlackProactiveType;
  priority?: "low" | "medium" | "high";
  dedupeKey?: string;
  scheduledFor?: string | null;
  originMessageId?: string | null;
  originChannelId?: string | null;
  originMessageTs?: string | null;
  hasReply?: boolean;
  lastCheckedAt?: string | null;
  followUpSentAt?: string | null;
  createdAt: string;
  actedAt: string | null;
  expiresAt: string;
}

export interface SlackSuggestionsListResponse {
  suggestions: SlackSuggestion[];
  total: number;
  limit: number;
  offset: number;
}

export type SlackProactiveType =
  | "post_meeting_auto_draft"
  | "owner_nudge_reminder"
  | "blocker_escalation_alert"
  | "decision_broadcast_suggestion"
  | "no_response_follow_up";

export interface SlackProactiveFeatureToggles {
  postMeetingAutoDraft: boolean;
  ownerNudgeReminders: boolean;
  blockerEscalationAlerts: boolean;
  decisionBroadcastSuggestions: boolean;
  noResponseFollowUp: boolean;
}

export interface SlackProactiveConfig {
  enabled: boolean;
  approvalRequired: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string;
  confidenceThreshold: number;
  features: SlackProactiveFeatureToggles;
}

export interface SlackProactiveRunInput {
  proactiveType: SlackProactiveType;
  meetingId?: string;
  taskId?: string;
  contextId?: string;
  recipientId?: string;
  recipientType?: "user" | "channel";
  dryRun?: boolean;
}

export interface SlackShareToRecipientInput {
  meetingId: string;
  recipientType: "user" | "channel";
  recipientId: string;
  messageOverride?: string;
  source?: "manual" | "proactive";
}

export interface SlackShareToRecipientResult {
  success: boolean;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

// Post-meeting share payload (from meeting-service WebSocket)
export interface MeetingShareReadyPayload {
  meetingId: string;
  title: string;
  formattedMessage: string;
  decisions: string[];
  actionItems: string[];
  qualityScore: "productive" | "moderate" | "needs-attention" | null;
  qualitySignals: QualitySignal[];
}

// Slack recipient match (from participant matching)
export interface SlackRecipientMatch {
  participantEmail: string;
  participantName: string;
  slackUserId: string | null;
  slackUserName: string | null;
  slackAvatarUrl: string | null;
  matchConfidence: "high" | "medium" | "low" | "none";
}

// Share link (copyable URL)
export interface ShareLinkInfo {
  token: string;
  shareUrl: string;
  accessMode: "public" | "private";
  expiresAt: string;
}

// WebSocket notification payload (from meeting-service)
export interface SlackSuggestionReadyPayload {
  id: string;
  contextType: string;
  contextId: string;
  preview: string;
}

// ─── Microsoft Teams Integration ────────────────────────────

export interface TeamsTeamInfo {
  id: string;
  name: string;
  description?: string;
}

export interface TeamsChannelInfo {
  id: string;
  teamId: string;
  teamName?: string;
  name: string;
  channelType: "standard" | "private" | "shared";
  appInstalled: boolean;
}

export interface TeamsConnectResult {
  success: boolean;
  tenantName?: string;
  error?: string;
}

export interface TeamsChannelMonitor {
  id: string;
  organizationId: string;
  teamId: string;
  teamName: string | null;
  channelId: string;
  channelName: string | null;
  isActive: boolean;
  filterKeywords: string[] | null;
  monitorThreads: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TeamsSuggestion {
  id: string;
  trigger: string;
  contextType: string;
  contextId: string;
  suggestionType: string;
  recipientId: string;
  recipientName: string;
  recipientType: string;
  message: string;
  status: string;
  relevanceScore: number;
  aiReasoning: string | null;
  createdAt: string;
  expiresAt: string;
}

export type TeamsProactiveType =
  | "post_meeting_auto_draft"
  | "owner_nudge_reminder"
  | "blocker_escalation_alert"
  | "decision_broadcast_suggestion"
  | "no_response_follow_up";

export interface TeamsProactiveFeatureToggles {
  postMeetingAutoDraft: boolean;
  ownerNudgeReminders: boolean;
  blockerEscalationAlerts: boolean;
  decisionBroadcastSuggestions: boolean;
  noResponseFollowUp: boolean;
}

export interface TeamsProactiveConfig {
  enabled: boolean;
  approvalRequired: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string;
  confidenceThreshold: number;
  features: TeamsProactiveFeatureToggles;
}

export interface TeamsProactiveRunInput {
  proactiveType: TeamsProactiveType;
  meetingId?: string;
  taskId?: string;
  contextId?: string;
  recipientId?: string;
  recipientType?: "user" | "channel";
  dryRun?: boolean;
}

export interface TeamsShareToRecipientInput {
  meetingId: string;
  recipientType: "user" | "channel";
  recipientId: string;
  teamId?: string;
  messageOverride?: string;
  source?: "manual" | "proactive";
}

export interface TeamsShareToRecipientResult {
  success: boolean;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

// Teams recipient match (from participant matching)
export interface TeamsRecipientMatch {
  participantEmail: string;
  participantName: string;
  aadUserId: string | null;
  teamsUserName: string | null;
  teamsAvatarUrl: string | null;
  matchConfidence: "high" | "medium" | "low" | "none";
}

// WebSocket notification payload (from meeting-service)
export interface TeamsSuggestionReadyPayload {
  id: string;
  contextType: string;
  contextId: string;
  preview: string;
}

// ─── Memory Traces ──────────────────────────────────────────

export interface MemoryTrace {
  id: string;
  type: "meeting" | "decision" | "topic" | "task" | "outcome";
  title: string;
  date: string;
  phrase?: string;
}

export interface OrgMemorySummary {
  terminology: string[];
  commonTopics: string[];
  priorityBias: string;
  lastUpdated: string;
  health: {
    totalNodes: number;
    longTerm: number;
    shortTerm: number;
  };
  activeTopics: {
    name: string;
    mentions: number;
    trend: "up" | "down" | "stable";
  }[];
}

export interface MeetingConnection {
  id: string;
  type: "meeting" | "decision";
  title: string;
  date: string;
}

export interface MemorySearchFilters {
  types?: RetrievalItemType[];
  since?: string;
  until?: string;
}

export interface MemorySearchRequest {
  query: string;
  contextScope: RetrievalContextScope;
  meetingId?: string;
  topK?: number;
  includeGraph?: boolean;
  filters?: MemorySearchFilters;
}

export interface MemorySearchDiagnostics {
  expansionTerms: string[];
  latencyMs: number;
  stages: Record<string, number>;
}

export interface MemorySearchResponse {
  mode: RetrievalMode;
  contextScope: RetrievalContextScope;
  query: string;
  memory: {
    items: RetrievalItem[];
    traces: RetrievalTrace[];
    maxScore: number;
  };
  fallback: {
    used: boolean;
    reason?: RetrievalFallbackReason;
    items: RetrievalItem[];
  };
  diagnostics: MemorySearchDiagnostics;
}

export interface MeetingConnectionsNode {
  id: string;
  type: RetrievalItemType | "meeting";
  title: string;
  textSnippet?: string;
  score: number;
  source: RetrievalItemSource;
  date?: string;
  metadata?: Record<string, unknown>;
}

export interface MeetingConnectionsEdge {
  from: string;
  to: string;
  type: string;
  weight?: number;
  pathIndex?: number;
}

export interface MeetingConnectionsPath {
  nodeIds: string[];
  relationPath: string[];
  score: number;
  whySelected: string;
}

export interface MeetingConnectionsSummary {
  totalNodes: number;
  totalEdges: number;
  maxScore: number;
  generatedAt: string;
}

export interface MeetingConnectionsResponse {
  meeting: {
    id: string;
    title: string;
    date?: string;
  };
  nodes: MeetingConnectionsNode[];
  edges: MeetingConnectionsEdge[];
  paths: MeetingConnectionsPath[];
  summary: MeetingConnectionsSummary;
}

export type MorningBriefingFreshness = "cached" | "generated" | "stale";
export type BriefingProfile = "pm" | "cto" | "ceo" | "founder";

export interface MorningBriefingSource {
  type: "task" | "meeting" | "decision" | "blocker" | "topic";
  id: string;
  title: string;
  url?: string;
}

export interface MorningBriefingAction {
  id: string;
  title: string;
  reason: string;
  priority: "urgent" | "high" | "medium";
  actionType:
    | "review_blocker"
    | "respond_decision"
    | "prioritize_task"
    | "triage_backlog"
    | "follow_up"
    | "schedule_discussion";
  cta: {
    label: string;
    targetType: "task" | "meeting" | "decision" | "chat";
    targetId?: string;
    prompt?: string;
  };
  sources: MorningBriefingSource[];
  confidence: number;
}

export interface MorningBriefingPendingDecision {
  id: string;
  title: string;
  question: string;
  requestedByName: string | null;
  sourceMeetingId: string | null;
  sources: Array<{ type: "meeting" | "decision"; id: string; title: string }>;
}

export interface MorningBriefingResponse {
  id: string;
  localDate: string;
  timezone: string;
  generatedAt: string;
  freshness: MorningBriefingFreshness;
  actions: MorningBriefingAction[];
  activeBlockerCount: number;
  pendingDecision: MorningBriefingPendingDecision | null;
}

export interface DailyBriefingResponse extends MorningBriefingResponse {
  profile: BriefingProfile;
  profileLabel: "Product Manager" | "CTO" | "CEO" | "Founder";
  title: string;
}

export type ProactiveDeckSlot = "morning" | "afternoon" | "night";

export type ProactiveCardKind =
  | "info"
  | "action"
  | "decision"
  | "command"
  | "meeting_prep"
  | "continuation"
  | "project_task";

export type ProjectHealthSignal = "on_track" | "at_risk" | "blocked";

export interface ProactiveBlockerSourceMeeting {
  id: string;
  title: string;
  dateLabel?: string;
}

export interface ProactiveProjectTaskContent {
  projectId: string;
  projectName: string;
  provider: "linear" | "jira";
  health: ProjectHealthSignal;
  sprintStatus: string;
  sprintDetail?: string;
  topBlocker?: {
    id: string;
    title: string;
    description?: string;
    sourceMeeting?: ProactiveBlockerSourceMeeting;
  };
  overdueCount: number;
  openTaskCount: number;
  noDueCount: number;
  unassignedCount: number;
  unattendedCount: number;
  staleUnattendedCount: number;
}

export type BlockerEscalationIntegrationStatus = "connected" | "missing";

export interface BlockerEscalationPrepareRequest {
  blockerId: string;
  projectId: string;
  provider: "linear" | "jira";
}

export interface BlockerEscalationMeetingContext {
  id: string;
  title: string;
  dateLabel?: string;
  snippets: string[];
}

export interface BlockerEscalationTaskPreview {
  type: "task_preview";
  action: "create";
  pendingId: string;
  task: {
    title: string;
    description?: string;
    priority?: string;
    assigneeEmail?: string;
    assigneeName?: string;
    dueDate?: string;
  };
  requiresConfirmation: boolean;
  error?: string;
}

export interface BlockerEscalationPrepareResponse {
  sessionId: string;
  integrations: {
    taskProvider: BlockerEscalationIntegrationStatus;
    slack: BlockerEscalationIntegrationStatus;
  };
  meetingContext?: BlockerEscalationMeetingContext;
  taskPreview: BlockerEscalationTaskPreview;
}

export interface BlockerEscalationSlackDraftRequest {
  ticketKey: string;
  ticketUrl: string;
  ticketTitle: string;
  blockerTitle: string;
  meetingTitle?: string;
}

export interface BlockerEscalationSlackDraftResponse {
  slackSuggestionId: string;
  recipientName: string;
  recipientType: "user" | "channel";
  message: string;
  whySuggested?: string;
}

export interface ProactiveCalendarAttendee {
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ProactiveCalendarEventContent {
  eventId: string;
  title: string;
  startTime: string;
  endTime: string;
  location?: string | null;
  meetingUrl?: string | null;
  attendees: ProactiveCalendarAttendee[];
  attendeeCount: number;
  timeLabel: string;
  dateLabel: string;
}

export interface ProactiveCardRichContent {
  projectTask?: ProactiveProjectTaskContent;
  calendar?: ProactiveCalendarEventContent;
}

export type ProactiveCardPriority = "critical" | "high" | "normal" | "low";

export type ProactiveCardSourceType =
  | "meeting"
  | "calendar"
  | "slack"
  | "linear"
  | "jira"
  | "integration"
  | "mcp"
  | "chat"
  | "memory";

export interface ProactiveCardSource {
  type: string;
  id: string;
  title: string;
  url?: string;
}

export interface ProactiveCardTarget {
  label?: string;
  targetType:
    | "task"
    | "meeting"
    | "calendar"
    | "integration_settings"
    | "chat"
    | "mcp_setup"
    | "url";
  targetId?: string;
  prompt?: string;
  url?: string;
}

export interface ProactiveCard {
  id: string;
  kind: ProactiveCardKind;
  title: string;
  body: string;
  priority: ProactiveCardPriority;
  confidence: number;
  sourceTypes: ProactiveCardSourceType[];
  sources: ProactiveCardSource[];
  cta?: ProactiveCardTarget;
  clickTarget: ProactiveCardTarget;
  richContent?: ProactiveCardRichContent;
}

export interface ProactiveDeckResponse {
  id: string;
  profile: BriefingProfile;
  profileLabel: "Product Manager" | "CTO" | "CEO" | "Founder";
  localDate: string;
  timezone: string;
  slot: ProactiveDeckSlot;
  generatedAt: string;
  freshness: MorningBriefingFreshness;
  featuredCard: ProactiveCard | null;
  cards: ProactiveCard[];
  projectTaskCards: ProactiveCard[];
}

// ─── Referral System ──────────────────────────────────────────

export interface ReferralInfo {
  referralCode: string;
  referralUrl: string;
  stats: {
    totalReferrals: number;
    pendingReferrals: number;
    completedOnboarding: number;
    convertedPaying: number;
    totalCreditsEarnedCents: number;
  };
}

export interface ReferralHistoryItem {
  id: string;
  referredUserName: string | null;
  referredUserEmail: string | null;
  referredOrganizationName: string | null;
  status: string;
  createdAt: string;
  onboardedAt: string | null;
  convertedAt: string | null;
}

/** An app connected to Collabute over MCP (an OAuth grant). */
export interface McpConnection {
  id: string;
  clientId: string;
  clientName: string | null;
  scopes: string[];
  grantedAt: string;
  lastUsedAt: string | null;
}

/** A personal access token. The secret itself is never returned. */
export interface ApiKey {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  expiresAt: string;
  createdAt: string;
  revokedAt: string | null;
  status: "active" | "expired" | "revoked";
}

export interface CreditBalance {
  balanceCents: number;
  lifetimeEarnedCents: number;
  balanceFormatted: string;
  lifetimeEarnedFormatted: string;
}

export interface CreditTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  createdAt: string;
}

export interface CreditTransactionsResponse {
  transactions: CreditTransaction[];
  total: number;
}

// ─── Schedules / Routines ────────────────────────────────────────────

export type ScheduleKind = "ONE_SHOT" | "RECURRING";
export type ScheduleStatus = "active" | "paused" | "completed" | "failed";
export type ScheduleSource = "chat" | "meeting" | "manual";
export type ScheduleTrustMode =
  | "ask_first"
  | "confirm_preview"
  | "auto_execute";

export type ScheduleSpec =
  | { type: "once"; runAt: string }
  | { type: "cron"; expression: string }
  | { type: "rrule"; rrule: string };

export interface ScheduleDeadlineSpec {
  type: "absolute" | "offset_hours";
  value: string | number;
}

export interface ScheduleDelivery {
  inbox?: boolean;
  email?: boolean;
  slack?: boolean;
  imessage?: boolean;
}

export interface ScheduleContext {
  teamId?: string | null;
  projectId?: string | null;
  meetingId?: string | null;
  taskIds?: string[];
  integrationFilters?: string[];
  routineId?: string | null;
}

export type ScheduleRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "partial";

export interface Schedule {
  id: string;
  organizationId: string;
  userId: string;
  kind: ScheduleKind;
  name: string;
  prompt: string;
  iconUrl?: string | null;
  status: ScheduleStatus;
  timezone: string;
  scheduleSpec: ScheduleSpec;
  deadlineSpec: ScheduleDeadlineSpec | null;
  trustMode: ScheduleTrustMode;
  delivery: ScheduleDelivery;
  context: ScheduleContext | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRun?: ScheduleRun | null;
  source: ScheduleSource;
  sourceMeetingId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleRunOutput {
  report?: string;
  conversationId?: string;
}

export interface ScheduleRun {
  id: string;
  scheduleId: string;
  organizationId: string;
  userId: string;
  scheduledFor: string;
  status: ScheduleRunStatus | string;
  startedAt: string | null;
  completedAt: string | null;
  deadlineAt: string | null;
  output: ScheduleRunOutput | null;
  steps: unknown[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleInput {
  kind: ScheduleKind;
  name: string;
  prompt: string;
  timezone?: string;
  scheduleSpec: ScheduleSpec;
  deadlineSpec?: ScheduleDeadlineSpec | null;
  trustMode?: ScheduleTrustMode;
  delivery?: ScheduleDelivery;
  context?: ScheduleContext | null;
  source?: ScheduleSource;
  sourceMeetingId?: string | null;
  status?: ScheduleStatus;
}

export type CreateScheduleRequest = CreateScheduleInput;

export interface UpdateScheduleInput {
  name?: string;
  prompt?: string;
  timezone?: string;
  scheduleSpec?: ScheduleSpec;
  deadlineSpec?: ScheduleDeadlineSpec | null;
  trustMode?: ScheduleTrustMode;
  delivery?: ScheduleDelivery;
  context?: ScheduleContext | null;
  status?: ScheduleStatus;
}

export type UpdateScheduleRequest = UpdateScheduleInput;

export interface SchedulesListResponse {
  schedules: Schedule[];
}

export interface ScheduleRunsListResponse {
  runs: ScheduleRun[];
}

export interface ScheduleRunNowResponse {
  run: ScheduleRun;
}

import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  Delete02Icon,
  File01Icon,
  Link02Icon,
  LayoutGridIcon,
  Refresh01Icon,
  LinerIcon,
  SquareArrowUp01Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import {
  useEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  useReducer,
  memo,
} from "react";
import { flushSync } from "react-dom";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import { cn } from "@renderer/lib/utils";
import { formatNumber, getIntlLocale, isRtl, t } from "@renderer/lib/i18n";
import {
  buildTranscriptFocusFromSuggestion,
  type TranscriptFocus,
} from "@renderer/features/meetings/lib/transcript-focus";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { Tabs } from "@renderer/components/ui/tabs";
import { MeetingRoutineOffer } from "@renderer/features/meetings/components/meeting-routine-offer";
import { Button } from "@renderer/components/ui/button";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import { FollowUpChips } from "@renderer/features/chat/components/follow-up-chips";
import {
  getLatestPendingChatAction,
  getPendingChatActions,
} from "@renderer/features/chat/components/action-tray";
import { ChatPendingBar } from "@renderer/features/chat/components/chat-pending-bar";
import { selectVisibleFollowUpSuggestions } from "@renderer/features/chat/lib/follow-up-suggestions";
import {
  IntegrationMentionChipGroup,
  type ChatSendOptions,
} from "@renderer/features/chat/components/integration-mentions";
import {
  FolderModal,
  FolderPicker,
} from "@renderer/features/folders/components";
import { AssistantGeneration } from "@renderer/features/chat/components/assistant-generation";
import { useReasoningBuffer } from "@renderer/features/chat/hooks/use-reasoning-buffer";
import { useMessageQueue } from "@renderer/features/chat/hooks/use-message-queue";
import { MessageContent } from "@renderer/features/chat/components/message";
import { LlmFeedback } from "@renderer/features/chat/components/llm-feedback";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ConnectionPill } from "@renderer/features/memory/components";
import { MeetingRecapComposer } from "./meeting-recap-composer";
import { buildDefaultRecapDraft } from "../lib/share-recap-message";
import { meetingTrailKeys } from "../hooks/use-meeting-trail";
import { useQueryClient } from "@tanstack/react-query";
import { ParticipantAvatarStack } from "./participant-avatar-stack";
import { MeetingNotesColumn } from "./meeting-notes-column";
import { MeetingPrepSlot } from "./meeting-prep-slot";
import { MeetingBookingSlot } from "./calendar-booking-details";
import { MeetingPrepGoalRecap } from "./meeting-prep-goal-recap";
import { MeetingSmartActions } from "./meeting-smart-actions";
import { MeetingTrail } from "./meeting-trail";
import { hasTrail } from "../lib/meeting-trail-presenter";
import { DeleteMeetingDialog } from "./delete-meeting-dialog";
import {
  handleMeetingDetailTabChange,
  type MeetingDetailTab,
} from "./meeting-detail-notes-mode";
import {
  hasImmediateMeetingResult,
  overviewPresentationChangesWithClock,
  resolveMeetingOverviewPresentation,
  type MeetingOverviewPresentationInput,
} from "../lib/meeting-overview-state";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
  useMeeting,
  useMeetingTranscript,
  useLiveMeetingTranscript,
  useMeetingMessages,
  useMeetingInternalShares,
  useCreateMeetingInternalShares,
  useRevokeMeetingInternalShare,
  useMeetingConnections,
  useSlackParticipantMatch,
  useTeamMembers,
  useMeetingTrail,
  useRecordMeetingShare,
} from "@renderer/hooks";
import {
  useCreateShareLink,
  useShareLink,
} from "@renderer/features/meetings/hooks/use-share-link";
import type {
  AuthUser,
  QAStreamEvent,
  MeetingConnection,
  MeetingParticipantPreview,
  TranscriptSegment,
  RecordingState,
  RecordingStartOptions,
  LinearTeamMember,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
  DetectedAction,
  MeetingTrailOrigin,
  MeetingInternalShareEntry,
  MeetingShareReadyPayload,
  MeetingTrailMessageStep,
  SlackShareToRecipientInput,
} from "@shared/types";
import { createDefaultMeetingViewerAccess } from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  SUMMARY_EVENTS,
  AI_PROCESSING_EVENTS,
  MEETING_DETAIL_EVENTS,
} from "@renderer/lib/analytics/events";
import {
  LiveTranscriptContent,
  TranscriptContent,
  formatTranscriptTimestamp,
  getTranscriptDisplayStats,
  type TranscriptDisplayStats,
} from "./meeting-transcript-view";
import {
  applyChatStreamEvent,
  toApplyResume,
} from "@renderer/features/chat/lib/chat-stream-apply";
import {
  appendToolResultPart,
  toToolCallPart,
} from "@renderer/features/chat/lib/chat-tool-parts";
import {
  buildFallbackSlackRecipients,
  buildSlackShareParticipantCandidates,
} from "./slack-share-participants";
import {
  patchArtifactsByPendingId,
  runChatConfirmation,
  type ChatConfirmActionResponse,
} from "@renderer/features/chat/lib/chat-confirmation";
import { serializeBulkRetryPrompt } from "@renderer/features/tasks/lib/linear-task-review";
import type {
  Artifact,
  AssistantMessagePart,
  BulkRetryRequest,
  ConnectIntegrationOptions,
  ConnectPromptArtifactData,
  IntegrationMention,
} from "@renderer/features/chat/components/types";
import { useIntegrationConnectAction } from "@renderer/features/integrations/hooks/use-integration-connect-action";
import {
  appendOutgoingTurn,
  buildConnectContinueMessage,
  buildSkipContinueMessage,
  connectResumeSendOptions,
  dismissConnectPromptArtifacts,
  lastUserMessageContent,
  mergeSkippedIntegrations,
} from "@renderer/features/chat/lib/connect-prompt-continue";
import {
  convertFilesToDataURLs,
  readFileAsText,
  shouldInlineAsText,
} from "@renderer/lib/file-utils";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "@renderer/features/chat/lib/chat-attachments";
import { buildRequestWithPastedText } from "@renderer/features/chat/lib/pasted-text";
import {
  buildRetrievalConfig,
  isRetrievalContractErrorMessage,
  validateRetrievalConfig,
} from "@shared/retrieval-contract";
import {
  buildMeetingHeaderParticipants,
  shouldShowUpcomingJoinAction,
  type UpcomingMeetingContext,
} from "@renderer/features/meetings/lib/upcoming-meeting";

function formatMeetingUserLabel(
  user?: {
    name?: string | null;
    email?: string | null;
  } | null
): string {
  return user?.name?.trim() || user?.email?.trim() || t("Someone");
}

function getParticipantPreviewDisplayName(
  participant: Pick<MeetingParticipantPreview, "displayName" | "email">,
  order = 1
): string {
  if (participant.displayName?.trim()) return participant.displayName.trim();
  if (participant.email?.trim()) return participant.email.trim();
  return t("Participant {number}", { number: order });
}

export function resolveParticipantEmailLabel(input: {
  email?: string | null;
  participantPreviewByEmail?: Map<string, MeetingParticipantPreview>;
  fallbackDisplayName?: string | null;
}): string | null {
  const normalizedEmail = input.email?.trim().toLowerCase() ?? null;
  const preview = normalizedEmail
    ? input.participantPreviewByEmail?.get(normalizedEmail)
    : null;

  if (preview) {
    return getParticipantPreviewDisplayName(preview);
  }

  if (input.fallbackDisplayName?.trim()) {
    return input.fallbackDisplayName.trim();
  }

  return input.email?.trim() ?? null;
}

const STREAM_CHUNK_BATCH_MS = 32;
const MEETING_DETAIL_VIEWPORT_CLASS =
  "flex h-full min-h-0 flex-col bg-background";
const MEETING_DETAIL_PANEL_CLASS = "flex h-full min-h-0 w-full flex-col";
const MEETING_DETAIL_SHELL_CLASS = "w-full";
const MEETING_DETAIL_CONTENT_CLASS = "w-full";
const MEETING_DETAIL_READING_CLASS = "w-full max-w-[46rem]";

interface MeetingDetailProps {
  meetingId: string;
  upcomingContext?: UpcomingMeetingContext | null;
  transcriptFocus?: TranscriptFocus | null;
  onTranscriptFocusConsumed?: () => void;
  /** Open the chat tab once, e.g. when picked from the sidebar chat history. */
  openChat?: boolean;
  onOpenChatConsumed?: () => void;
  onViewMeeting?: (
    meetingId: string,
    transcriptFocus?: TranscriptFocus | null
  ) => void;
  isLiveRecording?: boolean;
  userName?: string | null;
  recording?: RecordingState | null;
  onStartRecording?: (
    options?: Pick<
      RecordingStartOptions,
      "title" | "calendarEventId" | "meetingUrl" | "calendarAttendees"
    >
  ) => void;
  onStopRecording?: () => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionModify?: (
    id: string,
    prompt: string
  ) => Promise<SuggestionModifyResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  /** Opens settings to integrations tab (e.g. for Connect Linear) */
  onConnectIntegration?: () => void;
  onDeleted?: () => void;
  shareReadyPayload?: MeetingShareReadyPayload | null;
  /** Open a task's detail (from the meeting trail). */
  onViewTask?: (taskId: string) => void;
}

interface ChatMessage {
  id: string;
  traceId?: string;
  role: "user" | "assistant";
  content: string;
  integrationMentions?: IntegrationMention[];
  isStreaming?: boolean;
  error?: string;
  artifacts?: Artifact[];
  retrievalSummary?: QAStreamEvent["retrievalSummary"];
  followUpSuggestions?: string[];
  assistantParts?: AssistantMessagePart[];
  traceSteps?: Array<NonNullable<QAStreamEvent["step"]>>;
}

/** What to tell someone when the gateway refuses a recap email. */
function recapEmailErrorMessage(
  code: string | undefined,
  fallback: string | undefined
): string {
  switch (code) {
    case "RECAP_EMAIL_RATE_LIMITED":
      return t("You've sent a lot of recaps recently. Try again in a bit.");
    case "EMAIL_NOT_VERIFIED":
      return t("Verify your email address before sending recaps.");
    case "MEETING_SHARE_DENIED":
      return t(
        "Only the meeting owner or a workspace admin can share this meeting."
      );
    case "RECAP_LINK_MISSING":
      return t("The meeting link couldn't be found. Try again.");
    case "RECAP_EMAIL_INVALID":
      return t("Check the addresses. Up to 20 people per email.");
    case "EMAIL_NOT_CONFIGURED":
    case "RATE_LIMIT_UNAVAILABLE":
      return t("Recap emails aren't available right now.");
    case "RECAP_EMAIL_SEND_FAILED":
      return t("The email couldn't be sent. Try again in a moment.");
    case "OFFLINE":
      return t("You're offline. Connect and try again.");
    default:
      return fallback || t("Failed to send the recap email");
  }
}

export const MeetingDetail = memo(
  function MeetingDetail({
    meetingId,
    upcomingContext = null,
    transcriptFocus = null,
    onTranscriptFocusConsumed,
    openChat = false,
    onOpenChatConsumed,
    onViewMeeting,
    isLiveRecording = false,
    userName,
    recording,
    onStartRecording,
    onStopRecording,
    onSuggestionApprove,
    onSuggestionModify,
    onSuggestionReject,
    onConnectIntegration,
    onDeleted,
    shareReadyPayload,
    onViewTask,
  }: MeetingDetailProps) {
    // Use cached meeting data with stale-while-revalidate
    const {
      data: meeting,
      isLoading: isMeetingLoading,
      isFetching: isMeetingFetching,
    } = useMeeting(meetingId);
    const { data: transcript, isLoading: isTranscriptLoading } =
      useMeetingTranscript(meetingId, meeting);
    const { data: trail } = useMeetingTrail(meetingId);
    const recordShare = useRecordMeetingShare(meetingId);
    const queryClient = useQueryClient();
    const liveSegments = useLiveMeetingTranscript(meetingId);
    const { data: apiMessages = [] } = useMeetingMessages(meetingId);
    const [askQuote, setAskQuote] = useState({ text: "", nonce: 0 });
    const [askMeetingId, setAskMeetingId] = useState(meetingId);
    if (askMeetingId !== meetingId) {
      setAskMeetingId(meetingId);
      setAskQuote({ text: "", nonce: 0 });
    }
    const { data: internalShares = [] } = useMeetingInternalShares(meetingId);
    const { data: meetingConnections } = useMeetingConnections(meetingId);
    const { data: orgMembers = [] } = useTeamMembers();
    const createInternalShares = useCreateMeetingInternalShares(meetingId);
    const revokeInternalShare = useRevokeMeetingInternalShare(meetingId);
    const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const currentUserName = userName?.trim() || t("User");

    useEffect(() => {
      let isMounted = true;

      window.collabute.auth
        .getUser()
        .then((user) => {
          if (isMounted) setCurrentUser(user);
        })
        .catch(() => {
          if (isMounted) setCurrentUser(null);
        });

      return () => {
        isMounted = false;
      };
    }, []);

    const meetingForSlackShare = meeting?.id === meetingId ? meeting : null;
    const slackShareParticipantCandidates = useMemo(
      () => buildSlackShareParticipantCandidates(meetingForSlackShare),
      [meetingForSlackShare]
    );
    const participantEmails = useMemo(
      () =>
        slackShareParticipantCandidates.map(
          (candidate) => candidate.participantEmail
        ),
      [slackShareParticipantCandidates]
    );

    // Fetch Slack matches for participants
    const { data: slackMatches = [], error: slackParticipantMatchError } =
      useSlackParticipantMatch(
        meetingId,
        participantEmails,
        meetingForSlackShare?.status === "COMPLETED" &&
          participantEmails.length > 0
      );
    const slackShareRecipients = useMemo(() => {
      if (slackMatches.length > 0) {
        return slackMatches;
      }

      return buildFallbackSlackRecipients(slackShareParticipantCandidates);
    }, [slackMatches, slackShareParticipantCandidates]);

    const participantPreview = useMemo<MeetingParticipantPreview[]>(() => {
      const merged = new Map<string, MeetingParticipantPreview>();

      const push = (candidate: MeetingParticipantPreview) => {
        const normalizedEmail = candidate.email?.trim().toLowerCase() ?? null;
        const normalizedName =
          candidate.displayName?.trim().toLowerCase() ?? null;
        const key =
          normalizedEmail ?? (normalizedName ? `name:${normalizedName}` : null);
        if (!key) return;

        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, candidate);
          return;
        }

        if (!existing.avatarUrl && candidate.avatarUrl) {
          merged.set(key, {
            ...existing,
            avatarUrl: candidate.avatarUrl,
            avatarSource: "google",
          });
        }

        if (!existing.displayName && candidate.displayName) {
          merged.set(key, {
            ...merged.get(key)!,
            displayName: candidate.displayName,
          });
        }
      };

      // Preferred source in detail: Slack match avatars.
      for (const match of slackMatches) {
        push({
          email: match.participantEmail,
          displayName: match.participantName,
          avatarUrl: match.slackAvatarUrl,
          avatarSource: match.slackAvatarUrl ? "google" : "fallback",
        });
      }

      for (const participant of meeting?.participants ?? []) {
        push({
          email: participant.email,
          displayName: participant.displayName,
          avatarUrl: participant.avatarUrl ?? null,
          avatarSource: participant.avatarUrl ? "google" : "fallback",
        });
      }

      for (const preview of meeting?.participantsPreview ?? []) {
        push({
          email: preview.email,
          displayName: preview.displayName,
          avatarUrl: preview.avatarUrl,
          avatarSource: preview.avatarUrl ? "google" : "fallback",
        });
      }

      return Array.from(merged.values());
    }, [slackMatches, meeting?.participants, meeting?.participantsPreview]);

    const connections = useMemo<MeetingConnection[]>(() => {
      if (!meetingConnections?.nodes?.length) {
        return [];
      }

      const allowedTypes = new Set<MeetingConnection["type"]>([
        "meeting",
        "decision",
      ]);
      const seen = new Set<string>();
      const items: MeetingConnection[] = [];

      for (const node of meetingConnections.nodes) {
        if (!allowedTypes.has(node.type as MeetingConnection["type"])) continue;
        if (seen.has(node.id)) continue;
        seen.add(node.id);
        items.push({
          id: node.id,
          type: node.type as MeetingConnection["type"],
          title: node.title || node.textSnippet || t("Untitled"),
          date: node.date || meetingConnections.meeting.date || "",
        });
      }

      return items.slice(0, 12);
    }, [meetingConnections]);

    // Local UI state
    const [showFolderPicker, setShowFolderPicker] = useState(false);
    const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
    const [activeTab, setActiveTab] = useState<MeetingDetailTab>(
      isLiveRecording ? "transcript" : "overview"
    );
    const [activeTranscriptFocus, setActiveTranscriptFocus] =
      useState<TranscriptFocus | null>(null);
    const [splitNotesTranscript, setSplitNotesTranscript] = useState(false);
    const shouldReduceMotion = useReducedMotion();
    const sectionKey = splitNotesTranscript ? "split" : activeTab;
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [completedChatTurns, setCompletedChatTurns] = useState(0);
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [localBrief, setLocalBrief] = useState<string | null>(null);
    const [streamedBrief, setStreamedBrief] = useState<string | null>(null);
    const [isOverviewStreaming, setIsOverviewStreaming] = useState(false);
    const [overviewError, setOverviewError] = useState<string | null>(null);
    // Clock for the processing overview. Ticks every second while waiting for
    // a result but lives in a ref: the page re-renders only when the tick
    // changes what the overview shows (spinner → retry), not every second.
    const overviewNowRef = useRef<number>(Date.now());
    const overviewPresentationInputRef =
      useRef<MeetingOverviewPresentationInput | null>(null);
    const [, rerenderForOverviewClock] = useReducer(
      (count: number) => count + 1,
      0
    );
    const [internalShareFeedback, setInternalShareFeedback] = useState<{
      tone: "success" | "error";
      message: string;
    } | null>(null);
    const folderButtonRef = useRef<HTMLButtonElement>(null);
    const currentAssistantIdRef = useRef<string | null>(null);
    const currentSessionIdRef = useRef<string | null>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const aiChatScrollRef = useRef<HTMLDivElement>(null);
    const liveTranscriptScrollRef = useRef<HTMLDivElement>(null);
    const followLiveRef = useRef(true);
    const [followingLive, setFollowingLive] = useState(true);
    const scrollScheduledRef = useRef(false);
    const autoScrollEnabledRef = useRef(true);
    const inFlightConfirmationsRef = useRef<
      Map<string, Promise<ChatConfirmActionResponse>>
    >(new Map());
    const pendingAssistantTextRef = useRef<Record<string, string>>({});
    const currentResumeContextRef = useRef<{
      message: string;
      options?: ChatSendOptions;
    } | null>(null);
    const pendingAssistantTextFlushTimerRef = useRef<number | null>(null);
    const { pushReasoning, flushReasoning } =
      useReasoningBuffer(setChatMessages);
    const { connect: runIntegrationConnect } = useIntegrationConnectAction({
      onOpenSettings: () => onConnectIntegration?.(),
    });
    const overviewSequenceRef = useRef(0);
    const splitNotesTranscriptRef = useRef(false);
    const notesVisibleRef = useRef(false);
    const notesEditTrackedRef = useRef(false);

    useEffect(() => {
      splitNotesTranscriptRef.current = splitNotesTranscript;
    }, [splitNotesTranscript]);

    useEffect(() => {
      const waitingForResult =
        (meeting?.status === "PROCESSING" ||
          meeting?.status === "TRANSCRIPT_READY") &&
        !(streamedBrief ?? localBrief ?? meeting?.brief);
      if (!waitingForResult) return;
      const id = window.setInterval(() => {
        const previousNow = overviewNowRef.current;
        const now = Date.now();
        overviewNowRef.current = now;
        const input = overviewPresentationInputRef.current;
        if (
          input &&
          overviewPresentationChangesWithClock(input, previousNow, now)
        ) {
          rerenderForOverviewClock();
        }
      }, 1_000);
      return () => window.clearInterval(id);
    }, [meeting?.brief, meeting?.status, localBrief, streamedBrief]);

    const persistSplitPreference = useCallback(async (enabled: boolean) => {
      try {
        await window.collabute.ui.setPreferences({
          meetingDetailSplitNotesTranscript: enabled,
        });
      } catch (error) {
        console.error(
          "[MeetingDetail] Failed to persist split preference:",
          error
        );
      }
    }, []);

    const handleFirstNoteEdit = useCallback(() => {
      if (notesEditTrackedRef.current) return;
      notesEditTrackedRef.current = true;
      trackEvent(MEETING_DETAIL_EVENTS.NOTES_EDITED, {
        meetingId,
        contextType: "meeting",
      });
    }, [meetingId]);

    const openAiTab = useCallback(() => {
      if (splitNotesTranscriptRef.current) {
        splitNotesTranscriptRef.current = false;
        setSplitNotesTranscript(false);
        void persistSplitPreference(false);
        trackEvent(MEETING_DETAIL_EVENTS.SPLIT_TOGGLED_OFF, {
          meetingId,
          contextType: "meeting",
        });
      }
      setActiveTab("ai");
    }, [meetingId, persistSplitPreference]);
    const isCreatingInternalShares = createInternalShares.isPending;
    const isRevokingInternalShare = revokeInternalShare.isPending;

    const appendAssistantPart = useCallback(
      (
        assistantId: string,
        part:
          | AssistantMessagePart
          | ((existing: AssistantMessagePart[]) => AssistantMessagePart[])
      ) => {
        setChatMessages((prev) =>
          prev.map((msg) => {
            if (msg.id !== assistantId) return msg;
            const existing = msg.assistantParts ?? [];
            const nextParts =
              typeof part === "function" ? part(existing) : [...existing, part];
            return { ...msg, assistantParts: nextParts };
          })
        );
      },
      []
    );

    const upsertTraceStep = useCallback(
      (assistantId: string, step: NonNullable<QAStreamEvent["step"]>) => {
        setChatMessages((prev) =>
          prev.map((msg) => {
            if (msg.id !== assistantId) return msg;
            const existing = msg.traceSteps ?? [];
            const index = existing.findIndex(
              (candidate) => candidate.id === step.id
            );
            const nextTraceSteps =
              index === -1
                ? [...existing, step]
                : existing.map((candidate, candidateIndex) =>
                    candidateIndex === index ? step : candidate
                  );
            return { ...msg, traceSteps: nextTraceSteps };
          })
        );
      },
      []
    );

    const appendAssistantText = useCallback(
      (assistantId: string, chunk: string) => {
        if (!chunk) return;

        setChatMessages((prev) =>
          prev.map((msg) => {
            if (msg.id !== assistantId) return msg;

            const existing = msg.assistantParts ?? [];
            const last = existing[existing.length - 1];
            const assistantParts =
              last?.type === "text_chunk"
                ? [
                    ...existing.slice(0, -1),
                    {
                      ...last,
                      text: `${last.text}${chunk}`,
                    },
                  ]
                : [
                    ...existing,
                    {
                      id: `part-text-${Date.now()}-${Math.random()
                        .toString(36)
                        .slice(2, 7)}`,
                      type: "text_chunk" as const,
                      text: chunk,
                    },
                  ];

            return {
              ...msg,
              content: msg.content + chunk,
              assistantParts,
            };
          })
        );
      },
      []
    );

    const flushPendingAssistantText = useCallback(
      (assistantId?: string | null) => {
        if (pendingAssistantTextFlushTimerRef.current !== null) {
          window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
          pendingAssistantTextFlushTimerRef.current = null;
        }

        const ids = assistantId
          ? [assistantId]
          : Object.keys(pendingAssistantTextRef.current);

        let didAppend = false;
        for (const id of ids) {
          const pendingChunk = pendingAssistantTextRef.current[id];
          if (!pendingChunk) continue;
          delete pendingAssistantTextRef.current[id];
          appendAssistantText(id, pendingChunk);
          didAppend = true;
        }

        // Coalesced autoscroll: pin to bottom once per batched flush (not per raw
        // chunk), and only while the user hasn't scrolled up.
        if (
          didAppend &&
          autoScrollEnabledRef.current &&
          !scrollScheduledRef.current
        ) {
          scrollScheduledRef.current = true;
          requestAnimationFrame(() => {
            scrollScheduledRef.current = false;
            const scrollEl = aiChatScrollRef.current ?? contentRef.current;
            if (scrollEl) {
              scrollEl.scrollTo({
                top: scrollEl.scrollHeight,
                behavior: "auto",
              });
            }
          });
        }
      },
      [appendAssistantText]
    );

    const schedulePendingAssistantTextFlush = useCallback(() => {
      if (pendingAssistantTextFlushTimerRef.current !== null) return;

      pendingAssistantTextFlushTimerRef.current = window.setTimeout(() => {
        pendingAssistantTextFlushTimerRef.current = null;
        flushPendingAssistantText();
      }, STREAM_CHUNK_BATCH_MS);
    }, [flushPendingAssistantText]);

    useEffect(() => {
      return () => {
        if (pendingAssistantTextFlushTimerRef.current !== null) {
          window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
        }
      };
    }, []);

    const handleConfirmAction = useCallback(
      async (
        pendingId: string,
        confirmed: boolean,
        modifications?: Record<string, unknown>
      ): Promise<{
        success: boolean;
        result?: Record<string, unknown>;
        error?: string;
      }> => {
        return runChatConfirmation({
          pendingId,
          confirmed,
          modifications,
          confirmAction: async (
            targetPendingId,
            nextConfirmed,
            nextModifications
          ) =>
            window.collabute.chat.confirmAction({
              pendingId: targetPendingId,
              confirmed: nextConfirmed,
              modifications: nextModifications,
            }),
          inFlightConfirmations: inFlightConfirmationsRef.current,
          applyPatch: (patch) =>
            setChatMessages((prev) =>
              patchArtifactsByPendingId(prev, pendingId, patch)
            ),
        });
      },
      []
    );

    // Folder hooks
    const { data: folders = [] } = useFolders();
    const { data: meetingFolderIds = [] } = useItemFolderIds(
      "meeting",
      meetingId
    );
    const toggleFolder = useToggleItemFolder();

    // Reset local state when meeting changes
    useEffect(() => {
      setLocalBrief(null);
      setChatMessages([]);
      flushPendingAssistantText();
      setActiveTab(
        splitNotesTranscriptRef.current
          ? "notes"
          : isLiveRecording
            ? "transcript"
            : "overview"
      );
      setActiveTranscriptFocus(null);
      notesVisibleRef.current = false;
      notesEditTrackedRef.current = false;
    }, [flushPendingAssistantText, meetingId, isLiveRecording]);

    useEffect(() => {
      if (!transcriptFocus) return;
      setActiveTranscriptFocus(transcriptFocus);
      setActiveTab("transcript");
      onTranscriptFocusConsumed?.();
    }, [meetingId, onTranscriptFocusConsumed, transcriptFocus]);

    useEffect(() => {
      if (!openChat) return;
      openAiTab();
      onOpenChatConsumed?.();
    }, [meetingId, onOpenChatConsumed, openAiTab, openChat]);

    const handleViewMeetingFromArtifact = useCallback(
      (targetMeetingId: string, focus?: TranscriptFocus | null) => {
        if (targetMeetingId === meetingId) {
          if (focus) {
            setActiveTranscriptFocus(focus);
            setActiveTab("transcript");
          }
          return;
        }

        onViewMeeting?.(targetMeetingId, focus ?? null);
      },
      [meetingId, onViewMeeting]
    );

    const handleViewActionInTranscript = useCallback(
      (action: DetectedAction) => {
        const focus = buildTranscriptFocusFromSuggestion({
          suggestionId: action.id,
          sourceSegmentId: action.span.segmentId,
          sourceStartTime: action.span.startTime,
          sourceEndTime: action.span.endTime,
          sourceContext: action.span.quote,
        });
        if (!focus) return;
        setActiveTranscriptFocus(focus);
        setActiveTab("transcript");
      },
      []
    );

    const handleViewTrailMoment = useCallback((origin: MeetingTrailOrigin) => {
      const focus = buildTranscriptFocusFromSuggestion({
        suggestionId: origin.sourceId,
        sourceSegmentId: origin.segmentId,
        sourceStartTime: origin.startTime,
        sourceEndTime: null,
        sourceContext: origin.quote,
      });
      if (!focus) return;
      setActiveTranscriptFocus(focus);
      setActiveTab("transcript");
    }, []);

    // Hydrate chat messages from API when available and no in-flight messages
    useEffect(() => {
      if (apiMessages.length > 0) {
        setChatMessages((prev) => {
          if (prev.length > 0) return prev; // Keep in-flight messages
          return apiMessages.map((m, i) => ({
            id: `msg-${m.createdAt}-${i}`,
            role: m.role,
            content: m.content,
          }));
        });
      }
    }, [apiMessages]);

    useEffect(() => {
      const notesVisible = splitNotesTranscript || activeTab === "notes";
      if (notesVisible && !notesVisibleRef.current) {
        notesVisibleRef.current = true;
        trackEvent(MEETING_DETAIL_EVENTS.NOTES_VIEWED, {
          meetingId,
          contextType: "meeting",
        });
      } else if (!notesVisible) {
        notesVisibleRef.current = false;
      }
    }, [activeTab, meetingId, splitNotesTranscript]);

    useEffect(() => {
      if (meeting?.status === "SCHEDULED" && activeTab === "overview") {
        setActiveTab("notes");
      }
    }, [activeTab, meeting?.status]);

    useEffect(() => {
      overviewSequenceRef.current = 0;
      setStreamedBrief(null);
      setIsOverviewStreaming(false);
      setOverviewError(null);
    }, [meetingId]);

    useEffect(() => {
      const unsubStarted = window.collabute.meetingOverview.onStarted(
        (event) => {
          if (event.meetingId !== meetingId) return;
          overviewSequenceRef.current = 0;
          setStreamedBrief("");
          setIsOverviewStreaming(true);
          setOverviewError(null);
          if (!splitNotesTranscriptRef.current) {
            setActiveTab("overview");
          }
        }
      );

      const unsubDelta = window.collabute.meetingOverview.onDelta((event) => {
        if (event.meetingId !== meetingId) return;
        if (event.sequence <= overviewSequenceRef.current) return;
        overviewSequenceRef.current = event.sequence;
        setIsOverviewStreaming(true);
        setStreamedBrief((prev) => `${prev ?? ""}${event.text}`);
      });

      const unsubCompleted = window.collabute.meetingOverview.onCompleted(
        (event) => {
          if (event.meetingId !== meetingId) return;
          overviewSequenceRef.current = Number.MAX_SAFE_INTEGER;
          setIsOverviewStreaming(false);
          setOverviewError(null);
          setStreamedBrief(event.brief);
          setLocalBrief(event.brief);
        }
      );

      const unsubFailed = window.collabute.meetingOverview.onFailed((event) => {
        if (event.meetingId !== meetingId) return;
        setIsOverviewStreaming(false);
        setOverviewError(event.message);
      });

      return () => {
        unsubStarted();
        unsubDelta();
        unsubCompleted();
        unsubFailed();
      };
    }, [meetingId]);

    // Follow the live transcript until the user scrolls up. Whether to follow
    // is decided when the user scrolls, not after new words have rendered:
    // measured afterwards, a long new line (or a check mid smooth-scroll)
    // looked like "scrolled away" and following stopped by itself.
    useEffect(() => {
      if (!liveTranscriptScrollRef.current || !isLiveRecording) return;
      if (!followLiveRef.current) return;
      const el = liveTranscriptScrollRef.current;
      requestAnimationFrame(() => {
        // Instant: words arrive several times a second, and smooth scrolls
        // would keep restarting.
        el.scrollTop = el.scrollHeight;
      });
    }, [liveSegments, isLiveRecording]);

    const handleLiveTranscriptScroll = useCallback(() => {
      const el = liveTranscriptScrollRef.current;
      if (!el) return;
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      followLiveRef.current = atBottom;
      setFollowingLive((current) => (current === atBottom ? current : atBottom));
    }, []);

    const jumpToLatestLine = useCallback(() => {
      const el = liveTranscriptScrollRef.current;
      if (!el) return;
      followLiveRef.current = true;
      setFollowingLive(true);
      // Instant: a smooth scroll's own scroll events would read as "not at
      // the bottom" on the way down and turn following off again.
      el.scrollTop = el.scrollHeight;
    }, []);

    // Each meeting opens following its live transcript.
    useEffect(() => {
      followLiveRef.current = true;
      setFollowingLive(true);
    }, [meetingId]);

    // Track summary viewed when meeting loads
    useEffect(() => {
      if (meeting && meeting.status === "COMPLETED") {
        trackEvent(SUMMARY_EVENTS.VIEWED, {
          meetingId,
          meetingName: meeting.title,
          contextType: "meeting",
        });
      }
    }, [meeting, meetingId]);

    // Subscribe to Q&A stream
    useEffect(() => {
      const unsubscribe = window.collabute.qa.onStream(
        (event: QAStreamEvent) => {
          // Filter by sessionId - only process events for our session
          const currentSessionId = currentSessionIdRef.current;
          if (
            event.sessionId &&
            currentSessionId &&
            event.sessionId !== currentSessionId
          ) {
            return;
          }

          const assistantId = currentAssistantIdRef.current;
          if (!assistantId) return;

          switch (event.type) {
            case "step":
              if (event.step) {
                upsertTraceStep(assistantId, event.step);
              }
              break;
            case "tool_call":
              flushPendingAssistantText(assistantId);
              if (event.toolCall) {
                const toolCall = event.toolCall;
                flushSync(() => {
                  setChatMessages((prev) =>
                    applyChatStreamEvent(prev, assistantId, event, {
                      resume: toApplyResume(currentResumeContextRef.current),
                    }).map((msg) => {
                      if (msg.id !== assistantId) return msg;
                      return {
                        ...msg,
                        assistantParts: [
                          ...(msg.assistantParts ?? []),
                          toToolCallPart(toolCall),
                        ],
                      };
                    })
                  );
                });
              }
              break;
            case "tool_result":
              flushPendingAssistantText(assistantId);
              if (event.toolResult) {
                const toolResult = event.toolResult;
                flushSync(() => {
                  setChatMessages((prev) =>
                    applyChatStreamEvent(prev, assistantId, event, {
                      resume: toApplyResume(currentResumeContextRef.current),
                    }).map((msg) => {
                      if (msg.id !== assistantId) return msg;
                      return {
                        ...msg,
                        assistantParts: appendToolResultPart(
                          msg.assistantParts ?? [],
                          toolResult
                        ),
                      };
                    })
                  );
                });
              }
              break;
            case "artifact":
              if (event.artifact) {
                setChatMessages((prev) =>
                  applyChatStreamEvent(prev, assistantId, event)
                );
              }
              break;
            case "chunk":
              if (event.content) {
                pendingAssistantTextRef.current[assistantId] = `${
                  pendingAssistantTextRef.current[assistantId] ?? ""
                }${event.content}`;
                // Autoscroll is coalesced into the batched text flush below.
                schedulePendingAssistantTextFlush();
              }
              break;
            case "retrieval_summary":
              flushPendingAssistantText(assistantId);
              if (event.retrievalSummary) {
                setChatMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === assistantId
                      ? { ...msg, retrievalSummary: event.retrievalSummary }
                      : msg
                  )
                );
                appendAssistantPart(assistantId, (existing) => {
                  if (
                    existing.some((part) => part.type === "retrieval_summary")
                  ) {
                    return existing;
                  }
                  return [
                    ...existing,
                    {
                      id: `part-retrieval-${Date.now()}`,
                      type: "retrieval_summary",
                    },
                  ];
                });
              }
              break;
            case "follow_up_suggestions":
              flushPendingAssistantText(assistantId);
              if (event.suggestions?.length) {
                setChatMessages((prev) =>
                  prev.map((message) =>
                    message.id === assistantId
                      ? {
                          ...message,
                          followUpSuggestions: event.suggestions,
                        }
                      : message
                  )
                );
              }
              break;
            case "reasoning":
              if (event.content) pushReasoning(assistantId, event.content);
              break;
            case "done":
              flushPendingAssistantText(assistantId);
              flushReasoning();
              setChatMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId ? { ...msg, isStreaming: false } : msg
                )
              );
              setIsChatLoading(false);
              setCompletedChatTurns((count) => count + 1);
              currentAssistantIdRef.current = null;
              currentSessionIdRef.current = null;
              break;
            case "error":
              flushPendingAssistantText(assistantId);
              flushReasoning();
              setChatMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, isStreaming: false, error: event.error }
                    : msg
                )
              );
              setIsChatLoading(false);
              currentAssistantIdRef.current = null;
              currentSessionIdRef.current = null;
              break;
          }
        }
      );
      return () => unsubscribe();
    }, [
      appendAssistantPart,
      flushPendingAssistantText,
      flushReasoning,
      pushReasoning,
      schedulePendingAssistantTextFlush,
      upsertTraceStep,
    ]);

    // Stop the reply in progress. Text that already arrived stays.
    const stopMeetingChat = useCallback(() => {
      const sessionId = currentSessionIdRef.current;
      const assistantId = currentAssistantIdRef.current;
      if (!sessionId) return;
      currentSessionIdRef.current = null;
      currentAssistantIdRef.current = null;
      void window.collabute.qa.cancel(sessionId).catch((cancelError) => {
        console.warn("[MeetingDetail] Failed to stop the reply:", cancelError);
      });
      if (assistantId) {
        flushPendingAssistantText(assistantId);
        flushReasoning();
        // An empty reply has nothing worth keeping.
        setChatMessages((prev) =>
          prev.flatMap((msg) => {
            if (msg.id !== assistantId) return [msg];
            const hasOutput =
              msg.content.trim() ||
              msg.artifacts?.some((artifact) => artifact.status !== "loading");
            return hasOutput ? [{ ...msg, isStreaming: false }] : [];
          })
        );
      }
      setIsChatLoading(false);
    }, [flushPendingAssistantText, flushReasoning]);

    /** Sends right away, stopping any reply in progress. */
    const sendMeetingMessage = useCallback(
      async (
        message: string,
        attachments?: File[],
        options?: ChatSendOptions
      ) => {
        stopMeetingChat();

        openAiTab();

        const trimmedMessage = message.trim();
        const pastedTexts = options?.pastedTexts ?? [];
        if (
          !trimmedMessage &&
          (!attachments || attachments.length === 0) &&
          pastedTexts.length === 0
        ) {
          return;
        }

        const textFiles: File[] = [];
        const binaryFiles: File[] = [];

        if (attachments && attachments.length > 0) {
          for (const file of attachments) {
            if (shouldInlineAsText(file)) {
              textFiles.push(file);
            } else {
              binaryFiles.push(file);
            }
          }
        }

        const textFileContents: Array<{ name: string; content: string }> = [];
        if (textFiles.length > 0) {
          const readResults = await Promise.allSettled(
            textFiles.map(async (file) => {
              const content = await readFileAsText(file);
              return { name: file.name, content };
            })
          );

          for (const result of readResults) {
            if (result.status === "fulfilled") {
              textFileContents.push(result.value);
            } else {
              console.error(
                "[MeetingDetail] Failed to read text file:",
                result.reason
              );
            }
          }
        }

        const attachmentContext = buildAttachmentContext(textFileContents);
        const messageForApi = buildAttachmentMessage(
          trimmedMessage,
          attachmentContext,
          2000
        );

        if (!messageForApi.trim() && pastedTexts.length === 0) {
          return;
        }

        const userMessage: ChatMessage = {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmedMessage,
          integrationMentions: options?.integrationMentions,
        };

        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          traceId: crypto.randomUUID(),
          role: "assistant",
          content: "",
          isStreaming: true,
          assistantParts: [],
          traceSteps: [],
        };

        currentAssistantIdRef.current = assistantMessage.id;
        currentSessionIdRef.current = crypto.randomUUID();
        currentResumeContextRef.current = {
          message: trimmedMessage,
          options,
        };
        setChatMessages((prev) =>
          appendOutgoingTurn(prev, userMessage, assistantMessage, options)
        );
        setIsChatLoading(true);

        const sessionId = currentSessionIdRef.current;
        autoScrollEnabledRef.current = true;

        setTimeout(() => {
          const scrollEl = aiChatScrollRef.current ?? contentRef.current;
          if (scrollEl) {
            scrollEl.scrollTo({
              top: scrollEl.scrollHeight,
              behavior: "smooth",
            });
          }
        }, 150);

        try {
          const fileParts =
            binaryFiles.length > 0
              ? await convertFilesToDataURLs(binaryFiles)
              : [];
          const retrievalQuery = trimmedMessage || messageForApi;
          const structuredRequest = buildRequestWithPastedText({
            message: messageForApi,
            parts: [],
            pastedTexts,
          });
          const request = {
            question: structuredRequest.message ?? messageForApi,
            parts: structuredRequest.parts,
            context: meeting?.brief || undefined,
            providerContext: options?.providerContext,
            retrieval: buildRetrievalConfig(retrievalQuery, "meeting", {
              meetingId,
            }),
          };
          const retrievalError = validateRetrievalConfig(request.retrieval);
          if (retrievalError) {
            throw new Error(retrievalError);
          }

          const result =
            fileParts.length > 0
              ? await window.collabute.qa.askQuestionWithFiles(
                  meetingId,
                  request,
                  fileParts,
                  sessionId
                )
              : await window.collabute.qa.askQuestion(
                  meetingId,
                  request,
                  sessionId
                );

          if (!result.success && currentSessionIdRef.current === sessionId) {
            const errorMessage = result.error ?? t("Failed to get response");
            setChatMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessage.id
                  ? { ...msg, isStreaming: false, error: errorMessage }
                  : msg
              )
            );
            setIsChatLoading(false);
            currentAssistantIdRef.current = null;
            currentSessionIdRef.current = null;
          }
        } catch (err) {
          if (currentSessionIdRef.current !== sessionId) return;
          const rawErrorMessage =
            err instanceof Error ? err.message : t("Unknown error");
          const errorMessage = isRetrievalContractErrorMessage(rawErrorMessage)
            ? t("Retrieval contract validation failed: {message}", {
                message: rawErrorMessage,
              })
            : rawErrorMessage;
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
        }
      },
      [meeting, meetingId, openAiTab, stopMeetingChat]
    );

    const meetingMessageQueue = useMessageQueue({
      send: sendMeetingMessage,
      isBusy: isChatLoading,
      completedTurns: completedChatTurns,
      resetKey: meetingId,
    });
    const enqueueMeetingMessage = meetingMessageQueue.enqueue;

    // Asks from the transcript, chips, and retries wait for the reply in
    // progress instead of cutting it off.
    const handleSend = useCallback(
      (message: string, attachments?: File[], options?: ChatSendOptions) => {
        if (isChatLoading && !options?.hidden) {
          openAiTab();
          return enqueueMeetingMessage(message, attachments, options);
        }
        return sendMeetingMessage(message, attachments, options);
      },
      [enqueueMeetingMessage, isChatLoading, openAiTab, sendMeetingMessage]
    );

    // Stable ref so the MeetingChatRow memo comparator keeps skipping
    // re-renders during streaming.
    const handleRetryFailed = useCallback(
      (payload: BulkRetryRequest) => {
        void handleSend(serializeBulkRetryPrompt(payload));
      },
      [handleSend]
    );

    const handleSendFollowUp = useCallback(
      (message: string) => {
        void handleSend(message);
      },
      [handleSend]
    );

    const handleConnectIntegrationFromChat = useCallback(
      async (
        integrationType: string,
        data?: ConnectPromptArtifactData,
        options?: { projectId?: string; artifactId?: string }
      ) => {
        const connectData =
          data ??
          ({
            type: "connect_prompt",
            notConnected: true,
            integrationType,
            integrationName: integrationType,
            message: "",
          } as ConnectPromptArtifactData);
        const resumeMessage = buildConnectContinueMessage(
          connectData,
          lastUserMessageContent(chatMessages)
        );
        await runIntegrationConnect({
          provider: integrationType,
          data: connectData,
          projectId: options?.projectId,
          resume: () =>
            handleSend(
              resumeMessage,
              undefined,
              connectResumeSendOptions(connectData, options)
            ),
        });
      },
      [chatMessages, handleSend, runIntegrationConnect]
    );

    const handleSkipConnectFromChat = useCallback(
      async (data: ConnectPromptArtifactData, artifactId: string) => {
        setChatMessages((prev) =>
          dismissConnectPromptArtifacts(prev, artifactId)
        );
        await handleSend(
          buildSkipContinueMessage(data.integrationName, data.integrationType),
          undefined,
          {
            hidden: true,
            dismissConnectPromptId: artifactId,
            providerContext: {
              ...data.resume?.providerContext,
              skippedIntegrations: mergeSkippedIntegrations(
                data.resume?.providerContext?.skippedIntegrations,
                data
              ),
            },
          }
        );
      },
      [handleSend]
    );
    const activeMeetingChatAction = useMemo(
      () => getLatestPendingChatAction(chatMessages),
      [chatMessages]
    );
    const meetingPendingActions = useMemo(
      () => getPendingChatActions(chatMessages),
      [chatMessages]
    );
    const meetingFollowUpSuggestions = useMemo(
      () =>
        selectVisibleFollowUpSuggestions({
          messages: chatMessages,
          isLoading: isChatLoading,
          hasPendingAction: Boolean(activeMeetingChatAction),
        }),
      [activeMeetingChatAction, chatMessages, isChatLoading]
    );
    const handleAskAgent = useCallback(
      (selection: string) => {
        const quoted = selection
          .trim()
          .split("\n")
          .map((line) => `> ${line}`)
          .join("\n");
        openAiTab();
        setAskQuote({ text: `${quoted}\n\n`, nonce: Date.now() });
      },
      [openAiTab]
    );

    const handleMeetingFollowUp = useCallback(
      (text: string) => {
        void handleSend(text);
      },
      [handleSend]
    );

    const handleAiChatScroll = useCallback(() => {
      const el = aiChatScrollRef.current;
      if (!el) return;
      const threshold = 150;
      const isNearBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
      autoScrollEnabledRef.current = isNearBottom;
    }, []);

    const handleToggleFolder = (folderId: string, isSelected: boolean) => {
      toggleFolder.mutate({
        folderId,
        itemType: "meeting",
        itemId: meetingId,
        isSelected,
      });
    };

    const handleCreateDirectShares = useCallback(
      async (recipientUserIds: string[]) => {
        if (!(meeting?.viewerAccess?.canShare ?? true)) return false;
        if (recipientUserIds.length === 0) return false;

        setInternalShareFeedback(null);
        try {
          const result = await createInternalShares.mutateAsync({
            scope: "direct",
            recipientUserIds,
          });
          if (result.created > 0) {
            setInternalShareFeedback({
              tone: "success",
              message:
                result.created === 1
                  ? t("Shared with 1 teammate.")
                  : t("Shared with {count} teammates.", {
                      count: result.created,
                    }),
            });
          } else {
            setInternalShareFeedback({
              tone: "success",
              message: t("Everyone selected already has access."),
            });
          }
          return true;
        } catch (error) {
          setInternalShareFeedback({
            tone: "error",
            message:
              error instanceof Error
                ? error.message
                : t("Failed to share meeting."),
          });
          return false;
        }
      },
      [createInternalShares, meeting?.viewerAccess?.canShare]
    );

    const handleCreateOrganizationShare = useCallback(async () => {
      if (!(meeting?.viewerAccess?.canShare ?? true)) return;

      setInternalShareFeedback(null);
      try {
        const result = await createInternalShares.mutateAsync({
          scope: "organization",
        });
        if (result.created > 0) {
          setInternalShareFeedback({
            tone: "success",
            message:
              result.created === 1
                ? t(
                    "Shared with 1 teammate in the current organization snapshot."
                  )
                : t(
                    "Shared with {count} teammates in the current organization snapshot.",
                    { count: result.created }
                  ),
          });
        } else {
          setInternalShareFeedback({
            tone: "success",
            message: t(
              "Everyone in this organization snapshot already has access."
            ),
          });
        }
      } catch (error) {
        setInternalShareFeedback({
          tone: "error",
          message:
            error instanceof Error
              ? error.message
              : t("Failed to share meeting."),
        });
      }
    }, [createInternalShares, meeting?.viewerAccess?.canShare]);

    const handleRevokeShare = useCallback(
      async (entry: MeetingInternalShareEntry) => {
        try {
          setInternalShareFeedback(null);
          await revokeInternalShare.mutateAsync(
            entry.scope === "direct"
              ? { kind: "direct", shareId: entry.id }
              : {
                  kind: "organization",
                  sharedByUserId: entry.sharedBy.userId,
                }
          );
          setInternalShareFeedback({
            tone: "success",
            message: t("Share revoked."),
          });
        } catch (error) {
          setInternalShareFeedback({
            tone: "error",
            message:
              error instanceof Error
                ? error.message
                : t("Failed to revoke share."),
          });
        }
      },
      [revokeInternalShare]
    );

    const firstFolder = folders.find((f) => meetingFolderIds.includes(f.id));
    const isInFolder = meetingFolderIds.length > 0;

    const handleRegenerateSummary = useCallback(async () => {
      if (
        isRegenerating ||
        !(meeting?.viewerAccess?.canRegenerateSummary ?? true)
      )
        return;

      setIsRegenerating(true);
      trackEvent(AI_PROCESSING_EVENTS.PROCESSING_STARTED, {
        meetingId,
        action: "regenerate_summary",
      });
      try {
        const result =
          await window.collabute.meetings.regenerateSummary(meetingId);
        if (result?.success) {
          trackEvent(SUMMARY_EVENTS.REGENERATED, {
            meetingId,
            meetingName: meeting?.title,
          });
          trackEvent(AI_PROCESSING_EVENTS.PROCESSING_COMPLETED, {
            meetingId,
            action: "regenerate_summary",
          });
          setLocalBrief(result.summary);
        }
      } catch (error) {
        console.error("[MeetingDetail] Error regenerating summary:", error);
        trackEvent(AI_PROCESSING_EVENTS.PROCESSING_FAILED, {
          meetingId,
          action: "regenerate_summary",
          errorType:
            error instanceof Error ? error.constructor.name : "Unknown",
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setIsRegenerating(false);
      }
    }, [
      meeting?.title,
      meeting?.viewerAccess?.canRegenerateSummary,
      meetingId,
      isRegenerating,
    ]);

    // Use streaming/local brief override if available, otherwise use cached meeting brief
    const displayBrief = streamedBrief ?? localBrief ?? meeting?.brief ?? null;
    const [isShareOpen, setIsShareOpen] = useState(false);
    const prefilledShareMessage =
      shareReadyPayload?.meetingId === meetingId
        ? shareReadyPayload.formattedMessage
        : undefined;

    // Share to Slack with recipient
    const handleShare = useCallback(
      async (input: {
        recipientType: SlackShareToRecipientInput["recipientType"];
        recipientId: string;
        messageOverride?: string;
      }) => {
        try {
          const result = await window.collabute.meetingShare.shareToSlack({
            meetingId,
            recipientType: input.recipientType,
            recipientId: input.recipientId,
            messageOverride: input.messageOverride,
            source: "manual",
          });
          if (!result.success) {
            throw new Error(
              result.errorMessage ?? t("Failed to share meeting to Slack")
            );
          }
          trackEvent("Meeting_Shared", {
            meetingId,
            meetingName: meeting?.title,
            recipientId: input.recipientId,
            recipientType: input.recipientType,
            method: "share_card",
          });
        } catch (error) {
          console.error("[MeetingDetail] Error sharing:", error);
          throw error;
        }
      },
      [meetingId, meeting?.title]
    );

    // Send the edited recap as one Slack DM
    const handleSendRecapToSlack = useCallback(
      async (input: { slackUserId: string; message: string }) => {
        await handleShare({
          recipientType: "user",
          recipientId: input.slackUserId,
          messageOverride: input.message,
        });
        void queryClient.invalidateQueries({
          queryKey: meetingTrailKeys.detail(meetingId),
        });
      },
      [handleShare, queryClient, meetingId]
    );

    // Send the recap in the Collabute email template (gateway, reply-to: you)
    const handleSendRecapEmail = useCallback(
      async (input: {
        to: string[];
        message: string;
        includeLink: boolean;
      }): Promise<{ failed: string[] }> => {
        const result = await window.collabute.meetingShare.sendRecapEmail({
          meetingId,
          to: input.to,
          message: input.message,
          includeLink: input.includeLink,
        });
        if (!result.success) {
          throw new Error(
            recapEmailErrorMessage(result.errorCode, result.errorMessage)
          );
        }
        trackEvent("Meeting_Shared", {
          meetingId,
          meetingName: meeting?.title,
          method: "recap_email",
          recipientCount: input.to.length,
        });
        void queryClient.invalidateQueries({
          queryKey: meetingTrailKeys.detail(meetingId),
        });
        return { failed: result.failed ?? [] };
      },
      [meetingId, meeting?.title, queryClient]
    );

    // Fallback: open one Gmail draft addressed to everyone picked
    const handleSendRecapByEmail = useCallback(
      (input: { to: string[]; gmailUrl: string }) => {
        void window.collabute.shell.openExternal(input.gmailUrl);
        for (const recipient of input.to) {
          recordShare.mutate({ channel: "email", target: recipient });
        }
        trackEvent("Email_Generated", {
          meetingId,
          meetingName: meeting?.title,
          recipientCount: input.to.length,
        });
      },
      [meetingId, meeting?.title, recordShare]
    );

    // Copy shareable link
    const createShareLink = useCreateShareLink();
    const { data: activeShareLink } = useShareLink(
      meeting?.viewerAccess?.canShare ? meetingId : null
    );
    const [isLinkCopied, setIsLinkCopied] = useState(false);

    // A meeting has one live link: making a new one turns the old one off,
    // which would break links already sent. So reuse the live link whenever
    // it fits, and only make one when there's none (or the mode changes).
    const readActiveLink = useCallback(async () => {
      try {
        return await window.collabute.meetingShare.getShareLink(meetingId);
      } catch {
        return null;
      }
    }, [meetingId]);

    const createLinkUrl = useCallback(
      async (accessMode: "public" | "private"): Promise<string> => {
        const active = await readActiveLink();
        if (active?.shareUrl && active.accessMode === accessMode) {
          return active.shareUrl;
        }
        try {
          // Create links only after an authorized user action. Meeting payloads
          // never provide a cached automatic public URL.
          const result = await createShareLink.mutateAsync({
            meetingId,
            accessMode,
          });
          if (!result?.shareUrl) {
            throw new Error(
              t("Could not create share link. Please try again.")
            );
          }
          trackEvent("Meeting_Shared", {
            meetingId,
            meetingName: meeting?.title,
            method: "copy_link",
            accessMode,
          });
          return result.shareUrl;
        } catch (error) {
          console.error("[MeetingDetail] Error copying share link:", error);
          throw error instanceof Error
            ? error
            : new Error(t("Failed to copy share link. Please try again."));
        }
      },
      [meetingId, meeting?.title, createShareLink, readActiveLink]
    );

    /** The live link in whatever mode it is; a private one when there's none. */
    const ensureLinkUrl = useCallback(async (): Promise<string> => {
      const active = await readActiveLink();
      if (active?.shareUrl) return active.shareUrl;
      return createLinkUrl("private");
    }, [readActiveLink, createLinkUrl]);

    const handleCopyPrivateLink = useCallback(async () => {
      try {
        const url = await ensureLinkUrl();
        await window.collabute.clipboard.writeText(url);
        setIsLinkCopied(true);
        setTimeout(() => setIsLinkCopied(false), 2000);
      } catch {
        setIsShareOpen(true);
      }
    }, [ensureLinkUrl]);

    // Show spinner when: no data and loading, OR we have partial data (no brief) and are fetching full detail
    const hasPartialData =
      meeting && !("brief" in meeting) && isMeetingFetching;
    if ((isMeetingLoading || hasPartialData) && !isLiveRecording) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <HugeiconsIcon
            icon={LinerIcon}
            className="w-6 h-6 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
            {t("Loading…")}
          </p>
        </div>
      );
    }

    // Live recording: show skeleton shell while meeting data loads
    if (isLiveRecording && !meeting) {
      return (
        <MeetingDetailSkeleton
          liveSegments={liveSegments}
          selfName={userName?.split(" ")[0] ?? undefined}
          title={recording?.meetingName}
          connectionPhase={
            recording?.status === "starting" ? "connecting" : "live"
          }
        />
      );
    }

    if (!meeting) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <p className="text-muted-foreground">{t("Meeting not found")}</p>
        </div>
      );
    }

    const viewerAccess =
      meeting.viewerAccess ?? createDefaultMeetingViewerAccess();
    const activeUpcomingContext =
      upcomingContext?.meetingId === meetingId ? upcomingContext : null;

    const hasTranscript = Boolean(transcript && transcript.fullText);
    const hasImmediateResult = hasImmediateMeetingResult({
      hasPersistedTranscript: hasTranscript,
      liveSegmentCount: liveSegments.length,
    });
    const hasReadyBrief = Boolean(
      displayBrief && displayBrief !== t("Summary generation failed.")
    );
    const overviewPresentationInput: MeetingOverviewPresentationInput = {
      status: meeting.status,
      hasBrief: hasReadyBrief,
      isOverviewStreaming,
      isRegenerating,
      hasImmediateResult,
      processingStartedAt: meeting.actualEnd,
    };
    // Read by the processing clock above to decide whether a tick needs a render.
    overviewPresentationInputRef.current = overviewPresentationInput;
    const overviewPresentation = resolveMeetingOverviewPresentation({
      ...overviewPresentationInput,
      now: overviewNowRef.current,
    });
    const meetingStartAt =
      meeting.actualStart ??
      meeting.scheduledStart ??
      activeUpcomingContext?.startTime ??
      null;
    const meetingEndAt =
      meeting.actualEnd ?? activeUpcomingContext?.endTime ?? null;
    const showTrail = hasTrail(trail);
    const meetingDate = meetingStartAt ? new Date(meetingStartAt) : null;
    const formattedDate = meetingDate
      ? new Intl.DateTimeFormat(getIntlLocale(), {
          weekday: "short",
          month: "short",
          day: "numeric",
        }).format(meetingDate)
      : null;
    const formattedTime = meetingDate
      ? new Intl.DateTimeFormat(getIntlLocale(), {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).format(meetingDate)
      : null;

    // Calculate duration
    const getDuration = () => {
      if (!meetingStartAt || !meetingEndAt) return null;
      const start = new Date(meetingStartAt);
      const end = new Date(meetingEndAt);
      const diffMs = end.getTime() - start.getTime();
      const diffMins = Math.round(diffMs / 60000);
      if (diffMins < 60) return t("{minutes}m", { minutes: diffMins });
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      return mins > 0
        ? t("{hours}h {minutes}m", { hours, minutes: mins })
        : t("{hours}h", { hours });
    };

    const duration = getDuration();
    const { participantCount, participantsPreview: headerParticipantPreview } =
      buildMeetingHeaderParticipants({
        meetingParticipants: participantPreview,
        meetingParticipantCount: Math.max(
          (meeting.participants ?? []).length,
          meeting.participantCount ?? 0
        ),
        upcomingParticipants: activeUpcomingContext?.participantsPreview,
        upcomingParticipantCount: activeUpcomingContext?.participantCount,
      });
    const upcomingMeetingUrl =
      activeUpcomingContext?.meetingUrl?.trim() || null;
    const showJoinButton = shouldShowUpcomingJoinAction(activeUpcomingContext);
    const handleJoinMeeting = () => {
      if (!upcomingMeetingUrl) return;
      void window.collabute.shell.openExternal(upcomingMeetingUrl);
      onStartRecording?.({
        title: meeting.title?.trim() || undefined,
        calendarEventId: activeUpcomingContext?.calendarEventId,
        meetingUrl: upcomingMeetingUrl,
        calendarAttendees: activeUpcomingContext?.calendarAttendees,
      });
    };
    const participantPreviewByEmail = new Map(
      participantPreview
        .filter((participant) => participant.email?.trim())
        .map((participant) => [
          participant.email!.trim().toLowerCase(),
          participant,
        ])
    );
    const participantLabelsById = new Map(
      (meeting.participants ?? [])
        .filter((participant) => participant.matchedUserId)
        .map((participant) => [
          participant.matchedUserId as string,
          getParticipantPreviewDisplayName(
            participantPreviewByEmail.get(
              participant.email?.trim().toLowerCase() ?? ""
            ) ?? {
              displayName: participant.displayName,
              email: participant.email,
            }
          ),
        ])
    );
    const unmatchedExternalParticipant =
      (meeting.participants ?? []).length === 2
        ? (meeting.participants ?? []).find(
            (participant) => !participant.matchedUserId
          )
        : null;
    const previewOnlyExternalParticipant =
      !unmatchedExternalParticipant &&
      participantPreview.length === 2 &&
      (meeting.participants ?? []).length === 1
        ? (participantPreview.find(
            (preview) =>
              preview.email?.trim().toLowerCase() !==
              (meeting.participants?.[0]?.email?.trim().toLowerCase() ?? "")
          ) ?? null)
        : null;
    const externalCounterpartLabel = unmatchedExternalParticipant
      ? resolveParticipantEmailLabel({
          email: unmatchedExternalParticipant.email,
          participantPreviewByEmail,
          fallbackDisplayName: unmatchedExternalParticipant.displayName,
        })
      : previewOnlyExternalParticipant
        ? getParticipantPreviewDisplayName(previewOnlyExternalParticipant, 2)
        : null;
    const isUpcomingMeeting = meeting.status === "SCHEDULED";
    const hasTranscriptOrProcessing =
      hasTranscript ||
      isLiveRecording ||
      meeting.status === "PROCESSING" ||
      meeting.status === "TRANSCRIPT_READY";
    const showAiTab = isUpcomingMeeting || hasTranscriptOrProcessing;
    const panelHeightClass = "h-[calc(100vh-280px)]";
    const prepSlot = (
      <>
        <MeetingBookingSlot
          calendarEventId={activeUpcomingContext?.calendarEventId ?? null}
        />
        <MeetingPrepSlot
          key={meetingId}
          meetingId={meetingId}
          calendarEventId={activeUpcomingContext?.calendarEventId ?? null}
          startAt={meetingStartAt}
          isUpcoming={isUpcomingMeeting}
          onAsk={handleAskAgent}
          onOpenSource={
            onViewMeeting
              ? (sourceMeetingId) => onViewMeeting(sourceMeetingId)
              : undefined
          }
        />
      </>
    );
    const transcriptDisplayStats = hasTranscriptOrProcessing
      ? getTranscriptDisplayStats({
          transcript,
          liveSegments:
            isLiveRecording || liveSegments.length > 0
              ? liveSegments
              : undefined,
          selfName: userName?.split(" ")[0] ?? undefined,
          meetingStartAt,
          participantLabelsById,
          externalCounterpartLabel,
        })
      : null;

    const transcriptPanel = (
      <div className="relative overflow-hidden h-[calc(100vh-320px)]">
        {isLiveRecording && !followingLive ? (
          <button
            type="button"
            onClick={jumpToLatestLine}
            className="absolute bottom-16 left-1/2 z-10 -translate-x-1/2 rounded-full border border-border bg-background/95 px-3 py-1 text-xs text-foreground shadow-sm transition-colors hover:bg-muted"
          >
            {t("Jump to latest")}
          </button>
        ) : null}
        <div
          ref={liveTranscriptScrollRef}
          onScroll={isLiveRecording ? handleLiveTranscriptScroll : undefined}
          className={cn("overflow-y-auto h-full", isLiveRecording && "pb-14")}
        >
          <div className="w-full min-w-0">
            {isLiveRecording ? (
              <LiveTranscriptContent
                segments={liveSegments}
                selfName={userName?.split(" ")[0] ?? undefined}
                mode={meeting.mode}
                meetingStartAt={meetingStartAt}
                connectionPhase={
                  recording?.status === "starting" ? "connecting" : "live"
                }
              />
            ) : transcript ? (
              <TranscriptContent
                transcript={transcript}
                meetingId={meetingId}
                mode={meeting.mode}
                participantLabelsById={participantLabelsById}
                selfName={userName?.split(" ")[0] ?? undefined}
                externalCounterpartLabel={externalCounterpartLabel}
                meetingStartAt={meetingStartAt}
                transcriptFocus={activeTranscriptFocus}
                onAskAI={(prompt) => void handleSend(prompt)}
              />
            ) : liveSegments.length > 0 ? (
              <LiveTranscriptContent
                segments={liveSegments}
                selfName={userName?.split(" ")[0] ?? undefined}
                mode={meeting.mode}
                meetingStartAt={meetingStartAt}
              />
            ) : meeting.status === "PROCESSING" ||
              meeting.status === "TRANSCRIPT_READY" ||
              isTranscriptLoading ? (
              <ProcessingSkeleton message={t("Transcript is loading")} />
            ) : (
              <EmptyState
                description={t("Transcript not available yet.")}
                variant="minimal"
              />
            )}
          </div>
        </div>
        {isLiveRecording && (
          <div className="pointer-events-none absolute bottom-0 inset-x-0 h-24 bg-gradient-to-t from-background to-transparent" />
        )}
      </div>
    );
    const isSharedViewer = viewerAccess.kind !== "participant";
    const sharedByLabel = isSharedViewer
      ? formatMeetingUserLabel(viewerAccess.sharedBy)
      : null;
    const participantUserIds = new Set(
      (meeting.participants ?? [])
        .map((participant) => participant.matchedUserId)
        .filter((value): value is string => Boolean(value))
    );
    const participantEmailsSet = new Set(
      (meeting.participants ?? [])
        .map((participant) => participant.email?.trim().toLowerCase())
        .filter((value): value is string => Boolean(value))
    );
    const eligibleOrgMembers = orgMembers.filter((member) => {
      const normalizedEmail = member.email.trim().toLowerCase();
      return (
        member.userId !== currentUser?.id &&
        normalizedEmail !== currentUser?.email?.trim().toLowerCase() &&
        !participantUserIds.has(member.userId) &&
        !participantEmailsSet.has(normalizedEmail)
      );
    });

    return (
      <div
        className={cn(
          MEETING_DETAIL_VIEWPORT_CLASS,
          isLiveRecording && "motion-safe:animate-live-meeting-enter"
        )}
      >
        <div className={MEETING_DETAIL_PANEL_CLASS}>
          {/* Scrollable content */}
          <div ref={contentRef} className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-6 py-9 md:px-10 xl:px-[60px] xl:py-11">
              <div className={MEETING_DETAIL_CONTENT_CLASS}>
                {/* Header: title + metadata + actions */}
                <header>
                  {prefilledShareMessage && viewerAccess.canShare && (
                    <div className="mb-3 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-foreground">
                          {t("Recap draft is ready. Share it now to Slack.")}
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsShareOpen(true)}
                          className="text-xs font-medium text-accent hover:text-accent/80"
                        >
                          {t("Share recap now")}
                        </button>
                      </div>
                    </div>
                  )}
                  {/* Title row */}
                  <div className="flex items-start justify-between gap-6">
                    <div className="min-w-0 flex-1">
                      <h1
                        dir="auto"
                        className="font-display line-clamp-2 min-w-0 max-w-[48rem] text-[34px] leading-[1.06] tracking-[-0.028em] text-foreground xl:text-[40px]"
                        style={{ textWrap: "balance" }}
                      >
                        {meeting.title ?? t("Untitled meeting")}
                      </h1>
                      {meeting.mode === "MEETING_ROOM" && (
                        <span
                          className="mt-3 inline-flex h-6 shrink-0 items-center rounded-full border border-border px-2.5 text-caption font-medium text-muted-foreground"
                          title={t(
                            "Recorded in a room on one device. Voices are labeled Speaker 1, Speaker 2, and named when people introduce themselves."
                          )}
                        >
                          {t("Meeting Room")}
                        </span>
                      )}
                      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <MeetingDetailTabInlineMeta
                          formattedDate={formattedDate}
                          formattedTime={formattedTime}
                          duration={duration}
                          participantCount={participantCount}
                          participantPreview={headerParticipantPreview}
                          showJoinButton={showJoinButton}
                          onJoinMeeting={handleJoinMeeting}
                          transcriptStats={transcriptDisplayStats}
                        />
                      </div>

                      {(meeting.qualityScore || sharedByLabel) && (
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                          {meeting.qualityScore && (
                            <MeetingQualityIndicator
                              score={meeting.qualityScore}
                            />
                          )}
                          {sharedByLabel && (
                            <span className="inline-flex items-center gap-1.5 text-lavender">
                              <span
                                className="size-1.5 rounded-full bg-lavender"
                                aria-hidden="true"
                              />
                              {t("Shared by {name}", { name: sharedByLabel })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 shrink-0">
                      {(displayBrief || prefilledShareMessage) &&
                        viewerAccess.canShare && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => setIsShareOpen(true)}
                            >
                              {t("Share")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void handleCopyPrivateLink()}
                              aria-label={
                                isLinkCopied ? t("Link copied") : t("Copy link")
                              }
                              title={
                                isLinkCopied ? t("Link copied") : t("Copy link")
                              }
                              className={cn(
                                "size-8 rounded-full border border-border text-muted-foreground hover:border-foreground/25 hover:bg-foreground/[0.03] hover:text-foreground",
                                isLinkCopied && "text-[var(--tone-mint)]"
                              )}
                            >
                              <HugeiconsIcon
                                icon={
                                  isLinkCopied
                                    ? CheckmarkCircle01Icon
                                    : Link02Icon
                                }
                              />
                            </Button>
                            <MeetingRecapComposer
                              key={meetingId}
                              open={isShareOpen}
                              onOpenChange={setIsShareOpen}
                              meetingTitle={
                                meeting.title ?? t("Untitled meeting")
                              }
                              defaultDraft={buildDefaultRecapDraft({
                                title: meeting.title ?? t("Untitled meeting"),
                                brief: displayBrief,
                                prefilledMessage: prefilledShareMessage,
                              })}
                              attendees={slackShareRecipients}
                              attendeeMatchError={
                                slackParticipantMatchError?.message ?? null
                              }
                              currentUserEmail={currentUser?.email ?? null}
                              currentUserName={currentUser?.name ?? null}
                              organizationMembers={eligibleOrgMembers}
                              internalShares={internalShares}
                              internalShareFeedback={internalShareFeedback}
                              sentHistory={(trail?.meetingSteps ?? []).filter(
                                (step): step is MeetingTrailMessageStep =>
                                  step.type === "message"
                              )}
                              isInternalShareBusy={
                                isCreatingInternalShares ||
                                isRevokingInternalShare
                              }
                              onSendSlack={handleSendRecapToSlack}
                              onSendEmail={handleSendRecapEmail}
                              onOpenGmailDraft={handleSendRecapByEmail}
                              onShareWithMembers={handleCreateDirectShares}
                              onShareWithOrganization={
                                handleCreateOrganizationShare
                              }
                              onRevokeInternalShare={handleRevokeShare}
                              onCreateLink={createLinkUrl}
                              onEnsureLink={ensureLinkUrl}
                              activeLink={activeShareLink ?? null}
                            />
                          </>
                        )}
                      <button
                        ref={folderButtonRef}
                        type="button"
                        onClick={() => setShowFolderPicker(true)}
                        aria-label={
                          isInFolder && firstFolder
                            ? t("Folder: {name}", { name: firstFolder.name })
                            : t("Add to folder")
                        }
                        aria-haspopup="listbox"
                        className={cn(
                          "inline-flex h-8 items-center rounded-full border border-border",
                          "transition-colors duration-[var(--motion-fast)] hover:border-foreground/25 hover:bg-foreground/[0.03]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                          isInFolder
                            ? "max-w-44 gap-1.5 px-3 text-xs font-medium text-muted-foreground"
                            : "w-8 justify-center text-muted-foreground hover:text-foreground"
                        )}
                        style={
                          isInFolder && firstFolder
                            ? { color: firstFolder.color }
                            : undefined
                        }
                      >
                        {isInFolder ? (
                          <FolderIcon className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <FolderIconOutline className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {isInFolder && firstFolder && (
                          <span dir="auto" className="truncate">
                            {firstFolder.name}
                          </span>
                        )}
                      </button>
                      {viewerAccess.canDelete && !isLiveRecording && (
                        <button
                          type="button"
                          onClick={() => setShowDeleteDialog(true)}
                          aria-label={t("Delete meeting")}
                          title={t("Delete meeting")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
                        >
                          <HugeiconsIcon
                            icon={Delete02Icon}
                            className="h-3.5 w-3.5"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                </header>

                {/* Folder picker popover */}
                <FolderPicker
                  folders={folders}
                  selectedFolderIds={meetingFolderIds}
                  onToggleFolder={handleToggleFolder}
                  onCreateFolder={() => setShowCreateFolderModal(true)}
                  isOpen={showFolderPicker}
                  onClose={() => setShowFolderPicker(false)}
                  anchorRef={folderButtonRef}
                />

                <FolderModal
                  isOpen={showCreateFolderModal}
                  onClose={() => setShowCreateFolderModal(false)}
                  onCreated={(folder) => handleToggleFolder(folder.id, true)}
                />

                <DeleteMeetingDialog
                  meetingId={meetingId}
                  meetingTitle={meeting.title}
                  open={showDeleteDialog}
                  onOpenChange={setShowDeleteDialog}
                  onDeleted={onDeleted}
                />

                {/* Section navigation occupies its own row below the meeting header. */}
                <div className="mb-9 mt-8">
                  <div className="min-w-0">
                    <Tabs
                      tabs={[
                        ...(!isUpcomingMeeting
                          ? [
                              {
                                id: "overview" as const,
                                label: t("Overview"),
                              },
                            ]
                          : []),
                        {
                          id: "notes" as const,
                          label: t("Notes"),
                        },
                        ...(showAiTab
                          ? [
                              {
                                id: "ai" as const,
                                label: t("Chat"),
                              },
                            ]
                          : []),
                        ...(hasTranscriptOrProcessing
                          ? [
                              {
                                id: "transcript" as const,
                                label: t("Transcript"),
                              },
                            ]
                          : []),
                      ]}
                      activeTab={activeTab}
                      onChange={(requestedTabId) => {
                        const nextState = handleMeetingDetailTabChange(
                          {
                            activeTab,
                            splitNotesTranscript,
                          },
                          requestedTabId
                        );

                        if (
                          nextState.activeTab === "transcript" &&
                          activeTab !== "transcript"
                        ) {
                          trackEvent("Transcript_Viewed", {
                            meetingId,
                            contextType: "meeting",
                          });
                        }

                        if (
                          nextState.splitNotesTranscript !==
                          splitNotesTranscript
                        ) {
                          splitNotesTranscriptRef.current =
                            nextState.splitNotesTranscript;
                          setSplitNotesTranscript(
                            nextState.splitNotesTranscript
                          );
                          void persistSplitPreference(
                            nextState.splitNotesTranscript
                          );
                          trackEvent(
                            nextState.splitNotesTranscript
                              ? MEETING_DETAIL_EVENTS.SPLIT_TOGGLED_ON
                              : MEETING_DETAIL_EVENTS.SPLIT_TOGGLED_OFF,
                            {
                              meetingId,
                              contextType: "meeting",
                            }
                          );
                        }

                        setActiveTab(nextState.activeTab);
                      }}
                      ariaLabel={t("Meeting sections")}
                      className="w-max [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      variant="pill"
                      showTrack={false}
                    />
                  </div>

                  {/* Processing progress bar */}
                  {meeting.status === "PROCESSING" && (
                    <div className="mt-4 h-px w-full overflow-hidden rounded-full bg-border">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-transparent via-accent to-transparent"
                        initial={{ x: isRtl() ? "100%" : "-100%" }}
                        animate={{ x: isRtl() ? "-100%" : "100%" }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        style={{ width: "40%" }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Main content - Tab panels */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.main
                  key={sectionKey}
                  role="tabpanel"
                  className="space-y-5"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  {splitNotesTranscript ? (
                    <div className={MEETING_DETAIL_SHELL_CLASS}>
                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(22rem,1fr)] 2xl:grid-cols-[minmax(0,1.5fr)_minmax(24rem,1fr)]">
                        <MeetingNotesColumn
                          meetingId={meetingId}
                          prepSlot={prepSlot}
                          className={panelHeightClass}
                          onFirstEdit={handleFirstNoteEdit}
                          showTitle
                        />
                        <div className={MEETING_DETAIL_CONTENT_CLASS}>
                          {transcriptPanel}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {activeTab === "overview" && (
                        <div
                          className={cn(
                            showTrail &&
                              "xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)] xl:gap-10"
                          )}
                        >
                          <div className="min-w-0 space-y-5">
                            <div className={MEETING_DETAIL_READING_CLASS}>
                              <h2 className="text-eyebrow mb-4">
                                {t("The short version")}
                              </h2>
                              <MeetingPrepGoalRecap
                                meetingId={meetingId}
                                calendarEventId={
                                  activeUpcomingContext?.calendarEventId ?? null
                                }
                                onAskOutcome={(prompt) =>
                                  void handleSend(prompt)
                                }
                                className="mb-5"
                              />
                              {overviewPresentation === "streaming-brief" &&
                              displayBrief ? (
                                <>
                                  <article dir="auto" className="meeting-brief">
                                    <Streamdown
                                      mode="streaming"
                                      plugins={{ code }}
                                      linkSafety={STREAMDOWN_LINK_SAFETY}
                                    >
                                      {displayBrief}
                                    </Streamdown>
                                  </article>
                                </>
                              ) : overviewPresentation === "brief-spinner" ? (
                                <ProcessingSkeleton
                                  message={t("Generating meeting brief…")}
                                  variant="centered"
                                />
                              ) : overviewPresentation ===
                                "transcript-while-brief-pending" ? (
                                <div className="space-y-4">
                                  <p
                                    className="text-sm text-muted-foreground"
                                    aria-live="polite"
                                  >
                                    {t("Generating meeting brief…")}
                                  </p>
                                  {transcript ? (
                                    <TranscriptContent
                                      transcript={transcript}
                                      meetingId={meetingId}
                                      mode={meeting.mode}
                                      participantLabelsById={
                                        participantLabelsById
                                      }
                                      selfName={
                                        userName?.split(" ")[0] ?? undefined
                                      }
                                      externalCounterpartLabel={
                                        externalCounterpartLabel
                                      }
                                      meetingStartAt={meetingStartAt}
                                      transcriptFocus={activeTranscriptFocus}
                                      onAskAI={(prompt) =>
                                        void handleSend(prompt)
                                      }
                                    />
                                  ) : (
                                    <LiveTranscriptContent
                                      segments={liveSegments}
                                      selfName={
                                        userName?.split(" ")[0] ?? undefined
                                      }
                                      mode={meeting.mode}
                                      meetingStartAt={meetingStartAt}
                                    />
                                  )}
                                </div>
                              ) : overviewPresentation === "brief-retry" ? (
                                viewerAccess.canRegenerateSummary ? (
                                  <FailedState
                                    onRetry={handleRegenerateSummary}
                                  />
                                ) : (
                                  <EmptyState
                                    description={t(
                                      "Summary is taking longer than expected."
                                    )}
                                    variant="minimal"
                                  />
                                )
                              ) : isRegenerating ? (
                                <ProcessingSkeleton
                                  message={t("Regenerating summary…")}
                                  variant="centered"
                                />
                              ) : overviewError ? (
                                <EmptyState
                                  description={overviewError}
                                  variant="minimal"
                                />
                              ) : displayBrief ===
                                t("Summary generation failed.") ? (
                                viewerAccess.canRegenerateSummary ? (
                                  <FailedState
                                    onRetry={handleRegenerateSummary}
                                  />
                                ) : (
                                  <EmptyState
                                    description={t(
                                      "Summary generation failed."
                                    )}
                                    variant="minimal"
                                  />
                                )
                              ) : displayBrief ? (
                                <>
                                  <article dir="auto" className="meeting-brief">
                                    <Streamdown
                                      mode={
                                        isOverviewStreaming
                                          ? "streaming"
                                          : "static"
                                      }
                                      plugins={{ code }}
                                      linkSafety={STREAMDOWN_LINK_SAFETY}
                                    >
                                      {displayBrief}
                                    </Streamdown>
                                  </article>

                                  {connections.length > 0 && (
                                    <div className="pt-2">
                                      <ConnectionPill
                                        connections={connections}
                                        onNavigate={(_id, _type) => {}}
                                      />
                                    </div>
                                  )}
                                </>
                              ) : (
                                <EmptyState
                                  description={
                                    hasTranscript
                                      ? t("Brief will be generated shortly…")
                                      : t(
                                          "No brief available for this meeting."
                                        )
                                  }
                                  variant="minimal"
                                />
                              )}
                            </div>

                            <div className={MEETING_DETAIL_CONTENT_CLASS}>
                              <MeetingSmartActions
                                meetingId={meetingId}
                                onViewTranscriptFocus={
                                  handleViewActionInTranscript
                                }
                                onAskAI={(prompt) => void handleSend(prompt)}
                              />
                              {hasTranscriptOrProcessing ? (
                                <div className="pt-4">
                                  <MeetingRoutineOffer
                                    meetingId={meetingId}
                                    meetingTitle={meeting.title}
                                  />
                                </div>
                              ) : null}
                            </div>
                          </div>
                          {showTrail ? (
                            <aside className="mt-10 max-w-[46rem] xl:sticky xl:top-6 xl:mt-0 xl:max-w-none xl:self-start">
                              <MeetingTrail
                                trail={trail}
                                meetingStartAt={meetingStartAt}
                                onViewMoment={handleViewTrailMoment}
                                onViewTask={onViewTask}
                              />
                            </aside>
                          ) : null}
                        </div>
                      )}

                      {activeTab === "notes" && (
                        <div className={MEETING_DETAIL_CONTENT_CLASS}>
                          <MeetingNotesColumn
                            meetingId={meetingId}
                            prepSlot={prepSlot}
                            className={panelHeightClass}
                            onFirstEdit={handleFirstNoteEdit}
                          />
                        </div>
                      )}

                      {activeTab === "ai" && (
                        <div className={MEETING_DETAIL_CONTENT_CLASS}>
                          <div
                            className={cn(
                              "relative overflow-hidden",
                              panelHeightClass
                            )}
                          >
                            <div
                              ref={aiChatScrollRef}
                              onScroll={handleAiChatScroll}
                              className="overflow-y-auto h-full px-1"
                            >
                              {chatMessages.length > 0 ? (
                                <ChatMessagesList
                                  messages={chatMessages}
                                  currentUserName={currentUserName}
                                  onSuggestionApprove={onSuggestionApprove}
                                  onSuggestionModify={onSuggestionModify}
                                  onSuggestionReject={onSuggestionReject}
                                  onViewMeeting={handleViewMeetingFromArtifact}
                                  onConfirmAction={handleConfirmAction}
                                  onConnectIntegration={
                                    handleConnectIntegrationFromChat
                                  }
                                  onSkipConnect={handleSkipConnectFromChat}
                                  onRetryFailed={handleRetryFailed}
                                  onSendFollowUp={handleSendFollowUp}
                                />
                              ) : (
                                <div className="py-10 text-center">
                                  <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
                                    {t("Ask about")}{" "}
                                    <em className="font-light">
                                      {t("this meeting.")}
                                    </em>
                                  </p>
                                  <p className="mt-2 text-small text-muted-foreground">
                                    {t(
                                      "Answers come from what was actually said."
                                    )}
                                  </p>
                                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                                    {[
                                      t("What were the main decisions?"),
                                      t("Summarize the action items"),
                                      t("Key takeaways"),
                                    ].map((suggestion) => (
                                      <button
                                        key={suggestion}
                                        type="button"
                                        onClick={() => handleSend(suggestion)}
                                        className="h-8 rounded-full border border-border px-3.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/25 hover:bg-foreground/[0.03]"
                                      >
                                        {suggestion}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === "transcript" && (
                        <div className={MEETING_DETAIL_CONTENT_CLASS}>
                          {transcriptPanel}
                        </div>
                      )}
                    </>
                  )}
                </motion.main>
              </AnimatePresence>
            </div>
          </div>

          {/* Universal input - sticky at bottom */}
          <footer className="shrink-0 min-h-[72px]">
            <EnhancedChatInput
              className={cn(MEETING_DETAIL_CONTENT_CLASS, "min-h-[72px]")}
              isLoading={isChatLoading}
              onSend={handleSend}
              onStopGenerating={stopMeetingChat}
              messageQueue={meetingMessageQueue}
              recording={isLiveRecording ? recording : undefined}
              onStartRecording={isLiveRecording ? onStartRecording : undefined}
              onStopRecording={isLiveRecording ? onStopRecording : undefined}
              contextType="meeting"
              meetingId={meetingId}
              showRecording={isLiveRecording}
              showAttachments
              showCommands
              showSuggestions={false}
              showSpeechInput
              showFooterHints={false}
              placeholder={t("Ask about this meeting…")}
              prefillMessage={askQuote.text}
              prefillNonce={askQuote.nonce}
              topContent={
                activeTab === "ai" ? (
                  meetingPendingActions.length > 0 ? (
                    <ChatPendingBar actions={meetingPendingActions} />
                  ) : (
                    <FollowUpChips
                      suggestions={meetingFollowUpSuggestions}
                      onSelect={handleMeetingFollowUp}
                    />
                  )
                ) : null
              }
            />
          </footer>
        </div>
      </div>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.meetingId === nextProps.meetingId &&
      prevProps.openChat === nextProps.openChat &&
      prevProps.onOpenChatConsumed === nextProps.onOpenChatConsumed &&
      prevProps.upcomingContext === nextProps.upcomingContext &&
      prevProps.isLiveRecording === nextProps.isLiveRecording &&
      prevProps.userName === nextProps.userName &&
      prevProps.recording === nextProps.recording &&
      prevProps.onStartRecording === nextProps.onStartRecording &&
      prevProps.onStopRecording === nextProps.onStopRecording &&
      prevProps.onConnectIntegration === nextProps.onConnectIntegration
    );
  }
);

// Helper components

/** Skeleton mimicking a brief/transcript layout while processing */
function ProcessingSkeleton({
  message,
  variant = "default",
}: {
  message: string;
  variant?: "default" | "centered";
}) {
  if (variant === "centered") {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[320px] gap-4"
        aria-busy="true"
      >
        <HugeiconsIcon
          icon={LinerIcon}
          className="w-8 h-8 animate-spin text-primary/70"
          aria-hidden="true"
        />
        <p className="text-base text-muted-foreground" aria-live="polite">
          {message}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-2" aria-busy="true">
      {/* Heading block */}
      <div className="space-y-3">
        <div className="h-4.5 w-2/5 bg-muted/50 rounded-md animate-pulse" />
        <div className="space-y-2.5">
          <div
            className="h-3 w-full bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "150ms" }}
          />
          <div
            className="h-3 w-11/12 bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "300ms" }}
          />
          <div
            className="h-3 w-4/5 bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "450ms" }}
          />
        </div>
      </div>

      {/* Second paragraph block */}
      <div className="space-y-3">
        <div
          className="h-4.5 w-1/3 bg-muted/50 rounded-md animate-pulse"
          style={{ animationDelay: "200ms" }}
        />
        <div className="space-y-2.5">
          <div
            className="h-3 w-full bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "350ms" }}
          />
          <div
            className="h-3 w-10/12 bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "500ms" }}
          />
          <div
            className="h-3 w-3/4 bg-muted/30 rounded animate-pulse"
            style={{ animationDelay: "650ms" }}
          />
        </div>
      </div>

      {/* List items block */}
      <div className="space-y-3">
        <div
          className="h-4.5 w-2/5 bg-muted/50 rounded-md animate-pulse"
          style={{ animationDelay: "400ms" }}
        />
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2.5">
              <div
                className="h-1.5 w-1.5 rounded-full bg-muted/40 shrink-0 animate-pulse"
                style={{ animationDelay: `${600 + i * 150}ms` }}
              />
              <div
                className={cn(
                  "h-3 bg-muted/30 rounded animate-pulse",
                  i === 0 ? "w-3/4" : i === 1 ? "w-2/3" : "w-1/2"
                )}
                style={{ animationDelay: `${600 + i * 150}ms` }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Processing message */}
      <div className="flex items-center justify-center gap-2.5 pt-2">
        <HugeiconsIcon
          icon={LinerIcon}
          className="w-4 h-4 animate-spin text-muted-foreground/60"
          aria-hidden="true"
        />
        <p className="text-xs text-muted-foreground/60" aria-live="polite">
          {message}
        </p>
      </div>
    </div>
  );
}

function FailedState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center py-8 gap-3">
      <p className="text-muted-foreground text-sm">
        {t("Summary generation failed.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={cn(
          "inline-flex items-center gap-2 px-3 py-1.5 rounded-md",
          "text-sm text-foreground",
          "bg-muted hover:bg-muted/80",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-sand)]/50"
        )}
      >
        <HugeiconsIcon
          icon={Refresh01Icon}
          weight="fill"
          className="w-3.5 h-3.5"
          aria-hidden="true"
        />
        {t("Regenerate Summary")}
      </button>
    </div>
  );
}

/** Skeleton shell shown during live recording while meeting data loads */
function MeetingDetailSkeleton({
  liveSegments,
  selfName,
  title,
  connectionPhase = "live",
}: {
  liveSegments: TranscriptSegment[];
  selfName?: string;
  title?: string | null;
  connectionPhase?: "connecting" | "live";
}) {
  return (
    <div
      className={cn(
        MEETING_DETAIL_VIEWPORT_CLASS,
        "motion-safe:animate-live-meeting-enter"
      )}
    >
      <div className={MEETING_DETAIL_PANEL_CLASS}>
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5">
            <div className={MEETING_DETAIL_CONTENT_CLASS}>
              {/* Header — prefer known title over pulse bars */}
              <header className="mb-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    {title?.trim() ? (
                      <h1
                        dir="auto"
                        className="text-xl font-semibold tracking-tight text-foreground truncate"
                      >
                        {title.trim()}
                      </h1>
                    ) : (
                      <div className="h-6 w-3/4 bg-muted/60 rounded animate-pulse" />
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-3">
                  <div className="h-3.5 w-24 bg-muted/40 rounded animate-pulse" />
                  <div className="h-3.5 w-16 bg-muted/40 rounded animate-pulse" />
                </div>
              </header>

              {/* Tab bar — transcript active */}
              <div className="flex border-b border-border/60 mb-5">
                <div className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px border-transparent text-muted-foreground">
                  <HugeiconsIcon
                    icon={LayoutGridIcon}
                    weight="fill"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                  {t("Overview")}
                </div>
                <div className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px border-primary text-foreground">
                  <HugeiconsIcon
                    icon={File01Icon}
                    weight="fill"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                  {t("Transcript")}
                </div>
              </div>
            </div>

            {/* Transcript area with live content */}
            <main>
              <div className="relative overflow-hidden h-[calc(100vh-320px)]">
                <div className="overflow-y-auto h-full">
                  <LiveTranscriptContent
                    segments={liveSegments}
                    selfName={selfName}
                    connectionPhase={connectionPhase}
                  />
                </div>
                <div className="pointer-events-none absolute bottom-0 inset-x-0 h-24 bg-gradient-to-t from-background to-transparent" />
              </div>
            </main>
          </div>
        </div>

        {/* Placeholder input footer */}
        <footer>
          <div className={cn(MEETING_DETAIL_CONTENT_CLASS, "px-6 py-3")}>
            <div className="h-10 bg-muted/30 rounded-lg border border-border/40 animate-pulse" />
          </div>
        </footer>
      </div>
    </div>
  );
}

function MeetingDetailTabInlineMeta({
  formattedDate,
  formattedTime,
  duration,
  participantCount,
  participantPreview,
  showJoinButton,
  onJoinMeeting,
  transcriptStats,
}: {
  formattedDate?: string | null;
  formattedTime?: string | null;
  duration?: string | null;
  participantCount: number;
  participantPreview: MeetingParticipantPreview[];
  showJoinButton: boolean;
  onJoinMeeting: () => void;
  transcriptStats: TranscriptDisplayStats | null;
}) {
  const stats = [
    transcriptStats?.wordCount != null
      ? transcriptStats.wordCount === 1
        ? t("1 word")
        : t("{count} words", {
            count: formatNumber(transcriptStats.wordCount),
          })
      : null,
    transcriptStats != null && transcriptStats.speakerCount > 0
      ? transcriptStats.speakerCount === 1
        ? t("1 speaker")
        : t("{count} speakers", { count: transcriptStats.speakerCount })
      : null,
    !duration && transcriptStats?.durationSeconds != null
      ? formatTranscriptTimestamp(transcriptStats.durationSeconds)
      : null,
  ].filter(Boolean);
  const when = [formattedDate, formattedTime, duration].filter(Boolean);

  return (
    <>
      {when.length > 0 && (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {when.join(" · ")}
        </span>
      )}

      {participantCount > 0 && (
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          {participantPreview.length > 0 ? (
            <ParticipantAvatarStack
              participants={participantPreview}
              totalCount={participantCount}
              size="sm"
              maxVisible={4}
              variant="library"
            />
          ) : (
            <HugeiconsIcon
              icon={User02Icon}
              weight="fill"
              className="size-3 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>
            {participantCount === 1
              ? t("1 person")
              : t("{count} people", { count: participantCount })}
          </span>
        </span>
      )}

      {stats.length > 0 && (
        <span className="text-xs text-muted-foreground/80">
          {stats.join(" · ")}
        </span>
      )}

      {showJoinButton && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onJoinMeeting}
          className="h-7 shrink-0 gap-1.5 rounded-full border-accent/40 bg-accent/10 px-3 text-xs font-medium text-lavender hover:bg-accent/15 hover:text-lavender"
        >
          <HugeiconsIcon
            icon={SquareArrowUp01Icon}
            weight="bold"
            className="size-3.5"
          />
          <span>{t("Join")}</span>
        </Button>
      )}
    </>
  );
}

function MeetingQualityIndicator({
  score,
}: {
  score: "productive" | "moderate" | "needs-attention";
}) {
  const config = {
    productive: {
      label: t("Productive"),
      color: "text-success",
      dot: "bg-success",
    },
    moderate: {
      label: t("Moderate"),
      color: "text-warning",
      dot: "bg-warning",
    },
    "needs-attention": {
      label: t("Needs attention"),
      color: "text-destructive",
      dot: "bg-destructive",
    },
  }[score];

  return (
    <span className={cn("inline-flex items-center gap-1.5", config.color)}>
      <span
        className={cn("w-1.5 h-1.5 rounded-full", config.dot)}
        aria-hidden="true"
      />
      {config.label}
    </span>
  );
}

// Chat messages list component
function ChatMessagesList({
  messages,
  currentUserName,
  teamMembers = [],
  onSuggestionApprove,
  onSuggestionModify,
  onSuggestionReject,
  onViewMeeting,
  onConfirmAction,
  onConnectIntegration,
  onSkipConnect,
  onRetryFailed,
  onSendFollowUp,
}: {
  messages: ChatMessage[];
  currentUserName: string;
  teamMembers?: LinearTeamMember[];
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionModify?: (
    id: string,
    prompt: string
  ) => Promise<SuggestionModifyResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  onViewMeeting?: (
    meetingId: string,
    transcriptFocus?: TranscriptFocus | null
  ) => void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: ConnectIntegrationOptions
  ) => Promise<void> | void;
  onSkipConnect?: (
    data: ConnectPromptArtifactData,
    artifactId: string
  ) => Promise<void> | void;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
  onSendFollowUp?: (message: string) => void;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-4">
      {messages.map((msg, index) => (
        <MeetingChatRow
          key={msg.id}
          msg={msg}
          index={index}
          isLastMessage={index === messages.length - 1}
          shouldReduceMotion={shouldReduceMotion}
          currentUserName={currentUserName}
          teamMembers={teamMembers}
          onSuggestionApprove={onSuggestionApprove}
          onSuggestionModify={onSuggestionModify}
          onSuggestionReject={onSuggestionReject}
          onViewMeeting={onViewMeeting}
          onConfirmAction={onConfirmAction}
          onConnectIntegration={onConnectIntegration}
          onSkipConnect={onSkipConnect}
          onRetryFailed={onRetryFailed}
          onSendFollowUp={onSendFollowUp}
        />
      ))}
    </div>
  );
}

interface MeetingChatRowProps {
  msg: ChatMessage;
  index: number;
  isLastMessage: boolean;
  shouldReduceMotion: boolean | null;
  currentUserName: string;
  teamMembers?: LinearTeamMember[];
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionModify?: (
    id: string,
    prompt: string
  ) => Promise<SuggestionModifyResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  onViewMeeting?: (
    meetingId: string,
    transcriptFocus?: TranscriptFocus | null
  ) => void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: ConnectIntegrationOptions
  ) => Promise<void> | void;
  onSkipConnect?: (
    data: ConnectPromptArtifactData,
    artifactId: string
  ) => Promise<void> | void;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
  onSendFollowUp?: (message: string) => void;
}

// Memoized per-message row: re-renders only when its own message (or a
// lightweight display prop) changes, so streaming one message doesn't re-parse
// the markdown of every other bubble in the thread.
const MeetingChatRow = memo(
  function MeetingChatRow({
    msg,
    index,
    isLastMessage,
    shouldReduceMotion,
    currentUserName,
    teamMembers = [],
    onSuggestionApprove,
    onSuggestionModify,
    onSuggestionReject,
    onViewMeeting,
    onConfirmAction,
    onConnectIntegration,
    onSkipConnect,
    onRetryFailed,
    onSendFollowUp,
  }: MeetingChatRowProps) {
    const isAssistant = msg.role === "assistant";
    const showDivider = isAssistant && !isLastMessage;
    return (
      <div key={msg.id}>
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.15,
            delay: index * 0.02,
            ease: [0.4, 0, 0.2, 1],
          }}
          className={cn(
            "flex gap-2.5 items-start",
            msg.role === "user" && "flex-row-reverse justify-end"
          )}
        >
          {/* Content block */}
          <div
            className={cn(
              "flex-1 min-w-0",
              msg.role === "user" && "flex flex-col items-end"
            )}
          >
            <span
              className={cn(
                "text-xs font-medium block mb-1 max-w-[200px] truncate",
                msg.role === "user" ? "text-accent/90" : "text-foreground/80",
                msg.role === "user" && "text-end"
              )}
            >
              {msg.role === "user" ? currentUserName : "Collabute"}
            </span>
            {msg.role === "assistant" &&
              msg.retrievalSummary?.fallback.used && (
                <span className="mb-1 inline-flex items-center rounded border border-[var(--tone-sand)]/30 bg-[var(--tone-sand)]/10 px-1.5 py-0.5 text-micro font-medium text-[var(--tone-sand)]">
                  {t("Fallback used")}
                </span>
              )}
            {msg.role === "user" ? (
              <div className="flex w-fit flex-col gap-1">
                {msg.integrationMentions &&
                msg.integrationMentions.length > 0 ? (
                  <IntegrationMentionChipGroup
                    mentions={msg.integrationMentions}
                    className="self-start gap-1"
                    chipClassName="h-6 max-w-[190px]"
                  />
                ) : null}
                <MessageContent from="user" className="self-end">
                  <span dir="auto" className="whitespace-pre-wrap">
                    {msg.content}
                  </span>
                </MessageContent>
              </div>
            ) : (
              <div className="space-y-2">
                <AssistantGeneration
                  message={msg}
                  artifactRendererProps={{
                    onViewMeeting,
                    onSuggestionApprove,
                    onSuggestionModify,
                    onSuggestionReject,
                    teamMembers,
                    onConfirmAction,
                    onConnectIntegration,
                    onSkipConnect,
                    onRetryFailed,
                    onSendFollowUp,
                  }}
                  footer={
                    !msg.isStreaming && !msg.error && msg.content ? (
                      <LlmFeedback traceId={msg.traceId ?? msg.id} />
                    ) : null
                  }
                />
              </div>
            )}
          </div>
        </motion.div>

        {/* Divider between Q+A pairs */}
        {showDivider && (
          <div
            className="my-4 border-t border-dashed border-border/30"
            aria-hidden="true"
          />
        )}
      </div>
    );
  },
  // Callbacks are compared too — parents pass stable useCallback refs, so this
  // stays cheap while never trapping a row on stale handlers.
  (prev, next) =>
    prev.msg === next.msg &&
    prev.index === next.index &&
    prev.isLastMessage === next.isLastMessage &&
    prev.shouldReduceMotion === next.shouldReduceMotion &&
    prev.currentUserName === next.currentUserName &&
    prev.teamMembers === next.teamMembers &&
    prev.onSuggestionApprove === next.onSuggestionApprove &&
    prev.onSuggestionModify === next.onSuggestionModify &&
    prev.onSuggestionReject === next.onSuggestionReject &&
    prev.onViewMeeting === next.onViewMeeting &&
    prev.onConfirmAction === next.onConfirmAction &&
    prev.onConnectIntegration === next.onConnectIntegration &&
    prev.onSkipConnect === next.onSkipConnect &&
    prev.onRetryFailed === next.onRetryFailed &&
    prev.onSendFollowUp === next.onSendFollowUp
);

MeetingChatRow.displayName = "MeetingChatRow";

// Icons - filled (in folder) vs outline (not in folder)
function FolderIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
    </svg>
  );
}

function FolderIconOutline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function _MailIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  );
}

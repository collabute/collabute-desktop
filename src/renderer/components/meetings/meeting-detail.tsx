import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  File01Icon,
  FourSquareIcon,
  Home01Icon,
  Refresh01Icon,
  LinerIcon,
  SquareArrowUp01Icon,
  SparklesIcon,
  PanelRightIcon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState, useCallback, useRef, useMemo, memo } from "react";
import { flushSync } from "react-dom";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { cn } from "../../lib/utils";
import { EmptyState } from "../ui/empty-state";
import { Tabs } from "../ui/tabs";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";
import {
  IntegrationMentionChipGroup,
  type ChatSendOptions,
} from "../chat/integration-mentions";
import {
  ChatActionTray,
  getLatestPendingChatAction,
  shouldSuppressInlineChatActionArtifact,
  type ChatActionSubmission,
} from "../chat/action-tray";
import { FolderPicker } from "../folders";
import { MessageResponse, MessageContent } from "../chat/message";
import { StreamingIndicator } from "../chat/streaming-indicator";
import { ToolTrace } from "../chat/chain-of-thought";
import { LlmFeedback } from "../chat/llm-feedback";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ConnectionPill } from "../memory";
import { MeetingShareCompact } from "./meeting-share-compact";
import { ParticipantAvatarStack } from "./participant-avatar-stack";
import { MeetingNotesPanel } from "./meeting-notes-panel";
import { MeetingTaskSuggestions } from "./meeting-task-suggestions";
import {
  handleMeetingDetailTabChange,
  type MeetingDetailTab,
} from "./meeting-detail-notes-mode";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
  useMeeting,
  useMeetingTranscript,
  useMeetingMessages,
  useMeetingInternalShares,
  useCreateMeetingInternalShares,
  useRevokeMeetingInternalShare,
  useMeetingConnections,
  useSlackParticipantMatch,
  useLinearTeamMembers,
  useLinearStatus,
  useTeamMembers,
} from "../../hooks";
import { useJiraStatus, useJiraTeamMembers } from "../../hooks/use-jira-queries";
import { useCreateShareLink } from "../../hooks/use-share-link";
import type {
  AuthUser,
  QAStreamEvent,
  MeetingConnection,
  RetrievalSummaryPayload,
  MeetingParticipantPreview,
  MeetingTranscriptResponse,
  TranscriptSegment,
  RecordingState,
  RecordingStartOptions,
  LinearTeamMember,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
  MeetingInternalShareEntry,
  MeetingShareReadyPayload,
  SlackShareToRecipientInput,
  MeetingMode,
} from "../../../shared/types";
import { createDefaultMeetingViewerAccess } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { toast } from "../../lib/toast";
import {
  SUMMARY_EVENTS,
  AI_PROCESSING_EVENTS,
  MEETING_DETAIL_EVENTS,
} from "../../lib/analytics/events";
import {
  convertFilesToDataURLs,
  readFileAsText,
  shouldInlineAsText,
} from "../../lib/file-utils";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "../../lib/chat-attachments";
import {
  buildRetrievalConfig,
  isRetrievalContractErrorMessage,
  validateRetrievalConfig,
} from "../../../shared/retrieval-contract";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "../../lib/speaker-colors";
import { ArtifactRenderer } from "../chat/artifacts";
import {
  shouldCreateArtifactForTool,
  shouldHideArtifact,
  shouldRenderInlineArtifactWithTrace,
} from "../../lib/artifact-filter";
import {
  buildFallbackSlackRecipients,
  buildSlackShareParticipantCandidates,
} from "./slack-share-participants";
import {
  confirmChatActionOrThrow,
  patchArtifactsByPendingId,
  runChatConfirmation,
  type ChatConfirmActionResponse,
} from "../../lib/chat-confirmation";
import { serializeBulkRetryPrompt } from "../../lib/linear-task-review";
import { normalizeAssistantToolTrace } from "../../lib/assistant-trace";
import { normalizeConnectPromptResult } from "../../lib/connect-prompt-artifacts";
import { getArtifactType } from "../chat/artifacts/types";
import type {
  Artifact,
  AssistantMessagePart,
  BulkRetryRequest,
  ConnectPromptArtifactData,
  IntegrationMention,
} from "../chat/types";
import { useIntegrationConnectAction } from "../../hooks/use-integration-connect-action";
import {
  buildMeetingHeaderParticipants,
  shouldShowUpcomingJoinAction,
  type UpcomingMeetingContext,
} from "../../lib/upcoming-meeting";
function formatMeetingUserLabel(
  user?: {
    name?: string | null;
    email?: string | null;
  } | null
): string {
  return user?.name?.trim() || user?.email?.trim() || "Someone";
}

function getParticipantPreviewDisplayName(
  participant: Pick<MeetingParticipantPreview, "displayName" | "email">,
  order = 1
): string {
  if (participant.displayName?.trim()) return participant.displayName.trim();
  if (participant.email?.trim()) return participant.email.trim();
  return `Participant ${order}`;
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

export function resolveSavedSpeakerLabel(input: {
  speakerId?: string | null;
  speakerLabel?: string | null;
  participantLabelsById?: Map<string, string>;
  selfName?: string;
  externalCounterpartLabel?: string | null;
}): string {
  const matchedParticipantLabel = input.speakerId
    ? input.participantLabelsById?.get(input.speakerId)
    : null;
  if (matchedParticipantLabel) {
    return matchedParticipantLabel;
  }

  if (input.speakerLabel === "me" && input.selfName) {
    return input.selfName;
  }

  if (
    input.externalCounterpartLabel &&
    input.speakerLabel?.startsWith("them-")
  ) {
    return input.externalCounterpartLabel;
  }

  return input.speakerLabel ?? "Speaker";
}

const STREAM_CHUNK_BATCH_MS = 32;
const MEETING_DETAIL_VIEWPORT_CLASS =
  "flex h-full min-h-0 flex-col bg-background px-3 md:px-4 xl:px-5";
const MEETING_DETAIL_PANEL_CLASS =
  "mx-auto flex h-full min-h-0 w-full max-w-[68rem] xl:max-w-[76rem] 2xl:max-w-[88rem] flex-col";
const MEETING_DETAIL_SHELL_CLASS =
  "mx-auto w-full max-w-[66rem] xl:max-w-[72rem] 2xl:max-w-[84rem]";
const MEETING_DETAIL_CONTENT_CLASS =
  "mx-auto w-full max-w-[62rem] xl:max-w-[68rem] 2xl:max-w-[74rem]";
const MEETING_DETAIL_READING_CLASS =
  "mx-auto w-full max-w-[56rem] xl:max-w-[60rem] 2xl:max-w-[66rem]";

interface MeetingDetailProps {
  meetingId: string;
  upcomingContext?: UpcomingMeetingContext | null;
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
  shareReadyPayload?: MeetingShareReadyPayload | null;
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
  assistantParts?: AssistantMessagePart[];
  traceSteps?: Array<NonNullable<QAStreamEvent["step"]>>;
}

export const MeetingDetail = memo(
  function MeetingDetail({
    meetingId,
    upcomingContext = null,
    isLiveRecording = false,
    userName,
    recording,
    onStartRecording,
    onStopRecording,
    onSuggestionApprove,
    onSuggestionModify,
    onSuggestionReject,
    onConnectIntegration,
    shareReadyPayload,
  }: MeetingDetailProps) {
    // Use cached meeting data with stale-while-revalidate
    const {
      data: meeting,
      isLoading: isMeetingLoading,
      isFetching: isMeetingFetching,
    } = useMeeting(meetingId);
    const { data: transcript, isLoading: isTranscriptLoading } =
      useMeetingTranscript(meetingId);
    const { data: apiMessages = [] } = useMeetingMessages(meetingId);
    const { data: internalShares = [] } = useMeetingInternalShares(meetingId);
    const { data: meetingConnections } = useMeetingConnections(meetingId);
    const { data: linearStatus } = useLinearStatus();
    const { data: jiraStatus } = useJiraStatus();
    const isLinearConnected = linearStatus?.connected ?? false;
    const isJiraConnected = jiraStatus?.connected ?? false;
    const { data: linearMembersRaw = [] } = useLinearTeamMembers(isLinearConnected);
    const { data: jiraMembersRaw = [] } = useJiraTeamMembers(isJiraConnected);
    const linearTeamMembers = [
      ...linearMembersRaw,
      ...jiraMembersRaw.map((m) => ({
        id: m.accountId,
        name: m.displayName,
        email: m.emailAddress ?? "",
        displayName: m.displayName,
        avatarUrl: m.avatarUrls?.["48x48"],
        active: m.active,
        externalId: m.accountId,
      })),
    ];
    const { data: orgMembers = [] } = useTeamMembers();
    const createInternalShares = useCreateMeetingInternalShares(meetingId);
    const revokeInternalShare = useRevokeMeetingInternalShare(meetingId);
    const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
    const currentUserName = userName?.trim() || "User";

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
    const {
      data: slackMatches = [],
      error: slackParticipantMatchError,
    } = useSlackParticipantMatch(
      meetingId,
      participantEmails,
      meetingForSlackShare?.status === "COMPLETED" && participantEmails.length > 0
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
          title: node.title || node.textSnippet || "Untitled",
          date: node.date || meetingConnections.meeting.date || "",
        });
      }

      return items.slice(0, 12);
    }, [meetingConnections]);

    // Local UI state
    const [showFolderPicker, setShowFolderPicker] = useState(false);
    const [activeTab, setActiveTab] = useState<MeetingDetailTab>(
      isLiveRecording ? "transcript" : "overview"
    );
    const [splitNotesTranscript, setSplitNotesTranscript] = useState(false);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [localBrief, setLocalBrief] = useState<string | null>(null);
    const [streamedBrief, setStreamedBrief] = useState<string | null>(null);
    const [isOverviewStreaming, setIsOverviewStreaming] = useState(false);
    const [overviewError, setOverviewError] = useState<string | null>(null);
    const [liveSegments, setLiveSegments] = useState<TranscriptSegment[]>([]);
    const folderButtonRef = useRef<HTMLButtonElement>(null);
    const currentAssistantIdRef = useRef<string | null>(null);
    const currentSessionIdRef = useRef<string | null>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const aiChatScrollRef = useRef<HTMLDivElement>(null);
    const liveTranscriptScrollRef = useRef<HTMLDivElement>(null);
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
      let cancelled = false;

      const loadSplitPreference = async () => {
        try {
          const preferences = await window.collabute.ui.getPreferences();
          if (cancelled) return;
          if (preferences.meetingDetailSplitNotesTranscript) {
            setSplitNotesTranscript(true);
            setActiveTab("notes");
          }
        } catch (error) {
          console.error(
            "[MeetingDetail] Failed to load UI preferences:",
            error
          );
        }
      };

      void loadSplitPreference();

      return () => {
        cancelled = true;
      };
    }, []);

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

    const handleToggleSplitMode = useCallback(() => {
      const next = !splitNotesTranscriptRef.current;
      splitNotesTranscriptRef.current = next;
      setSplitNotesTranscript(next);
      void persistSplitPreference(next);

      if (next) {
        setActiveTab("notes");
        trackEvent(MEETING_DETAIL_EVENTS.SPLIT_TOGGLED_ON, {
          meetingId,
          contextType: "meeting",
        });
      } else {
        trackEvent(MEETING_DETAIL_EVENTS.SPLIT_TOGGLED_OFF, {
          meetingId,
          contextType: "meeting",
        });
      }
    }, [meetingId, persistSplitPreference]);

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

        for (const id of ids) {
          const pendingChunk = pendingAssistantTextRef.current[id];
          if (!pendingChunk) continue;
          delete pendingAssistantTextRef.current[id];
          appendAssistantText(id, pendingChunk);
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
      setLiveSegments([]);
      notesVisibleRef.current = false;
      notesEditTrackedRef.current = false;
    }, [flushPendingAssistantText, meetingId, isLiveRecording]);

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

    // Subscribe to live transcript during active recording
    useEffect(() => {
      if (!isLiveRecording) {
        setLiveSegments([]);
        return;
      }

      const unsubscribe = window.collabute.transcription.onUpdate(
        (segment: TranscriptSegment) => {
          setLiveSegments((prev) => {
            const existingIndex = prev.findIndex((s) => s.id === segment.id);
            if (existingIndex >= 0) {
              const updated = [...prev];
              updated[existingIndex] = segment;
              return updated;
            }
            return [...prev, segment];
          });
        }
      );

      return () => unsubscribe();
    }, [isLiveRecording]);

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

    // Auto-scroll live transcript (only when user is near bottom)
    useEffect(() => {
      if (!liveTranscriptScrollRef.current || !isLiveRecording) return;
      const el = liveTranscriptScrollRef.current;
      const isNearBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < 150;
      if (isNearBottom) {
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        });
      }
    }, [liveSegments, isLiveRecording]);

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
                if (shouldCreateArtifactForTool(event.toolCall.name)) {
                  const newArtifact: Artifact = {
                    id: event.toolCall.id,
                    type: getArtifactType(event.toolCall.name),
                    status: "loading",
                    toolName: event.toolCall.name,
                  };
                  flushSync(() => {
                    setChatMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantId
                          ? {
                              ...msg,
                              artifacts: [
                                ...(msg.artifacts || []),
                                newArtifact,
                              ],
                            }
                          : msg
                      )
                    );
                  });
                }
                appendAssistantPart(assistantId, {
                  id: `part-tool-call-${event.toolCall.id}`,
                  type: "tool_call",
                  toolCallId: event.toolCall.id,
                  toolName: event.toolCall.name,
                });
              }
              break;
            case "tool_result":
              flushPendingAssistantText(assistantId);
              if (event.toolResult) {
                const toolResult = event.toolResult;
                flushSync(() => {
                  setChatMessages((prev) => {
                    const assistantMessage = prev.find(
                      (m) => m.id === assistantId
                    );
                    const existingArtifact = assistantMessage?.artifacts?.find(
                      (a) => a.id === toolResult.id
                    );
                    if (!existingArtifact) return prev;
                    const result = normalizeConnectPromptResult(
                      toolResult.result,
                      {
                        toolName: existingArtifact.toolName,
                        resume: currentResumeContextRef.current
                          ? {
                              message: currentResumeContextRef.current.message,
                              providerContext:
                                currentResumeContextRef.current.options
                                  ?.providerContext,
                            }
                          : undefined,
                      }
                    );
                    const defaultExpanded =
                      typeof result === "object" &&
                      result !== null &&
                      "openByDefault" in result &&
                      (result as { openByDefault?: boolean }).openByDefault ===
                        true;
                    const shouldHide = shouldHideArtifact(
                      existingArtifact.toolName,
                      result
                    );
                    if (shouldHide) {
                      return prev.map((msg) =>
                        msg.id === assistantId
                          ? {
                              ...msg,
                              artifacts: msg.artifacts?.filter(
                                (a) => a.id !== toolResult.id
                              ),
                            }
                          : msg
                      );
                    }
                    return prev.map((msg) =>
                      msg.id === assistantId
                        ? {
                            ...msg,
                            artifacts: msg.artifacts?.map((a) =>
                              a.id === toolResult.id
                                ? {
                                    ...a,
                                    status: "complete" as const,
                                    data: result,
                                    defaultExpanded,
                                    type:
                                      (result?.type as Artifact["type"]) ||
                                      a.type,
                                  }
                                : a
                            ),
                          }
                        : msg
                    );
                  });
                });
                appendAssistantPart(assistantId, (existing) => {
                  const matchingCall = existing.find(
                    (
                      part
                    ): part is Extract<
                      AssistantMessagePart,
                      { type: "tool_call" }
                    > =>
                      part.type === "tool_call" &&
                      part.toolCallId === toolResult.id
                  );
                  const hasToolResult = existing.some(
                    (part) =>
                      part.type === "tool_result" &&
                      part.toolCallId === toolResult.id
                  );
                  if (hasToolResult) return existing;
                  return [
                    ...existing,
                    {
                      id: `part-tool-result-${toolResult.id}`,
                      type: "tool_result",
                      toolCallId: toolResult.id,
                      toolName: matchingCall?.toolName ?? "unknown",
                    },
                  ];
                });
              }
              break;
            case "chunk":
              if (event.content) {
                pendingAssistantTextRef.current[assistantId] = `${
                  pendingAssistantTextRef.current[assistantId] ?? ""
                }${event.content}`;
                schedulePendingAssistantTextFlush();
                // Throttled scroll to bottom during streaming — only if user hasn't scrolled up
                if (
                  autoScrollEnabledRef.current &&
                  !scrollScheduledRef.current
                ) {
                  scrollScheduledRef.current = true;
                  requestAnimationFrame(() => {
                    scrollScheduledRef.current = false;
                    const scrollEl =
                      aiChatScrollRef.current ?? contentRef.current;
                    if (scrollEl) {
                      scrollEl.scrollTo({
                        top: scrollEl.scrollHeight,
                        behavior: "auto",
                      });
                    }
                  });
                }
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
            case "done":
              flushPendingAssistantText(assistantId);
              setChatMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId ? { ...msg, isStreaming: false } : msg
                )
              );
              setIsChatLoading(false);
              currentAssistantIdRef.current = null;
              currentSessionIdRef.current = null;
              break;
            case "error":
              flushPendingAssistantText(assistantId);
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
      schedulePendingAssistantTextFlush,
      upsertTraceStep,
    ]);

    const handleSend = useCallback(
      async (
        message: string,
        attachments?: File[],
        options?: ChatSendOptions
      ) => {
        if (isChatLoading || !meeting) return;

        openAiTab();

        const trimmedMessage = message.trim();
        if (!trimmedMessage && (!attachments || attachments.length === 0)) {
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

        if (!messageForApi.trim()) {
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
        setChatMessages((prev) => [...prev, userMessage, assistantMessage]);
        setIsChatLoading(true);

        const sessionId = currentSessionIdRef.current;

        // Re-enable auto-scroll (user sent message, they want to see the response)
        autoScrollEnabledRef.current = true;

        // Scroll to bottom after tab switch and render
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
          const request = {
            question: messageForApi,
            context: meeting.brief || undefined,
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

          if (!result.success) {
            const errorMessage = result.error ?? "Failed to get response";
            setChatMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessage.id
                  ? { ...msg, isStreaming: false, error: errorMessage }
                  : msg
              )
            );
            if (isRetrievalContractErrorMessage(errorMessage)) {
              toast.error(
                `Retrieval contract validation failed: ${errorMessage}`
              );
            }
            setIsChatLoading(false);
            currentAssistantIdRef.current = null;
            currentSessionIdRef.current = null;
          }
        } catch (err) {
          const rawErrorMessage =
            err instanceof Error ? err.message : "Unknown error";
          const errorMessage = isRetrievalContractErrorMessage(rawErrorMessage)
            ? `Retrieval contract validation failed: ${rawErrorMessage}`
            : rawErrorMessage;
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          if (isRetrievalContractErrorMessage(rawErrorMessage)) {
            toast.error(errorMessage);
          }
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
        }
      },
      [isChatLoading, meeting, meetingId, openAiTab]
    );

    const handleConnectIntegrationFromChat = useCallback(
      async (integrationType: string, data?: ConnectPromptArtifactData) => {
        await runIntegrationConnect({
          provider: integrationType,
          data,
          resume: data?.resume?.message
            ? () =>
                handleSend(data.resume!.message, undefined, {
                  providerContext: data.resume!.providerContext,
                })
            : undefined,
        });
      },
      [handleSend, runIntegrationConnect]
    );

    const withTimeout = useCallback(
      async <T,>(
        promise: Promise<T>,
        ms: number,
        errorMessage: string
      ): Promise<T> => {
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error(errorMessage)), ms);
        });
        try {
          return await Promise.race([promise, timeoutPromise]);
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }
      },
      []
    );
    const activeChatAction = useMemo(
      () => getLatestPendingChatAction(chatMessages),
      [chatMessages]
    );

    const handleSubmitSelection = useCallback(
      async (pendingId: string, optionId: string, optionLabel?: string) => {
        if (isChatLoading || !meeting) {
          throw new Error("Chat is currently busy. Please retry in a moment.");
        }

        openAiTab();

        const userMessage: ChatMessage = {
          id: `user-selection-${Date.now()}`,
          role: "user",
          content: `Selected: ${optionLabel?.trim() || optionId}`,
        };

        const assistantMessage: ChatMessage = {
          id: `assistant-selection-${Date.now()}`,
          traceId: crypto.randomUUID(),
          role: "assistant",
          content: "",
          isStreaming: true,
          assistantParts: [],
          traceSteps: [],
        };

        currentAssistantIdRef.current = assistantMessage.id;
        currentSessionIdRef.current = crypto.randomUUID();
        setChatMessages((prev) => [...prev, userMessage, assistantMessage]);
        setIsChatLoading(true);

        const sessionId = currentSessionIdRef.current;
        const selectionRequest = {
          question: `Selected option: ${optionLabel?.trim() || optionId}`,
          context: meeting.brief || undefined,
          selection: { pendingId, optionId },
          retrieval: buildRetrievalConfig(
            "continue with selection",
            "meeting",
            {
              meetingId,
            }
          ),
        };

        try {
          const result = await withTimeout(
            window.collabute.qa.askQuestion(
              meetingId,
              selectionRequest,
              sessionId
            ),
            15000,
            "Selection timed out. Please retry."
          );

          if (!result.success) {
            const errorMessage = result.error ?? "Failed to apply selection";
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
            throw new Error(errorMessage);
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error
              ? error.message
              : "Failed to apply selection";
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
          throw new Error(errorMessage);
        }
      },
      [isChatLoading, meeting, meetingId, openAiTab, withTimeout]
    );

    const handleActionSubmit = useCallback(
      async (submission: ChatActionSubmission) => {
        if (submission.kind === "single_select") {
          await handleSubmitSelection(
            submission.pendingId,
            submission.optionId,
            submission.optionLabel
          );
          return;
        }

        if (submission.kind === "confirm") {
          await confirmChatActionOrThrow(
            handleConfirmAction,
            submission.pendingId,
            submission.confirmed
          );
          return;
        }

        if (submission.kind === "connect") {
          await handleConnectIntegrationFromChat(
            submission.integrationType,
            submission.data
          );
          return;
        }

        throw new Error("This interaction is not available.");
      },
      [
        handleConfirmAction,
        handleConnectIntegrationFromChat,
        handleSubmitSelection,
      ]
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
        if (!(meeting?.viewerAccess?.canShare ?? true)) return;
        if (recipientUserIds.length === 0) {
          toast.error("Select at least one teammate.");
          return;
        }

        try {
          const result = await createInternalShares.mutateAsync({
            scope: "direct",
            recipientUserIds,
          });
          if (result.created > 0) {
            toast.success(
              `Shared with ${result.created} ${result.created === 1 ? "teammate" : "teammates"}.`
            );
          } else {
            toast.success("No new teammates were added.");
          }
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "Failed to share meeting."
          );
        }
      },
      [createInternalShares, meeting?.viewerAccess?.canShare]
    );

    const handleCreateOrganizationShare = useCallback(async () => {
      if (!(meeting?.viewerAccess?.canShare ?? true)) return;

      try {
        const result = await createInternalShares.mutateAsync({
          scope: "organization",
        });
        if (result.created > 0) {
          toast.success(
            `Shared with ${result.created} ${result.created === 1 ? "teammate" : "teammates"} in the current org snapshot.`
          );
        } else {
          toast.success("No new teammates were added.");
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Failed to share meeting."
        );
      }
    }, [createInternalShares, meeting?.viewerAccess?.canShare]);

    const handleRevokeShare = useCallback(
      async (entry: MeetingInternalShareEntry) => {
        try {
          await revokeInternalShare.mutateAsync(
            entry.scope === "direct"
              ? { kind: "direct", shareId: entry.id }
              : {
                  kind: "organization",
                  sharedByUserId: entry.sharedBy.userId,
                }
          );
          toast.success("Share revoked.");
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "Failed to revoke share."
          );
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
    const [openSlackComposerNonce, setOpenSlackComposerNonce] = useState(0);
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
              result.errorMessage ?? "Failed to share meeting to Slack"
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

    // Generate follow-up email using Gmail
    const handleGenerateEmail = useCallback(
      (recipientEmail: string, actionItems: string[]) => {
        if (!displayBrief) return;

        const emailSubject = encodeURIComponent(
          `Follow-up: ${meeting?.title || "Meeting"}`
        );

        // Build email body with summary and action items
        let emailBody = `Hi,\n\nFollowing up on our meeting.\n\n`;
        emailBody += `Summary:\n${displayBrief}\n\n`;

        if (actionItems.length > 0) {
          emailBody += `Your Action Items:\n`;
          actionItems.forEach((item) => {
            emailBody += `• ${item}\n`;
          });
          emailBody += `\n`;
        }

        emailBody += `Best regards`;

        // Gmail compose URL
        const gmailUrl = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(recipientEmail)}&su=${emailSubject}&body=${encodeURIComponent(emailBody)}`;

        // Open in OS browser using shell.openExternal
        void window.collabute.shell.openExternal(gmailUrl);

        trackEvent("Email_Generated", {
          meetingId,
          meetingName: meeting?.title,
          recipientEmail,
          actionItemCount: actionItems.length,
        });
      },
      [meetingId, meeting?.title, displayBrief]
    );

    // Copy shareable link
    const createShareLink = useCreateShareLink();
    const [isLinkCopied, setIsLinkCopied] = useState(false);

    const handleCopyShareLink = useCallback(
      async (accessMode: "public" | "private") => {
        try {
          const result = await createShareLink.mutateAsync({
            meetingId,
            accessMode,
          });
          if (!result?.shareUrl) {
            toast.error("Could not create share link. Please try again.");
            return;
          }
          await window.collabute.clipboard.writeText(result.shareUrl);
          setIsLinkCopied(true);
          setTimeout(() => setIsLinkCopied(false), 2000);
          toast.success("Link copied");
          trackEvent("Meeting_Shared", {
            meetingId,
            meetingName: meeting?.title,
            method: "copy_link",
            accessMode,
          });
        } catch (error) {
          console.error("[MeetingDetail] Error copying share link:", error);
          toast.error("Failed to copy share link. Please try again.");
        }
      },
      [meetingId, meeting?.title, createShareLink]
    );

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
            Loading…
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
        />
      );
    }

    if (!meeting) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <p className="text-muted-foreground">Meeting not found</p>
        </div>
      );
    }

    const viewerAccess =
      meeting.viewerAccess ?? createDefaultMeetingViewerAccess();
    const activeUpcomingContext =
      upcomingContext?.meetingId === meetingId ? upcomingContext : null;

    const hasTranscript = transcript && transcript.fullText;
    const meetingStartAt =
      meeting.actualStart ??
      meeting.scheduledStart ??
      activeUpcomingContext?.startTime ??
      null;
    const meetingEndAt = meeting.actualEnd ?? activeUpcomingContext?.endTime ?? null;
    const meetingDate = meetingStartAt ? new Date(meetingStartAt) : null;
    const formattedDate = meetingDate
      ? new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        }).format(meetingDate)
      : null;
    const formattedTime = meetingDate
      ? new Intl.DateTimeFormat("en-US", {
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
      if (diffMins < 60) return `${diffMins}m`;
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    };

    const duration = getDuration();
    const {
      participantCount,
      participantsPreview: headerParticipantPreview,
    } = buildMeetingHeaderParticipants({
      meetingParticipants: participantPreview,
      meetingParticipantCount: Math.max(
        (meeting.participants ?? []).length,
        meeting.participantCount ?? 0
      ),
      upcomingParticipants: activeUpcomingContext?.participantsPreview,
      upcomingParticipantCount: activeUpcomingContext?.participantCount,
    });
    const upcomingMeetingUrl = activeUpcomingContext?.meetingUrl?.trim() || null;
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
        ? participantPreview.find(
            (preview) =>
              preview.email?.trim().toLowerCase() !==
              (meeting.participants?.[0]?.email?.trim().toLowerCase() ?? "")
          ) ?? null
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

    const transcriptPanel = (
      <div className="relative overflow-hidden h-[calc(100vh-320px)]">
        <div
          ref={liveTranscriptScrollRef}
          className={cn("overflow-y-auto h-full", isLiveRecording && "pb-14")}
        >
          <div className={cn(MEETING_DETAIL_READING_CLASS, "w-full px-1")}>
            {isLiveRecording ? (
              <LiveTranscriptContent
                segments={liveSegments}
                selfName={userName?.split(" ")[0] ?? undefined}
                mode={meeting.mode}
              />
            ) : transcript ? (
              <TranscriptContent
                transcript={transcript}
                mode={meeting.mode}
                participantLabelsById={participantLabelsById}
                selfName={userName?.split(" ")[0] ?? undefined}
                externalCounterpartLabel={externalCounterpartLabel}
              />
            ) : meeting.status === "PROCESSING" ||
              meeting.status === "TRANSCRIPT_READY" ||
              isTranscriptLoading ? (
              <ProcessingSkeleton message="Transcript is loading" />
            ) : (
              <EmptyState
                description="Transcript not available yet."
                variant="minimal"
              />
            )}
          </div>
        </div>
        {isLiveRecording && (
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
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
      <div className={MEETING_DETAIL_VIEWPORT_CLASS}>
        <div className={MEETING_DETAIL_PANEL_CLASS}>
          {/* Scrollable content */}
          <div ref={contentRef} className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-6 py-5">
              <div className={MEETING_DETAIL_CONTENT_CLASS}>
                {/* Header: title + metadata + actions */}
                <header className="mb-6">
                  {prefilledShareMessage && viewerAccess.canShare && (
                    <div className="mb-3 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-foreground">
                          Recap draft is ready. Share it now to Slack.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSlackComposerNonce((prev) => prev + 1)
                          }
                          className="text-xs font-medium text-accent hover:text-accent/80"
                        >
                          Share recap now
                        </button>
                      </div>
                    </div>
                  )}
                  {/* Title row */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-1 min-w-0 items-center gap-2">
                      <h1
                        className="text-xl font-semibold text-foreground leading-tight min-w-0 truncate"
                        style={{ textWrap: "balance" }}
                      >
                        {meeting.title ?? "Untitled Meeting"}
                      </h1>
                      {meeting.mode === "MEETING_ROOM" && (
                        <span
                          className="shrink-0 inline-flex items-center rounded-md border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                          title="Single-device room mode — speaker labels are not assigned."
                        >
                          Meeting Room
                        </span>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 shrink-0">
                      {displayBrief && viewerAccess.canShare && (
                        <MeetingShareCompact
                          recipients={slackShareRecipients}
                          recipientError={slackParticipantMatchError?.message ?? null}
                          showRecipientError={Boolean(slackParticipantMatchError)}
                          emptyStateMessage={
                            participantEmails.length === 0
                              ? "No participant emails available for Slack matching."
                              : "No participants found"
                          }
                          onShareToSlack={handleShare}
                          onShareToEmail={handleGenerateEmail}
                          organizationMembers={eligibleOrgMembers}
                          internalShares={internalShares}
                          onShareWithOrgMembers={handleCreateDirectShares}
                          onShareWithOrganization={
                            handleCreateOrganizationShare
                          }
                          onRevokeInternalShare={handleRevokeShare}
                          isInternalShareBusy={
                            isCreatingInternalShares || isRevokingInternalShare
                          }
                          onCopyShareLink={handleCopyShareLink}
                          isLinkCopied={isLinkCopied}
                          defaultSlackMessage={prefilledShareMessage}
                          openSlackComposerNonce={openSlackComposerNonce}
                        />
                      )}
                      <button
                        ref={folderButtonRef}
                        type="button"
                        onClick={() => setShowFolderPicker(true)}
                        aria-label={
                          isInFolder && firstFolder
                            ? `Folder: ${firstFolder.name}`
                            : "Add to folder"
                        }
                        aria-haspopup="listbox"
                        className={cn(
                          "inline-flex items-center rounded-full",
                          "bg-muted/60 hover:bg-muted",
                          "transition-all duration-150",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                          isInFolder
                            ? "h-7 max-w-44 gap-1.5 px-2.5 text-xs font-medium text-muted-foreground"
                            : "h-7 w-7 justify-center text-accent hover:text-accent/90"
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
                          <span className="truncate">{firstFolder.name}</span>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {formattedDate && (
                      <Badge
                        variant="outline"
                        className="h-7 gap-1.5 rounded-full border-border/80 bg-muted/40 px-3 text-xs text-foreground"
                      >
                        <HugeiconsIcon
                          icon={Calendar01Icon}
                          weight="fill"
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span>
                          {formattedDate}
                          {formattedTime ? ` · ${formattedTime}` : ""}
                          {duration ? ` · ${duration}` : ""}
                        </span>
                      </Badge>
                    )}

                    {participantCount > 0 && (
                      <div className="inline-flex h-7 items-center gap-2 rounded-full border border-border/80 bg-muted/40 px-2.5 text-xs text-foreground">
                        {headerParticipantPreview.length > 0 ? (
                          <ParticipantAvatarStack
                            participants={headerParticipantPreview}
                            totalCount={participantCount}
                            size="sm"
                            maxVisible={5}
                            tooltipPlacement="top"
                          />
                        ) : (
                          <HugeiconsIcon
                            icon={User02Icon}
                            weight="fill"
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {participantCount} participant
                          {participantCount === 1 ? "" : "s"}
                        </span>
                      </div>
                    )}

                    {showJoinButton && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleJoinMeeting}
                        className="h-7 rounded-full border-accent/30 bg-accent/5 px-3 text-xs text-accent hover:bg-accent/10 hover:text-accent"
                      >
                        <HugeiconsIcon
                          icon={SquareArrowUp01Icon}
                          weight="bold"
                          className="size-3.5"
                        />
                        <span>Join meeting</span>
                      </Button>
                    )}
                  </div>

                  {(meeting.qualityScore || sharedByLabel) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {meeting.qualityScore && (
                        <MeetingQualityIndicator score={meeting.qualityScore} />
                      )}
                      {sharedByLabel && (
                        <Badge
                          variant="outline"
                          className="rounded-full border-accent/30 bg-accent/5 text-accent"
                        >
                          Shared by {sharedByLabel}
                        </Badge>
                      )}
                    </div>
                  )}
                </header>

                {/* Folder picker popover */}
                <FolderPicker
                  folders={folders}
                  selectedFolderIds={meetingFolderIds}
                  onToggleFolder={handleToggleFolder}
                  isOpen={showFolderPicker}
                  onClose={() => setShowFolderPicker(false)}
                  anchorRef={folderButtonRef}
                />

                {/* Tab bar */}
                <div className="mb-5">
                  <div className="flex items-center justify-between gap-2">
                    <Tabs
                      tabs={[
                        ...(!isUpcomingMeeting
                          ? [
                              {
                                id: "overview" as const,
                                label: "Overview",
                                icon: (
                                  <HugeiconsIcon
                                    icon={FourSquareIcon}
                                    weight="fill"
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                ),
                              },
                            ]
                          : []),
                        {
                          id: "notes" as const,
                          label: "Notes",
                          icon: (
                            <HugeiconsIcon
                              icon={Home01Icon}
                              weight="fill"
                              className="w-4 h-4"
                              aria-hidden="true"
                            />
                          ),
                        },
                        ...(showAiTab
                          ? [
                              {
                                id: "ai" as const,
                                label: "AI",
                                icon: (
                                  <HugeiconsIcon
                                    icon={SparklesIcon}
                                    weight="fill"
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                ),
                              },
                            ]
                          : []),
                        ...(hasTranscriptOrProcessing
                          ? [
                              {
                                id: "transcript" as const,
                                label: "Transcript",
                                icon: (
                                  <HugeiconsIcon
                                    icon={File01Icon}
                                    weight="fill"
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                ),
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
                      ariaLabel="Meeting sections"
                      className="min-w-0 flex-1"
                    />

                    <button
                      type="button"
                      onClick={handleToggleSplitMode}
                      aria-pressed={splitNotesTranscript}
                      aria-label="Toggle notes and transcript split view"
                      title="Toggle notes and transcript split view"
                      className={cn(
                        "inline-flex h-7 w-7 items-center justify-center rounded-md border border-border/60 transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        splitNotesTranscript
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      )}
                    >
                      <HugeiconsIcon
                        icon={PanelRightIcon}
                        className="h-3.5 w-3.5"
                        weight="regular"
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Processing progress bar */}
                  {meeting.status === "PROCESSING" && (
                    <div className="mt-3 h-1 w-full rounded-full bg-muted/40 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-primary/60 via-primary to-primary/60"
                        initial={{ x: "-100%" }}
                        animate={{ x: "100%" }}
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
              <main className="space-y-5" role="tabpanel">
                  {splitNotesTranscript ? (
                    <div className={MEETING_DETAIL_SHELL_CLASS}>
                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(22rem,1fr)] 2xl:grid-cols-[minmax(0,1.5fr)_minmax(24rem,1fr)]">
                        <MeetingNotesPanel
                          meetingId={meetingId}
                          className={panelHeightClass}
                          onFirstEdit={handleFirstNoteEdit}
                        />
                        {transcriptPanel}
                      </div>
                    </div>
                  ) : (
                    <>
                      {activeTab === "overview" && (
                        <div className="space-y-5">
                          <div className={MEETING_DETAIL_READING_CLASS}>
                            {isOverviewStreaming && displayBrief ? (
                              <>
                                <article className="prose prose-invert prose-neutral prose-sm max-w-none prose-headings:font-medium prose-p:leading-relaxed prose-li:leading-relaxed">
                                  <Streamdown
                                    mode="streaming"
                                    plugins={{ code }}
                                    linkSafety={{ enabled: true }}
                                  >
                                    {displayBrief}
                                  </Streamdown>
                                </article>
                              </>
                            ) : meeting.status === "PROCESSING" ||
                              (isOverviewStreaming && !displayBrief) ? (
                              <ProcessingSkeleton
                                message="Generating meeting brief…"
                                variant="centered"
                              />
                            ) : isRegenerating ? (
                              <ProcessingSkeleton
                                message="Regenerating summary…"
                                variant="centered"
                              />
                            ) : overviewError ? (
                              <EmptyState
                                description={overviewError}
                                variant="minimal"
                              />
                            ) : displayBrief ===
                              "Summary generation failed." ? (
                              viewerAccess.canRegenerateSummary ? (
                                <FailedState
                                  onRetry={handleRegenerateSummary}
                                />
                              ) : (
                                <EmptyState
                                  description="Summary generation failed."
                                  variant="minimal"
                                />
                              )
                            ) : displayBrief ? (
                              <>
                                <article className="prose prose-invert prose-neutral prose-sm max-w-none prose-headings:font-medium prose-p:leading-relaxed prose-li:leading-relaxed">
                                  <Streamdown
                                    mode={
                                      isOverviewStreaming ? "streaming" : "static"
                                    }
                                    plugins={{ code }}
                                    linkSafety={{ enabled: true }}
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
                                    ? "Brief will be generated shortly…"
                                    : "No brief available for this meeting."
                                }
                                variant="minimal"
                              />
                            )}
                          </div>

                          <div className={MEETING_DETAIL_CONTENT_CLASS}>
                            <MeetingTaskSuggestions
                              meetingId={meetingId}
                              meetingStatus={meeting.status}
                              teamMembers={linearTeamMembers}
                            />
                          </div>
                        </div>
                      )}

                      {activeTab === "notes" && (
                        <div className={MEETING_DETAIL_CONTENT_CLASS}>
                          <MeetingNotesPanel
                            meetingId={meetingId}
                            className={panelHeightClass}
                            onFirstEdit={handleFirstNoteEdit}
                            showTitle={false}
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
                                  teamMembers={linearTeamMembers}
                                  onSuggestionApprove={onSuggestionApprove}
                                  onSuggestionModify={onSuggestionModify}
                                  onSuggestionReject={onSuggestionReject}
                                  onConfirmAction={handleConfirmAction}
                                  onConnectIntegration={handleConnectIntegrationFromChat}
                                  onRetryFailed={(payload) =>
                                    handleSend(
                                      serializeBulkRetryPrompt(payload)
                                    )
                                  }
                                />
                              ) : (
                                <div className="py-4 text-center">
                                  <p className="text-sm text-muted-foreground mb-4">
                                    Ask about this meeting
                                  </p>
                                  <div className="flex flex-wrap justify-center gap-2">
                                    {[
                                      "What were the main decisions?",
                                      "Summarize the action items",
                                      "Key takeaways",
                                    ].map((suggestion) => (
                                      <button
                                        key={suggestion}
                                        type="button"
                                        onClick={() => handleSend(suggestion)}
                                        className="px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border border-border/40"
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

                      {activeTab === "transcript" && transcriptPanel}
                    </>
                  )}
              </main>
            </div>
          </div>

          {/* Universal input - sticky at bottom */}
          <footer className="shrink-0 min-h-[72px]">
            <EnhancedChatInput
              className={cn(MEETING_DETAIL_CONTENT_CLASS, "min-h-[72px]")}
              isLoading={isChatLoading}
              onSend={handleSend}
              topContent={
                <ChatActionTray
                  action={activeChatAction}
                  disabled={isChatLoading}
                  teamMembers={linearTeamMembers}
                  onSubmit={handleActionSubmit}
                  onConfirmAction={handleConfirmAction}
                  onConnectIntegration={handleConnectIntegrationFromChat}
                  onRetryFailed={(payload) =>
                    handleSend(serializeBulkRetryPrompt(payload))
                  }
                />
              }
              contextType="meeting"
              meetingId={meetingId}
              showRecording={isLiveRecording}
              hideRecordingIndicator={isLiveRecording}
              recording={isLiveRecording ? recording : undefined}
              onStartRecording={isLiveRecording ? onStartRecording : undefined}
              onStopRecording={isLiveRecording ? onStopRecording : undefined}
              showAttachments={true}
              showCommands={true}
              suppressCommandPalette={Boolean(activeChatAction)}
              showSuggestions={true}
              placeholder="Ask about this meeting..."
            />
          </footer>
        </div>
      </div>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.meetingId === nextProps.meetingId &&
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
        Summary generation failed.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={cn(
          "inline-flex items-center gap-2 px-3 py-1.5 rounded-md",
          "text-sm text-foreground",
          "bg-muted hover:bg-muted/80",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
        )}
      >
        <HugeiconsIcon
          icon={Refresh01Icon}
          weight="fill"
          className="w-3.5 h-3.5"
          aria-hidden="true"
        />
        Regenerate Summary
      </button>
    </div>
  );
}

/** Skeleton shell shown during live recording while meeting data loads */
function MeetingDetailSkeleton({
  liveSegments,
  selfName,
}: {
  liveSegments: TranscriptSegment[];
  selfName?: string;
}) {
  return (
    <div className={MEETING_DETAIL_VIEWPORT_CLASS}>
      <div className={MEETING_DETAIL_PANEL_CLASS}>
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5">
            <div className={MEETING_DETAIL_CONTENT_CLASS}>
              {/* Header skeleton */}
              <header className="mb-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="h-6 w-3/4 bg-muted/60 rounded animate-pulse" />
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
                    icon={FourSquareIcon}
                    weight="fill"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                  Overview
                </div>
                <div className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px border-primary text-foreground">
                  <HugeiconsIcon
                    icon={File01Icon}
                    weight="fill"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                  Transcript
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
                  />
                </div>
                <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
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

function MeetingQualityIndicator({
  score,
}: {
  score: "productive" | "moderate" | "needs-attention";
}) {
  const config = {
    productive: {
      label: "Productive",
      color: "text-emerald-400",
      dot: "bg-emerald-400",
    },
    moderate: {
      label: "Moderate",
      color: "text-amber-400",
      dot: "bg-amber-400",
    },
    "needs-attention": {
      label: "Needs Attention",
      color: "text-red-400",
      dot: "bg-red-400",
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

/** Formats seconds to MM:SS or H:MM:SS for longer meetings */
function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Parses [HH:MM:SS] or [MM:SS] from fullText and returns clean MM:SS */
function parseTimestamp(raw: string): string {
  const parts = raw.split(":").map((p) => parseInt(p, 10));
  if (parts.length === 3) {
    const [h, m, s] = parts;
    if (h > 0)
      return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }
  return raw;
}

/** Saved transcript block for grouping consecutive same-speaker segments */
interface SavedSpeakerBlock {
  speaker: string;
  colorClass: string;
  startTime: number;
  texts: string[];
  firstSegId: string;
}

/** Groups consecutive saved-transcript segments by speaker */
function groupSavedSegments(
  segments: MeetingTranscriptResponse["segments"],
  participantLabelsById?: Map<string, string>,
  selfName?: string,
  externalCounterpartLabel?: string | null
): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap(selfName);
  const blocks: SavedSpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker = resolveSavedSpeakerLabel({
      speakerId: seg.speakerId,
      speakerLabel: seg.speakerLabel,
      participantLabelsById,
      selfName,
      externalCounterpartLabel,
    });
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      last.texts.push(seg.text);
    } else {
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: seg.startTime,
        texts: [seg.text],
        firstSegId: seg.id,
      });
    }
  }

  return blocks;
}

/** Groups consecutive fullText-parsed lines by speaker */
function groupParsedLines(lines: string[]): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap();
  const blocks: SavedSpeakerBlock[] = [];

  for (const line of lines) {
    const match = line.match(/^\[([^\]]+)\]\s+(\w+(?:\s+\d+)?):\s*(.*)$/);
    if (!match) continue;

    const [, rawTime, speaker, text] = match;
    const last = blocks.at(-1);
    const parsedTime = parseTimestamp(rawTime);

    if (last && last.speaker === speaker) {
      last.texts.push(text);
    } else {
      // Convert parsed MM:SS back to seconds for startTime
      const timeParts = parsedTime.split(":").map(Number);
      const seconds =
        timeParts.length === 3
          ? timeParts[0] * 3600 + timeParts[1] * 60 + timeParts[2]
          : timeParts[0] * 60 + timeParts[1];

      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: seconds,
        texts: [text],
        firstSegId: `line-${blocks.length}`,
      });
    }
  }

  return blocks;
}

function TranscriptContent({
  transcript,
  mode,
  participantLabelsById,
  selfName,
  externalCounterpartLabel,
}: {
  transcript: MeetingTranscriptResponse;
  mode?: MeetingMode | null;
  participantLabelsById?: Map<string, string>;
  selfName?: string;
  externalCounterpartLabel?: string | null;
}) {
  const hasSegments = transcript.segments && transcript.segments.length > 0;

  const blocks = useMemo(() => {
    if (hasSegments) {
      return groupSavedSegments(
        transcript.segments,
        participantLabelsById,
        selfName,
        externalCounterpartLabel
      );
    }
    const lines = transcript.fullText.split("\n").filter((l) => l.trim());
    return groupParsedLines(lines);
  }, [
    transcript,
    hasSegments,
    participantLabelsById,
    selfName,
    externalCounterpartLabel,
  ]);

  if (mode === "MEETING_ROOM") {
    // Flatten all blocks into a single unlabeled paragraph.
    const flatText = blocks.map((b) => b.texts.join(" ")).join(" ");
    return (
      <div className="mx-auto w-full max-w-[68rem] space-y-5">
        {hasSegments &&
          transcript.wordCount != null &&
          transcript.durationSeconds != null && (
            <div className="flex gap-4 text-xs text-muted-foreground mb-4 pb-3 border-b border-border/40">
              <span>{transcript.wordCount} words</span>
              <span className="font-mono tabular-nums">
                {formatTimestamp(transcript.durationSeconds)}
              </span>
            </div>
          )}
        <div className="space-y-2">
          {splitIntoSentences(flatText).map((sentence, idx) => (
            <p
              key={idx}
              className="text-sm text-foreground leading-relaxed break-words"
            >
              {sentence}
            </p>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[68rem] space-y-5">
      {hasSegments &&
        transcript.wordCount != null &&
        transcript.durationSeconds != null && (
          <div className="flex gap-4 text-xs text-muted-foreground mb-4 pb-3 border-b border-border/40">
            <span>{transcript.wordCount} words</span>
            <span className="font-mono tabular-nums">
              {formatTimestamp(transcript.durationSeconds)}
            </span>
          </div>
        )}
      <div className="space-y-5">
        {blocks.map((block) => (
          <div key={block.firstSegId} className="flex gap-3">
            {/* Accent bar */}
            <div
              className={cn(
                "w-0.5 shrink-0 rounded-full mt-1",
                block.colorClass.replace("text-", "bg-")
              )}
              style={{ minHeight: 20 }}
            />

            <div className="flex-1 min-w-0">
              {/* Speaker label + timestamp */}
              <div className="flex items-baseline justify-between gap-4 mb-1">
                <span
                  className={cn(
                    "text-xs font-semibold tracking-wide",
                    block.colorClass
                  )}
                >
                  {block.speaker}
                </span>
                <span className="text-xs text-muted-foreground font-mono shrink-0 tabular-nums">
                  {formatTimestamp(block.startTime)}
                </span>
              </div>

              {/* Merged text — sentences split onto their own lines for readability */}
              <div className="space-y-1.5">
                {splitIntoSentences(block.texts.join(" ")).map((sentence, idx) => (
                  <p
                    key={idx}
                    className="text-sm text-foreground leading-relaxed break-words"
                  >
                    {sentence}
                  </p>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Splits a paragraph into sentences on `.`/`!`/`?` boundaries so long
 * transcript blocks render as readable lines instead of a wall of text.
 * Falls back to the original string (as a single-element array) if no
 * sentence terminators are found.
 */
function splitIntoSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const matches = trimmed.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  if (!matches || matches.length === 0) return [trimmed];
  return matches.map((s) => s.trim()).filter(Boolean);
}

/** Groups consecutive segments from the same speaker into blocks */
interface SpeakerBlock {
  speaker: string;
  colorClass: string;
  segments: Array<{
    id: string;
    text: string;
    isFinal: boolean;
    startTime: number;
  }>;
}

function groupConsecutiveSegments(
  segments: TranscriptSegment[],
  selfName?: string
): SpeakerBlock[] {
  const colorMapper = createSpeakerColorMap(selfName);
  const blocks: SpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker = formatSpeakerLabel(seg.speaker, seg.source, selfName);
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      // Merge into current block
      last.segments.push({
        id: seg.id,
        text: seg.text,
        isFinal: seg.isFinal,
        startTime: seg.startTime,
      });
    } else {
      // New speaker block
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        segments: [
          {
            id: seg.id,
            text: seg.text,
            isFinal: seg.isFinal,
            startTime: seg.startTime,
          },
        ],
      });
    }
  }

  return blocks;
}

// Live transcript content component for active recordings
function LiveTranscriptContent({
  segments,
  selfName,
  mode,
}: {
  segments: TranscriptSegment[];
  selfName?: string;
  mode?: MeetingMode | null;
}) {
  const blocks = useMemo(
    () => groupConsecutiveSegments(segments, selfName),
    [segments, selfName]
  );

  if (segments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <div className="relative mb-4">
          <div className="h-12 w-12 rounded-full bg-muted/60 flex items-center justify-center">
            <LiveWaveformIcon className="w-6 h-6 text-muted-foreground/60" />
          </div>
          <div className="absolute inset-0 rounded-full border-2 border-muted-foreground/20 animate-ping" />
        </div>
        <p className="text-sm text-muted-foreground">Listening...</p>
      </div>
    );
  }

  // In meeting-room mode, drop speaker headers/accent bars and render
  // the conversation as one flowing paragraph. The final segment keeps its
  // word-by-word animation to signal live progress.
  if (mode === "MEETING_ROOM") {
    const flatSegments = segments;
    const lastIdx = flatSegments.length - 1;
    return (
      <div className="mx-auto w-full max-w-[68rem]">
        <p className="text-sm text-foreground leading-relaxed break-words">
          {flatSegments.map((seg, idx) => {
            const isLast = idx === lastIdx;
            if (isLast && !seg.isFinal) {
              return (
                <AnimatedWords
                  key={seg.id}
                  text={seg.text}
                  className="text-foreground/50"
                />
              );
            }
            return (
              <span
                key={seg.id}
                className={cn(!seg.isFinal && "text-foreground/50")}
              >
                {seg.text}
                {idx < lastIdx ? " " : ""}
              </span>
            );
          })}
        </p>
      </div>
    );
  }

  const lastBlockIdx = blocks.length - 1;

  return (
    <div className="mx-auto w-full max-w-[68rem] space-y-5">
      <AnimatePresence initial={false}>
        {blocks.map((block, blockIdx) => {
          const isLatestBlock = blockIdx === lastBlockIdx;
          const blockKey = block.segments[0].id;

          return (
            <motion.div
              key={blockKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex gap-3"
            >
              {/* Accent bar */}
              <div
                className={cn(
                  "w-0.5 shrink-0 rounded-full mt-1",
                  block.colorClass.replace("text-", "bg-")
                )}
                style={{ minHeight: 20 }}
              />

              <div className="flex-1 min-w-0">
                {/* Speaker label */}
                <span
                  className={cn(
                    "text-xs font-semibold tracking-wide inline-block mb-1",
                    block.colorClass
                  )}
                >
                  {block.speaker}
                </span>

                {/* Merged text body */}
                <p className="text-sm text-foreground leading-relaxed break-words">
                  {block.segments.map((seg, segIdx) => {
                    const isLastSegInBlock =
                      isLatestBlock && segIdx === block.segments.length - 1;

                    if (isLastSegInBlock && !seg.isFinal) {
                      // Animate the latest partial segment word-by-word
                      return (
                        <AnimatedWords
                          key={seg.id}
                          text={seg.text}
                          className="text-foreground/50"
                        />
                      );
                    }

                    return (
                      <span
                        key={seg.id}
                        className={cn(!seg.isFinal && "text-foreground/50")}
                      >
                        {seg.text}
                        {segIdx < block.segments.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </p>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/** Renders text with a staggered word-by-word fade-in */
function AnimatedWords({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(/(\s+)/);

  return (
    <span className={className}>
      {words.map((word, i) => (
        <motion.span
          key={`${i}-${word}`}
          initial={{ opacity: 0, filter: "blur(4px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{
            duration: 0.25,
            delay: i * 0.03,
            ease: "easeOut",
          }}
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

function LiveWaveformIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M12 3v18M8 8v8M16 8v8M4 11v2M20 11v2" strokeLinecap="round" />
    </svg>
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
  onConfirmAction,
  onConnectIntegration,
  onRetryFailed,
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
    data?: ConnectPromptArtifactData
  ) => Promise<void> | void;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-4">
      {messages.map((msg, index) => {
        const isAssistant = msg.role === "assistant";
        const isLastMessage = index === messages.length - 1;
        const showDivider = isAssistant && !isLastMessage;
        const visibleArtifacts =
          msg.artifacts?.filter((artifact) => {
            if (!shouldRenderInlineArtifactWithTrace(artifact)) {
              return false;
            }

            if (
              shouldSuppressInlineChatActionArtifact({
                type: artifact.type,
                toolName: artifact.toolName,
                status: artifact.status,
                data: artifact.data,
              })
            ) {
              return false;
            }

            if (artifact.status === "complete" && artifact.data) {
              const shouldHide = shouldHideArtifact(
                artifact.toolName,
                artifact.data as { type: string; [key: string]: unknown }
              );
              return !shouldHide;
            }
            return true;
          }) ?? [];
        const connectPromptArtifacts = visibleArtifacts.filter(
          (artifact) => artifact.type === "connect_prompt"
        );
        const timelineArtifacts = visibleArtifacts.filter(
          (artifact) => artifact.type !== "connect_prompt"
        );
        const traceSteps = normalizeAssistantToolTrace({
          traceSteps: msg.traceSteps,
          assistantParts: msg.assistantParts,
          artifacts: msg.artifacts,
          isStreaming: Boolean(msg.isStreaming),
        });

        return (
          <div key={msg.id}>
            <motion.div
              initial={
                shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }
              }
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
                    msg.role === "user"
                      ? "text-accent/90"
                      : "text-foreground/80",
                    msg.role === "user" && "text-right"
                  )}
                >
                  {msg.role === "user" ? currentUserName : "Collabute"}
                </span>
                {msg.role === "assistant" &&
                  msg.retrievalSummary?.fallback.used && (
                    <span className="mb-1 inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      Fallback used
                    </span>
                  )}
                {msg.role === "user" ? (
                  <MessageContent
                    from="user"
                    className="px-3 py-2 text-[13px] leading-5"
                  >
                    {msg.integrationMentions && (
                      <IntegrationMentionChipGroup
                        mentions={msg.integrationMentions}
                        className="mb-1 justify-end"
                      />
                    )}
                    <span className="text-[13px] leading-5 whitespace-pre-wrap">
                      {msg.content}
                    </span>
                  </MessageContent>
                ) : (
                  <div className="space-y-2">
                    {traceSteps.length > 0 && (
                      <ToolTrace steps={traceSteps} className="mb-5" />
                    )}
                    {msg.assistantParts && msg.assistantParts.length > 0 ? (
                      msg.assistantParts.map((part, partIndex, parts) => {
                        if (part.type === "text_chunk") {
                          return (
                            <MessageContent
                              key={part.id}
                              from="assistant"
                              isStreaming={msg.isStreaming}
                              className="text-[13px] leading-5"
                            >
                              {part.text ? (
                                <MessageResponse isStreaming={msg.isStreaming}>
                                  {part.text}
                                </MessageResponse>
                              ) : (
                                <StreamingIndicator />
                              )}
                            </MessageContent>
                          );
                        }

                        if (part.type === "retrieval_summary") {
                          return (
                            <MeetingRetrievalEvidence
                              key={part.id}
                              summary={msg.retrievalSummary}
                            />
                          );
                        }

                        if (
                          part.type === "tool_call" ||
                          part.type === "tool_result"
                        ) {
                          const firstPartIndex = parts.findIndex(
                            (candidate) =>
                              (candidate.type === "tool_call" ||
                                candidate.type === "tool_result") &&
                              candidate.toolCallId === part.toolCallId
                          );
                          if (firstPartIndex !== partIndex) return null;
                          const artifact = timelineArtifacts.find(
                            (entry) => entry.id === part.toolCallId
                          );
                          if (!artifact) return null;
                          return (
                            <motion.div
                              key={part.id}
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{
                                duration: 0.15,
                                delay: partIndex * 0.02,
                              }}
                              className="my-3"
                            >
                              <ArtifactRenderer
                                artifact={artifact}
                                onSuggestionApprove={onSuggestionApprove}
                                onSuggestionModify={onSuggestionModify}
                                onSuggestionReject={onSuggestionReject}
                                teamMembers={teamMembers}
                                onConfirmAction={onConfirmAction}
                                onConnectIntegration={onConnectIntegration}
                                onRetryFailed={onRetryFailed}
                              />
                            </motion.div>
                          );
                        }
                        return null;
                      })
                    ) : (
                      <>
                        <MessageContent
                          from="assistant"
                          isStreaming={msg.isStreaming}
                          className="text-[13px] leading-5"
                        >
                          {msg.content ? (
                            <MessageResponse isStreaming={msg.isStreaming}>
                              {msg.content}
                            </MessageResponse>
                          ) : msg.isStreaming ? (
                            <StreamingIndicator />
                          ) : null}
                        </MessageContent>
                        <MeetingRetrievalEvidence
                          summary={msg.retrievalSummary}
                        />
                        {timelineArtifacts.map((artifact, artifactIndex) => (
                          <motion.div
                            key={artifact.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{
                              duration: 0.15,
                              delay: artifactIndex * 0.02,
                            }}
                            className="my-3"
                          >
                            <ArtifactRenderer
                              artifact={artifact}
                              onSuggestionApprove={onSuggestionApprove}
                              onSuggestionModify={onSuggestionModify}
                              onSuggestionReject={onSuggestionReject}
                              teamMembers={teamMembers}
                              onConfirmAction={onConfirmAction}
                              onConnectIntegration={onConnectIntegration}
                              onRetryFailed={onRetryFailed}
                            />
                          </motion.div>
                        ))}
                      </>
                    )}
                    {connectPromptArtifacts.map((artifact, artifactIndex) => (
                      <motion.div
                        key={artifact.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{
                          duration: 0.15,
                          delay: artifactIndex * 0.02,
                        }}
                        className="my-3"
                      >
                        <ArtifactRenderer
                          artifact={artifact}
                          onSuggestionApprove={onSuggestionApprove}
                          onSuggestionModify={onSuggestionModify}
                          onSuggestionReject={onSuggestionReject}
                          teamMembers={teamMembers}
                          onConfirmAction={onConfirmAction}
                          onConnectIntegration={onConnectIntegration}
                          onRetryFailed={onRetryFailed}
                        />
                      </motion.div>
                    ))}
                    {msg.error && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-2 text-red-400 text-xs mt-2"
                      >
                        <span>{msg.error}</span>
                      </motion.div>
                    )}
                    {!msg.isStreaming && !msg.error && msg.content && (
                      <LlmFeedback traceId={msg.traceId ?? msg.id} />
                    )}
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
      })}
    </div>
  );
}

function MeetingRetrievalEvidence({
  summary,
}: {
  summary?: RetrievalSummaryPayload;
}) {
  if (!summary) return null;

  const memoryItems = summary.memory.items.slice(0, 3);
  const traces = summary.memory.traces.slice(0, 2);

  return (
    <div className="mt-2 rounded-md border border-border/60 bg-muted/30 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground/80">
          Memory used
        </span>
        <span className="text-[10px] text-muted-foreground">
          max {summary.memory.maxScore.toFixed(2)}
        </span>
      </div>
      {memoryItems.length > 0 ? (
        <div className="mt-1.5 space-y-1">
          {memoryItems.map((item) => (
            <div key={item.id} className="text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {item.source}
              </span>{" "}
              ({item.score.toFixed(2)}) {item.text}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-1.5 text-[11px] text-muted-foreground">
          No memory evidence matched.
        </div>
      )}
      {traces.length > 0 && (
        <div className="mt-2 space-y-1 border-t border-border/40 pt-2">
          {traces.map((trace) => (
            <div
              key={trace.nodeId}
              className="text-[10px] text-muted-foreground"
            >
              <span className="font-medium text-foreground/80">Trace:</span>{" "}
              {trace.relationPath?.join(" -> ") || trace.nodeId} ·{" "}
              {trace.whySelected}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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

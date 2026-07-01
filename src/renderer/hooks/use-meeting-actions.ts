import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DetectedAction,
  DetectedActionIntent,
  DetectedActionKind,
  DetectedActionRouting,
  DetectedActionStatus,
  DetectedActionDispatchResponse,
  MeetingActionsResponse,
} from "../../shared/types";

// Query keys
export const meetingActionKeys = {
  all: ["meeting-actions"] as const,
  list: (meetingId: string | null) =>
    [...meetingActionKeys.all, "list", meetingId] as const,
};

// ─── Phase 1: mock provider ──────────────────────────────────────────
// The post-meeting Haiku detection pass lives in meeting-service (backend).
// Until its IPC surface (`window.collabute.meetingActions.list`) is wired
// in Phase 5, this hook serves a deterministic mock so the UI can be built
// and reviewed standalone. Flip USE_MOCK to false once the bridge exists.
const USE_MOCK = true;

function buildMockActions(meetingId: string): MeetingActionsResponse {
  const createdAt = "2026-06-22T14:42:00.000Z";
  const actions: DetectedAction[] = [
    {
      id: "act_commit_1",
      meetingId,
      intent: "COMMITMENT",
      confidence: 0.94,
      routing: "DIRECT",
      status: "PENDING",
      span: {
        segmentId: "seg_0431",
        startTime: 271,
        endTime: 279,
        quote:
          "I'll have the final onboarding spec written up and shared with engineering by Friday.",
      },
      overviewRef: "commitment",
      proposal: {
        kind: "CREATE_TASK",
        title: "Write final onboarding spec & share with engineering",
        destination: "linear",
        providerType: "LINEAR",
        assigneeName: "Maya Adeyemi",
        dueDate: "2026-06-27",
      },
      createdAt,
    },
    {
      id: "act_decision_1",
      meetingId,
      intent: "DECISION",
      confidence: 0.88,
      routing: "DIRECT",
      status: "PENDING",
      span: {
        segmentId: "seg_0548",
        startTime: 348,
        endTime: 360,
        quote:
          "Let's go with Clerk instead of building it ourselves. That's final.",
      },
      overviewRef: "decision",
      proposal: {
        kind: "LOG_DECISION",
        title: "Adopt Clerk for authentication",
      },
      createdAt,
    },
    {
      id: "act_question_1",
      meetingId,
      intent: "OPEN_QUESTION",
      confidence: 0.61,
      routing: "CHAT",
      status: "PENDING",
      span: {
        segmentId: "seg_0702",
        startTime: 422,
        endTime: 431,
        quote: "What's our actual budget ceiling for the Q3 infra spend?",
      },
      overviewRef: "open-question",
      proposal: {
        kind: "ASK_AI",
        title: "Find the Q3 infra budget ceiling",
      },
      createdAt,
    },
    {
      id: "act_followup_1",
      meetingId,
      intent: "FOLLOW_UP",
      confidence: 0.79,
      routing: "DIRECT",
      status: "PENDING",
      span: {
        segmentId: "seg_0820",
        startTime: 500,
        endTime: 508,
        quote: "We should loop Priya in on this before we finalize.",
      },
      overviewRef: "follow-up",
      proposal: {
        kind: "SEND_MESSAGE",
        title: "Loop Priya in on billing integration",
        destination: "slack",
        channel: "#q3-roadmap",
        recipientName: "Priya",
      },
      createdAt,
    },
    {
      id: "act_reference_1",
      meetingId,
      intent: "REFERENCE",
      confidence: 0.83,
      routing: "DIRECT",
      status: "EXECUTED",
      span: {
        segmentId: "seg_0915",
        startTime: 555,
        endTime: 562,
        quote: "The current free tier caps at 100 requests/sec.",
      },
      proposal: {
        kind: "SAVE_NOTE",
        title: "Free tier caps at 100 req/sec",
      },
      createdAt,
    },
  ];

  return {
    meetingId,
    actions,
    detectedAt: createdAt,
    model: "claude-haiku-4-5",
  };
}

/** Fetch the smart-action map for a meeting. */
export function useMeetingActions(meetingId: string | null) {
  return useQuery({
    queryKey: meetingActionKeys.list(meetingId),
    queryFn: async (): Promise<MeetingActionsResponse> => {
      if (!meetingId) {
        return { meetingId: "", actions: [], detectedAt: null, model: null };
      }
      if (USE_MOCK) {
        return buildMockActions(meetingId);
      }
      return window.collabute.meetingActions.list(meetingId);
    },
    enabled: Boolean(meetingId),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

// ─── On-demand detection (single call for an arbitrary selection) ────
// Lightweight heuristic classifier standing in for the backend Haiku call
// (Phase 5 swaps in `window.collabute.meetingActions.detectSelection`).
// This is the ONLY path that runs per user gesture — never on every drag.
function classifySelection(text: string): {
  intent: DetectedActionIntent;
  kind: DetectedActionKind;
  routing: DetectedActionRouting;
  title: string;
} {
  const t = text.toLowerCase();
  const title = text.trim().replace(/\s+/g, " ").slice(0, 90);
  if (
    /\b(i'?ll|we'?ll|i will|we will|let me|i can|on it)\b/.test(t) ||
    /\bby (mon|tue|wed|thu|fri|sat|sun|tomorrow|eod|end of)/.test(t)
  ) {
    return { intent: "COMMITMENT", kind: "CREATE_TASK", routing: "DIRECT", title };
  }
  if (/\b(decided|let'?s go with|we'?ll use|that'?s final|agreed on|go with)\b/.test(t)) {
    return { intent: "DECISION", kind: "LOG_DECISION", routing: "DIRECT", title };
  }
  if (/[?]\s*$/.test(text) || /^(what|why|how|when|who|where|should we|do we|is there)\b/.test(t)) {
    return { intent: "OPEN_QUESTION", kind: "ASK_AI", routing: "CHAT", title };
  }
  if (/\b(loop|follow up|ping|reach out|notify|let .* know|tell|cc)\b/.test(t)) {
    return { intent: "FOLLOW_UP", kind: "SEND_MESSAGE", routing: "DIRECT", title };
  }
  return { intent: "REFERENCE", kind: "SAVE_NOTE", routing: "DIRECT", title };
}

/**
 * Detect an action from an arbitrary transcript selection. Fires one
 * detection call, then inserts the result into the action map so it shows
 * up everywhere a pre-computed action would (marker + overview row).
 */
export function useDetectSelectionAction(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      text: string;
      segmentId?: string | null;
      startTime?: number | null;
    }): Promise<DetectedAction> => {
      if (!USE_MOCK) {
        return window.collabute.meetingActions.detectSelection(
          meetingId ?? "",
          input
        );
      }
      const { intent, kind, routing, title } = classifySelection(input.text);
      return {
        id: `act_ondemand_${Date.now()}`,
        meetingId: meetingId ?? "",
        intent,
        confidence: 0.7,
        routing,
        status: "PENDING",
        span: {
          segmentId: input.segmentId ?? null,
          startTime: input.startTime ?? null,
          endTime: null,
          quote: input.text.trim(),
        },
        proposal: { kind, title },
        createdAt: new Date().toISOString(),
      };
    },
    onSuccess: (action) => {
      queryClient.setQueryData<MeetingActionsResponse>(
        meetingActionKeys.list(meetingId),
        (prev) =>
          prev
            ? { ...prev, actions: [action, ...prev.actions] }
            : {
                meetingId: meetingId ?? "",
                actions: [action],
                detectedAt: null,
                model: "on-demand",
              }
      );
    },
  });
}

function patchActionStatus(
  queryClient: ReturnType<typeof useQueryClient>,
  meetingId: string | null,
  actionId: string,
  status: DetectedActionStatus
) {
  queryClient.setQueryData<MeetingActionsResponse>(
    meetingActionKeys.list(meetingId),
    (prev) =>
      prev
        ? {
            ...prev,
            actions: prev.actions.map((a) =>
              a.id === actionId ? { ...a, status } : a
            ),
          }
        : prev
  );
}

/**
 * Approve → dispatch an action to its destination pipeline (task / Slack /
 * note / decision / chat). Optimistically marks EXECUTED, reverts on failure.
 */
export function useDispatchMeetingAction(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      action: DetectedAction
    ): Promise<DetectedActionDispatchResponse> => {
      if (USE_MOCK) {
        return { success: true, status: "EXECUTED" };
      }
      return window.collabute.meetingActions.dispatch(meetingId ?? "", action);
    },
    onMutate: (action) => {
      patchActionStatus(queryClient, meetingId, action.id, "EXECUTED");
    },
    onError: (_error, action) => {
      patchActionStatus(queryClient, meetingId, action.id, "PENDING");
    },
    onSuccess: (result, action) => {
      if (!result.success) {
        patchActionStatus(queryClient, meetingId, action.id, "PENDING");
      }
    },
  });
}

/**
 * Optimistically set an action's status in the cache. Used by the
 * dismiss flow (and approve before dispatch wiring).
 */
export function useSetMeetingActionStatus(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      actionId: string;
      status: DetectedActionStatus;
    }) => input,
    onMutate: ({ actionId, status }) => {
      queryClient.setQueryData<MeetingActionsResponse>(
        meetingActionKeys.list(meetingId),
        (prev) =>
          prev
            ? {
                ...prev,
                actions: prev.actions.map((a) =>
                  a.id === actionId ? { ...a, status } : a
                ),
              }
            : prev
      );
    },
  });
}

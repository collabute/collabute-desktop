import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DetectedAction,
  DetectedActionStatus,
  DetectedActionDispatchResponse,
  MeetingActionsResponse,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ADVANCED_FEATURE_EVENTS } from "@renderer/lib/analytics/events";
import { scheduleKeys } from "@renderer/features/schedules/hooks/use-schedule-queries";
import { meetingTrailKeys } from "@renderer/features/meetings/hooks/use-meeting-trail";

// Query keys
export const meetingActionKeys = {
  all: ["meeting-actions"] as const,
  list: (meetingId: string | null) =>
    [...meetingActionKeys.all, "list", meetingId] as const,
};

/**
 * Fetch the smart-action map for a meeting. Detection runs in
 * meeting-service (post-meeting batch pass + rolling live pass); this reads
 * the persisted map via the gateway. The main-process handler fails soft to
 * an empty map when offline or unauthenticated.
 */
export function useMeetingActions(meetingId: string | null) {
  return useQuery({
    queryKey: meetingActionKeys.list(meetingId),
    queryFn: async (): Promise<MeetingActionsResponse> => {
      if (!meetingId) {
        return { meetingId: "", actions: [], detectedAt: null, model: null };
      }
      return window.collabute.meetingActions.list(meetingId);
    },
    enabled: Boolean(meetingId),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

/**
 * Detect an action from an arbitrary transcript selection. Fires one
 * backend detection call (persisted server-side), then inserts the result
 * into the action map so it shows up everywhere a pre-computed action would
 * (marker + overview row).
 */
export function useDetectSelectionAction(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      text: string;
      segmentId?: string | null;
      startTime?: number | null;
    }): Promise<DetectedAction> => {
      if (!meetingId) {
        throw new Error("No meeting selected");
      }
      return window.collabute.meetingActions.detectSelection(meetingId, input);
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
                detectedAt: action.createdAt,
                model: null,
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
 * note / decision / chat). Shows the action as running while the request is
 * in flight, then done, or back where it was on failure. The dispatch
 * response carries kind-specific results (e.g. `chatPrompt` for ASK_AI) —
 * react to those in the caller's `onSuccess`.
 */
export function useDispatchMeetingAction(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      action: DetectedAction
    ): Promise<DetectedActionDispatchResponse> => {
      return window.collabute.meetingActions.dispatch(meetingId ?? "", action);
    },
    onMutate: (action) => {
      patchActionStatus(queryClient, meetingId, action.id, "DISPATCHING");
      return { previousStatus: action.status };
    },
    onError: (_error, action, context) => {
      patchActionStatus(
        queryClient,
        meetingId,
        action.id,
        context?.previousStatus ?? "PENDING"
      );
    },
    onSuccess: (result, action, context) => {
      if (!result.success) {
        // "Already running" keeps the running state; anything else reverts.
        patchActionStatus(
          queryClient,
          meetingId,
          action.id,
          result.status === "DISPATCHING"
            ? "DISPATCHING"
            : (context?.previousStatus ?? "PENDING")
        );
        if (
          action.proposal.kind === "CREATE_SCHEDULE" ||
          action.proposal.kind === "CREATE_CALENDAR_EVENT"
        ) {
          trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_FAILED, {
            source: "meeting_smart_action",
            kind: action.proposal.kind,
            error: result.error ?? "unknown",
          });
        }
        return;
      }

      patchActionStatus(queryClient, meetingId, action.id, "EXECUTED");
      // A ticket, message or routine is a new step on the meeting trail.
      void queryClient.invalidateQueries({
        queryKey: meetingTrailKeys.detail(meetingId),
      });

      if (
        action.proposal.kind === "CREATE_SCHEDULE" ||
        action.proposal.kind === "CREATE_CALENDAR_EVENT"
      ) {
        trackEvent(ADVANCED_FEATURE_EVENTS.AUTOMATION_CREATED, {
          source: "meeting_smart_action",
          kind: action.proposal.kind,
          scheduleId: result.scheduleId,
          calendarEventId: result.calendarEventId,
        });
      }
      if (action.proposal.kind === "CREATE_SCHEDULE") {
        void queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
      }
    },
  });
}

/**
 * Set an action's status (dismiss / un-dismiss). Optimistic cache patch,
 * persisted via the backend; reverts on failure.
 */
export function useSetMeetingActionStatus(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      actionId: string;
      status: DetectedActionStatus;
    }) => {
      return window.collabute.meetingActions.setStatus(
        meetingId ?? "",
        input.actionId,
        input.status
      );
    },
    // Reverts patch only this action back, so several status changes in
    // flight at once (dismissing a group of duplicates) can't undo each other.
    onMutate: ({ actionId, status }) => {
      const previousStatus = queryClient
        .getQueryData<MeetingActionsResponse>(meetingActionKeys.list(meetingId))
        ?.actions.find((a) => a.id === actionId)?.status;
      patchActionStatus(queryClient, meetingId, actionId, status);
      return { previousStatus };
    },
    onError: (_error, { actionId }, context) => {
      if (context?.previousStatus) {
        patchActionStatus(
          queryClient,
          meetingId,
          actionId,
          context.previousStatus
        );
      }
    },
    onSuccess: (result, { actionId }, context) => {
      if (!result.success && context?.previousStatus) {
        patchActionStatus(
          queryClient,
          meetingId,
          actionId,
          context.previousStatus
        );
      }
    },
  });
}

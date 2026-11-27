import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Chat01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  HashtagIcon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { DetectedAction } from "@shared/types";
import {
  useMeetingActions,
  useSetMeetingActionStatus,
  useDispatchMeetingAction,
} from "@renderer/hooks";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import {
  INTENT_TONE,
  KIND_DISPLAY,
} from "@renderer/features/meetings/lib/meeting-action-display";
import {
  meetingActionSuccessLabel,
  notifyDispatchResult,
} from "@renderer/features/meetings/lib/meeting-action-dispatch";
import type { MeetingActionFeedback } from "@renderer/features/meetings/lib/meeting-action-dispatch";
import { matchRoutineForMeetingAction } from "@renderer/features/schedules/lib/routines";
import {
  groupDuplicateActions,
  type DetectedActionGroup,
} from "@shared/lib/detected-action-dedupe";

interface MeetingSmartActionsProps {
  meetingId: string;
  /** Jump to the source moment in the transcript. */
  onViewTranscriptFocus?: (action: DetectedAction) => void;
  /** Open the meeting AI chat pre-seeded with a prompt (ASK_AI dispatches). */
  onAskAI?: (prompt: string) => void;
}

function subtitleFor(action: DetectedAction): string {
  const p = action.proposal;
  const parts: string[] = [KIND_DISPLAY[p.kind]?.label ?? ""];
  if (p.kind === "SEND_MESSAGE") {
    if (p.recipientName) parts.push(`@${p.recipientName.replace(/^@/, "")}`);
    if (p.channel) parts.push(p.channel);
    else if (p.destination) parts.push(p.destination);
  } else if (p.kind === "ASK_AI") {
    parts.push(action.routing === "CHAT" ? "fuzzy · opens chat" : "opens chat");
  } else if (p.kind === "LOG_DECISION") {
    parts.push("attach to meeting");
  } else if (p.kind === "SAVE_NOTE") {
    parts.push("in meeting");
  } else if (p.kind === "CREATE_SCHEDULE") {
    const matched = matchRoutineForMeetingAction({
      kind: p.kind,
      intent: action.intent,
      scheduleKind: p.scheduleKind,
    });
    if (matched) parts.push(matched.name);
    if (p.runAt) parts.push("one-shot");
    if (p.rrule) parts.push("recurring");
  }
  return parts.filter(Boolean).join(" · ");
}

export function MeetingSmartActions({
  meetingId,
  onViewTranscriptFocus,
  onAskAI,
}: MeetingSmartActionsProps) {
  const { data } = useMeetingActions(meetingId);
  const setStatus = useSetMeetingActionStatus(meetingId);
  const dispatch = useDispatchMeetingAction(meetingId);
  const [actionFeedback, setActionFeedback] = useState<{
    actionId: string;
    feedback: Exclude<MeetingActionFeedback, null>;
  } | null>(null);

  // Every detected action, duplicates collapsed, dismissed ones hidden.
  const groups = useMemo(
    () =>
      groupDuplicateActions(data?.actions ?? []).filter(
        (group) => group.primary.status !== "DISMISSED"
      ),
    [data?.actions]
  );

  if (groups.length === 0) {
    return null;
  }

  const pendingCount = groups.filter(
    (group) => group.primary.status === "PENDING"
  ).length;

  // Approve dispatches to the destination pipeline; dismiss persists via
  // the backend. Both are optimistic with revert-on-failure in the hooks.
  const handleApprove = (action: DetectedAction) => {
    setActionFeedback(null);
    dispatch.mutate(action, {
      onSuccess: (result) => {
        const feedback = notifyDispatchResult(action, result, onAskAI);
        if (feedback) setActionFeedback({ actionId: action.id, feedback });
      },
      onError: (error) =>
        setActionFeedback({
          actionId: action.id,
          feedback: {
            tone: "error",
            message:
              error instanceof Error
                ? error.message
                : t("Couldn't complete the action"),
          },
        }),
    });
  };
  // Dismiss the shown action and every pending duplicate behind it, so the
  // next one in line doesn't take its place.
  const handleDismiss = (group: DetectedActionGroup) => {
    for (const member of group.members) {
      if (member.id === group.primary.id || member.status === "PENDING") {
        setStatus.mutate({ actionId: member.id, status: "DISMISSED" });
      }
    }
  };

  return (
    <section className="space-y-4 border-t border-border pt-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-eyebrow text-foreground">
              {t("Smart actions")}
            </h3>
            <span className="font-mono text-caption text-muted-foreground">
              {pendingCount}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t("Spotted in the conversation. Confirm to act on them.")}
          </p>
        </div>
        <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent/12 px-2 text-micro font-medium uppercase tracking-[0.08em] text-lavender">
          {t("Drafted by Collabute")}
        </span>
      </div>

      <div className="space-y-3">
        {groups.map((group) => {
          const action = group.primary;
          const display = KIND_DISPLAY[action.proposal.kind];
          const tone = INTENT_TONE[action.intent];
          if (!display) return null;
          const isDone =
            action.status === "EXECUTED" || action.status === "APPROVED";
          const isRunning = action.status === "DISPATCHING";
          const statusLabel = isDone
            ? (meetingActionSuccessLabel(action.proposal.kind) ?? t("Done"))
            : isRunning
              ? t("Working on it…")
              : display.label;
          const feedback =
            actionFeedback?.actionId === action.id
              ? actionFeedback.feedback
              : null;
          const showFeedback = Boolean(
            feedback && (!isDone || feedback.tone === "error")
          );

          return (
            <div
              key={action.id}
              className="rounded-[16px] border border-border bg-card p-4 transition-colors hover:border-foreground/20"
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    isDone ? "bg-success/10 text-success" : tone.chipBg
                  )}
                >
                  <HugeiconsIcon
                    icon={isDone ? CheckmarkCircle01Icon : display.icon}
                    size={18}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "text-micro font-bold uppercase tracking-widest",
                        isDone ? "text-success" : tone.text
                      )}
                    >
                      {statusLabel}
                    </span>
                    {!isDone && (
                      <span className="truncate text-micro text-muted-foreground">
                        {subtitleFor(action)}
                      </span>
                    )}
                  </div>
                  <h4 className="mt-1 text-sm font-medium text-foreground">
                    {action.proposal.title}
                  </h4>
                  {action.span.quote && !isDone && (
                    <button
                      type="button"
                      onClick={() => onViewTranscriptFocus?.(action)}
                      className="mt-1 block max-w-full truncate text-start text-xs italic text-muted-foreground hover:text-foreground"
                      title={t("View source in transcript")}
                    >
                      “{action.span.quote}”
                    </button>
                  )}
                  {action.proposal.channel && !isDone && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted/40 px-2 text-micro font-medium text-muted-foreground">
                        <HugeiconsIcon icon={HashtagIcon} size={11} />
                        {action.proposal.channel.replace(/^#/, "")}
                      </span>
                    </div>
                  )}
                </div>

                {!isDone && !isRunning && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleApprove(action)}
                      className={cn("rounded-full", display.buttonClass)}
                    >
                      {display.isChat ? (
                        <HugeiconsIcon icon={Chat01Icon} size={14} />
                      ) : null}
                      {display.verb}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => handleDismiss(group)}
                      className="rounded-full text-muted-foreground"
                      aria-label={t("Dismiss")}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={14} />
                    </Button>
                  </div>
                )}
              </div>
              {showFeedback && feedback ? (
                <InlineNotice tone={feedback.tone} className="mt-3">
                  {feedback.message}
                </InlineNotice>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

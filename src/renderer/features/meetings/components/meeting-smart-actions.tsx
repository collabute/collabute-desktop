import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Chat01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  HashtagIcon,
  Brain03Icon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { DetectedAction } from "@shared/types";
import {
  useMeetingActions,
  useSetMeetingActionStatus,
  useDispatchMeetingAction,
} from "@renderer/hooks";
import { Badge } from "@renderer/components/ui/badge";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import {
  INTENT_TONE,
  KIND_DISPLAY,
} from "@renderer/features/meetings/lib/meeting-action-display";
import { notifyDispatchResult } from "@renderer/features/meetings/lib/meeting-action-dispatch";
import type { MeetingActionFeedback } from "@renderer/features/meetings/lib/meeting-action-dispatch";
import { matchRoutineForMeetingAction } from "@renderer/features/schedules/lib/routines";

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

  // Everything except task creation (handled elsewhere) and dismissed items.
  const actions = useMemo(
    () =>
      (data?.actions ?? []).filter(
        (a) => a.proposal.kind !== "CREATE_TASK" && a.status !== "DISMISSED"
      ),
    [data?.actions]
  );

  if (actions.length === 0) {
    return null;
  }

  const pendingCount = actions.filter((a) => a.status === "PENDING").length;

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
                : "Couldn't complete the action",
          },
        }),
    });
  };
  const handleDismiss = (action: DetectedAction) => {
    setStatus.mutate({ actionId: action.id, status: "DISMISSED" });
  };

  return (
    <section className="space-y-3 border-t border-border/60 pt-5">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <HugeiconsIcon icon={Brain03Icon} size={24} weight="fill" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">Smart actions</h3>
          <p className="text-xs text-muted-foreground">
            Detected from this meeting — review and confirm.
          </p>
        </div>
        <Badge
          variant="outline"
          className="ml-auto h-5 shrink-0 rounded border-border/70 bg-muted/35 px-2 py-0 text-[10px] font-medium text-muted-foreground"
        >
          {pendingCount}
        </Badge>
      </div>

      <div className="space-y-3">
        {actions.map((action) => {
          const display = KIND_DISPLAY[action.proposal.kind];
          const tone = INTENT_TONE[action.intent];
          if (!display) return null;
          const isDone =
            action.status === "EXECUTED" || action.status === "APPROVED";

          return (
            <div
              key={action.id}
              className={cn(
                "rounded-xl border border-border bg-card p-4 transition-colors hover:border-accent/40",
                isDone && "opacity-70"
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    isDone ? "bg-emerald-500/10 text-emerald-400" : tone.chipBg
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
                        "text-[10px] font-bold uppercase tracking-widest",
                        isDone ? "text-muted-foreground" : tone.text
                      )}
                    >
                      {isDone ? "Done" : display.label}
                    </span>
                    {!isDone && (
                      <span className="truncate text-[10px] text-muted-foreground">
                        {subtitleFor(action)}
                      </span>
                    )}
                  </div>
                  <h4
                    className={cn(
                      "mt-1 text-sm font-medium text-foreground",
                      isDone &&
                        "text-foreground/80 line-through decoration-border"
                    )}
                  >
                    {action.proposal.title}
                  </h4>
                  {action.span.quote && !isDone && (
                    <button
                      type="button"
                      onClick={() => onViewTranscriptFocus?.(action)}
                      className="mt-1 block max-w-full truncate text-left text-xs italic text-muted-foreground hover:text-foreground"
                      title="View source in transcript"
                    >
                      “{action.span.quote}”
                    </button>
                  )}
                  {action.proposal.channel && !isDone && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted/40 px-2 text-[10px] font-medium text-muted-foreground">
                        <HugeiconsIcon icon={HashtagIcon} size={11} />
                        {action.proposal.channel.replace(/^#/, "")}
                      </span>
                    </div>
                  )}
                </div>

                {!isDone && (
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
                      onClick={() => handleDismiss(action)}
                      className="rounded-full text-muted-foreground"
                      aria-label="Dismiss"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={14} />
                    </Button>
                  </div>
                )}
                {isDone && (
                  <span className="shrink-0 text-emerald-400">
                    <HugeiconsIcon icon={CheckmarkCircle01Icon} size={18} />
                  </span>
                )}
              </div>
              {actionFeedback?.actionId === action.id ? (
                <InlineNotice
                  tone={actionFeedback.feedback.tone}
                  className="mt-3"
                >
                  {actionFeedback.feedback.message}
                </InlineNotice>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

import { t } from "@renderer/lib/i18n";
import { useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { cn } from "@renderer/lib/utils";
import {
  useAnswerPrepQuestion,
  useMeetingPrepReport,
  usePrepareMeetingPrep,
} from "@renderer/features/meetings/hooks/use-meeting-prep-report";
import {
  resolvePrepSlotState,
  type PrepSlotState,
} from "@renderer/features/meetings/lib/prep-slot-state";
import { MeetingPrepNote, PREP_CARD_CLASS } from "./meeting-prep-note";

const CLOCK_TICK_MS = 60_000;

interface MeetingPrepSlotProps {
  meetingId: string;
  calendarEventId: string | null;
  startAt: string | null;
  isUpcoming: boolean;
  onAsk: (selection: string) => void;
  onOpenSource?: (meetingId: string) => void;
}

/** Key by meeting id so mutation state never carries across meetings. */
export function MeetingPrepSlot({
  meetingId,
  calendarEventId,
  startAt,
  isUpcoming,
  onAsk,
  onOpenSource,
}: MeetingPrepSlotProps) {
  const { data: report, isLoading } = useMeetingPrepReport(
    meetingId,
    calendarEventId
  );
  const prepare = usePrepareMeetingPrep(meetingId);
  const answer = useAnswerPrepQuestion(meetingId);
  const now = useMinuteClock(isUpcoming && !report);
  const prepareError = prepare.error
    ? cleanIpcErrorMessage(prepare.error)
    : null;

  const state = resolvePrepSlotState({
    report,
    isLoading,
    isPreparing: prepare.isPending,
    prepareError,
    calendarEventId,
    isUpcoming,
    startAt,
    now,
  });

  if (state.kind === "hidden") return null;

  if (state.kind === "ready") {
    const eventId = state.report.calendarEventId;
    return (
      <MeetingPrepNote
        report={state.report}
        onAsk={onAsk}
        onOpenSource={onOpenSource}
        defaultCollapsed={!isUpcoming}
        onAnswer={async (text) => {
          await answer.mutateAsync({ calendarEventId: eventId, answer: text });
        }}
        regenerate={
          isUpcoming
            ? {
                run: () =>
                  prepare.mutate({
                    calendarEventId: eventId,
                    regenerate: true,
                  }),
                isPending: prepare.isPending,
                error: prepareError,
              }
            : null
        }
      />
    );
  }

  return (
    <div className={cn("mb-5", PREP_CARD_CLASS)}>
      <p className="mb-2 text-xs text-muted-foreground">
        {t("Before this meeting")}
      </p>
      <PrepPlaceholderBody
        state={state}
        onPrepare={(eventId) =>
          prepare.mutate({ calendarEventId: eventId, regenerate: false })
        }
      />
    </div>
  );
}

function PrepPlaceholderBody({
  state,
  onPrepare,
}: {
  state: Exclude<PrepSlotState, { kind: "hidden" | "ready" }>;
  onPrepare: (calendarEventId: string) => void;
}) {
  switch (state.kind) {
    case "generating":
      return (
        <p
          aria-live="polite"
          className="animate-pulse text-sm text-muted-foreground"
        >
          {t("Reading past meetings and open work…")}
        </p>
      );
    case "scheduled":
      return (
        <PrepareNowPrompt
          message="Prep lands about 10 minutes before it starts."
          onClick={() => onPrepare(state.calendarEventId)}
        />
      );
    case "not-ready":
      return (
        <PrepareNowPrompt
          message={t("No prep yet.")}
          onClick={() => onPrepare(state.calendarEventId)}
        />
      );
    case "failed":
      return (
        <div className="space-y-2">
          <InlineNotice tone="error">{state.message}</InlineNotice>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onPrepare(state.calendarEventId)}
          >
            {t("Try again")}
          </Button>
        </div>
      );
  }
}

function PrepareNowPrompt({
  message,
  onClick,
}: {
  message: string;
  onClick: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <p className="flex-1 text-sm text-foreground">{message}</p>
      <Button type="button" size="sm" variant="outline" onClick={onClick}>
        {t("Prepare now")}
      </Button>
    </div>
  );
}

function useMinuteClock(isActive: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isActive) return;
    const id = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, [isActive]);
  return now;
}

import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { useMeetingPrepReport } from "@renderer/features/meetings/hooks/use-meeting-prep-report";
import { cn } from "@renderer/lib/utils";
import { PREP_CARD_CLASS } from "./meeting-prep-note";

const GOAL_OUTCOME_PROMPT =
  "Did this meeting get me what I wanted going in? Point to what was said.";

interface MeetingPrepGoalRecapProps {
  meetingId: string;
  calendarEventId: string | null;
  onAskOutcome: (prompt: string) => void;
  className?: string;
}

/** The prep report is owner-scoped, so only the owner ever sees their goal here. */
export function MeetingPrepGoalRecap({
  meetingId,
  calendarEventId,
  onAskOutcome,
  className,
}: MeetingPrepGoalRecapProps) {
  const { data: report } = useMeetingPrepReport(meetingId, calendarEventId);
  const goal = report?.mode === "question" ? report.answer?.trim() : null;
  if (!goal) return null;

  return (
    <section className={cn(PREP_CARD_CLASS, className)}>
      <p className="text-xs text-muted-foreground">
        {t("What you wanted from this meeting")}
      </p>
      <div className="mt-1 flex items-start gap-3">
        <p className="flex-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
          {goal}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onAskOutcome(GOAL_OUTCOME_PROMPT)}
        >
          {t("Did I get it?")}
        </Button>
      </div>
    </section>
  );
}

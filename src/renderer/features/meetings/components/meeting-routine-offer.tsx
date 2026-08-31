import { useEffect, useRef, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { useRoutinePreview } from "@renderer/features/schedules/hooks/use-routine-preview";
import { RoutineCtas } from "@renderer/features/schedules/components/routine-ctas";
import { RoutineBrief } from "@renderer/features/schedules/components/routine-brief";
import {
  buildTryNowPrompt,
  getRoutineById,
  type RoutineDefinition,
} from "@renderer/features/schedules/lib/routines";

interface MeetingRoutineOfferProps {
  meetingId: string;
  meetingTitle?: string | null;
  kind: "prep" | "follow-up";
  onStarted?: (scheduleId: string) => void;
}

function routineForKind(kind: MeetingRoutineOfferProps["kind"]): RoutineDefinition | null {
  return getRoutineById(
    kind === "prep" ? "pre-meeting-brief" : "follow-up-reminder"
  ) ?? null;
}

export function MeetingRoutineOffer({
  meetingId,
  meetingTitle,
  kind,
  onStarted,
}: MeetingRoutineOfferProps) {
  const routine = routineForKind(kind);
  const preview = useRoutinePreview();
  const runPreview = preview.run;
  const [kept, setKept] = useState(false);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (kind !== "prep" || !routine || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void runPreview(
      buildTryNowPrompt(routine, {
        meetingId,
        meetingTitle: meetingTitle?.trim() || undefined,
      }),
      { meetingId }
    );
  }, [kind, meetingId, meetingTitle, runPreview, routine]);

  if (!routine || kept) return null;

  const hasPreview = preview.status === "running" || preview.status === "done";

  return (
    <section className="rounded-xl border border-border/60 bg-card/20 px-4 py-3.5">
      <div className="space-y-1">
        <p className="text-[13px] font-medium text-foreground">{routine.name}</p>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          {routine.job}
        </p>
      </div>

      {preview.status === "error" ? (
        <InlineNotice tone="error" className="mt-3">
          {preview.error}
        </InlineNotice>
      ) : null}

      {hasPreview && preview.text ? (
        <RoutineBrief
          className="mt-3"
          text={preview.text}
          streaming={preview.status === "running"}
        />
      ) : preview.status === "running" ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          Reading last notes and open work…
        </p>
      ) : null}

      <div className="mt-3">
        {preview.status === "done" ? (
          <RoutineCtas
            routine={routine}
            onStarted={onStarted}
            onStartSuccess={() => setKept(true)}
          />
        ) : preview.status === "idle" || preview.status === "error" ? (
          <Button
            type="button"
            size="sm"
            onClick={() =>
              void preview.run(
                buildTryNowPrompt(routine, {
                  meetingId,
                  meetingTitle: meetingTitle?.trim() || undefined,
                }),
                { meetingId }
              )
            }
          >
            {kind === "prep" ? "Prep this meeting" : "Draft a follow-up"}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

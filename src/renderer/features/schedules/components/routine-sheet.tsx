import { useEffect, useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import {
  ROUTINE_SCOPE_LABEL,
  buildTryNowPrompt,
} from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";
import { formatScheduleSpec } from "@renderer/features/schedules/lib/schedule-display";
import { useRoutinePreview } from "@renderer/features/schedules/hooks/use-routine-preview";
import { RoutineBrief } from "./routine-brief";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { RoutineCtas } from "./routine-ctas";

interface RoutineSheetProps {
  routine: RoutineDefinition | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted?: (scheduleId: string) => void;
  meetingId?: string;
  meetingTitle?: string;
}

export function RoutineSheet({
  routine,
  open,
  onOpenChange,
  onStarted,
  meetingId,
  meetingTitle,
}: RoutineSheetProps) {
  const [isStarting, setIsStarting] = useState(false);
  const preview = useRoutinePreview();
  const resetPreview = preview.reset;

  useEffect(() => {
    if (!open) resetPreview();
  }, [open, resetPreview]);

  if (!routine) return null;

  const cadence = formatScheduleSpec(routine.buildSpec());
  const hasPreview = preview.status === "running" || preview.status === "done";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isStarting && !nextOpen) return;
        if (preview.status === "running" && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-[480px] overflow-y-auto p-0">
        <div className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/80">
              <img
                src={getRoutineThumbSrc(routine.id)}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <DialogHeader className="min-w-0 space-y-1">
              <DialogTitle>{routine.name}</DialogTitle>
              <DialogDescription>{routine.job}</DialogDescription>
            </DialogHeader>
          </div>

          <p className="text-[12px] text-muted-foreground">
            {ROUTINE_SCOPE_LABEL[routine.scope]} · {cadence}
          </p>

          {preview.status === "error" ? (
            <InlineNotice tone="error">{preview.error}</InlineNotice>
          ) : null}

          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
            {hasPreview ? (
              preview.text ? (
                <RoutineBrief
                  text={preview.text}
                  streaming={preview.status === "running"}
                />
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  Reading your meetings and tasks…
                </p>
              )
            ) : (
              <>
                <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Sample
                </p>
                <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-foreground/90">
                  {routine.sampleBrief}
                </p>
              </>
            )}
          </div>

          {preview.status === "done" ? (
            <RoutineCtas
              routine={routine}
              onStarted={onStarted}
              onStartSuccess={() => onOpenChange(false)}
              onBusyChange={setIsStarting}
            />
          ) : (
            <Button
              type="button"
              onClick={() =>
                void preview.run(
                  buildTryNowPrompt(routine, { meetingId, meetingTitle }),
                  { meetingId }
                )
              }
              disabled={preview.status === "running"}
              aria-busy={preview.status === "running"}
            >
              {preview.status === "running"
                ? "Running…"
                : meetingId
                  ? "Run on this meeting"
                  : routine.scope === "week"
                    ? "Run on this week"
                    : "Run with my data"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

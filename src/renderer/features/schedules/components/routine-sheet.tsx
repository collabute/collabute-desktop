import { useEffect, useState } from "react";
import type { RoutineDefinition } from "@renderer/features/schedules/lib/routines";
import {
  ROUTINE_SCOPE_LABEL,
  buildTryNowPrompt,
} from "@renderer/features/schedules/lib/routines";
import { getRoutineCoverSrc } from "@renderer/features/schedules/lib/routine-covers";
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
import { t } from "@renderer/lib/i18n";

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
      <DialogContent className="max-h-[85vh] max-w-[500px] overflow-y-auto p-0">
        <div className="relative aspect-[16/8] overflow-hidden bg-muted/40">
          <img
            src={getRoutineCoverSrc(routine.id)}
            alt=""
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-[var(--popover)]" />
        </div>
        <div className="-mt-6 space-y-4 px-6 pb-6">
          <DialogHeader className="relative min-w-0 space-y-1.5 text-start">
            <p className="text-eyebrow">
              {ROUTINE_SCOPE_LABEL[routine.scope]} · {cadence}
            </p>
            <DialogTitle className="font-display text-[26px] font-normal leading-tight tracking-[-0.02em]">
              {routine.name}
            </DialogTitle>
            <DialogDescription className="text-small leading-5">
              {routine.job}
            </DialogDescription>
          </DialogHeader>

          {preview.status === "error" ? (
            <InlineNotice tone="error">{preview.error}</InlineNotice>
          ) : null}

          <div className="rounded-[14px] border border-border bg-card px-4 py-3.5">
            {hasPreview ? (
              preview.text ? (
                <RoutineBrief
                  text={preview.text}
                  streaming={preview.status === "running"}
                />
              ) : (
                <p className="text-meta text-muted-foreground">
                  {t("Reading your meetings and tasks…")}
                </p>
              )
            ) : (
              <>
                <p className="text-eyebrow mb-2">{t("Sample brief")}</p>
                <p className="whitespace-pre-wrap text-small leading-[1.6] text-foreground/90">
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
              className="h-10 w-full rounded-full"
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
                ? t("Running…")
                : meetingId
                  ? t("Run on this meeting")
                  : routine.scope === "week"
                    ? t("Run on this week")
                    : t("Run with my data")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

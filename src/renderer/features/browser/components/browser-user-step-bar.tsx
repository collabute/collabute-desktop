import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import type { IconSvgElement } from "@renderer/lib/hugeicons";
import {
  Cursor01Icon,
  Login01Icon,
  PuzzleIcon,
  SecurityCheckIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import type { UserStepReason, UserStepState } from "@shared/types/browser";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";

const REASON_ICON: Record<UserStepReason, IconSvgElement> = {
  sign_in: Login01Icon,
  captcha: PuzzleIcon,
  verification: SecurityCheckIcon,
  other: UserCheck01Icon,
};

interface BrowserUserStepBarProps {
  step: UserStepState;
  onDone: () => void;
  onKeepControl: () => void;
  onStop: () => void;
}

/** Whole seconds left until `resumeAt`, ticking while a countdown runs. */
function useSecondsLeft(resumeAt: number | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!resumeAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [resumeAt]);
  return resumeAt ? Math.max(1, Math.ceil((resumeAt - now) / 1000)) : null;
}

function hintFor(step: UserStepState): string {
  const autoResume = step.autoResume !== false;
  if (step.takenOver) {
    return autoResume
      ? t("Collabute continues when you go to the next page or press Hand back.")
      : t("Collabute continues when you press Hand back.");
  }
  if (step.reason === "sign_in") return t("Collabute picks up automatically once you're in.");
  return autoResume
    ? t("Collabute continues when you go to the next page or press I'm done.")
    : t("Collabute continues when you press I'm done.");
}

/**
 * Shown instead of "Collabute is working" while the agent waits for a step
 * only the user can do, or after they took over. The page below stays live
 * and focused. Moving to another page counts down, then the agent continues.
 */
export function BrowserUserStepBar({
  step,
  onDone,
  onKeepControl,
  onStop,
}: BrowserUserStepBarProps) {
  const secondsLeft = useSecondsLeft(step.resumeAt);
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border-b border-lavender/25 bg-lavender/[0.09] px-3 py-2.5 animate-fade-in"
    >
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-lavender/15 text-lavender"
      >
        <HugeiconsIcon
          icon={step.takenOver ? Cursor01Icon : REASON_ICON[step.reason]}
          size={16}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p
          dir="auto"
          className="text-small font-medium leading-snug text-foreground"
        >
          {step.takenOver ? t("You're in control") : step.message}
        </p>
        <p className="mt-0.5 text-meta leading-snug text-muted-foreground">
          {secondsLeft !== null
            ? t("Continuing on this page in {seconds}s…", {
                seconds: secondsLeft,
              })
            : hintFor(step)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {secondsLeft !== null ? (
          <Button
            variant="outline"
            size="xs"
            className="rounded-full px-2.5"
            onClick={onKeepControl}
          >
            {t("Keep control")}
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="xs"
            className="rounded-full px-2.5"
            onClick={onStop}
          >
            {t("Stop")}
          </Button>
        )}
        <Button size="sm" className="rounded-full px-3" onClick={onDone}>
          {step.takenOver ? t("Hand back") : t("I'm done")}
        </Button>
      </div>
    </div>
  );
}

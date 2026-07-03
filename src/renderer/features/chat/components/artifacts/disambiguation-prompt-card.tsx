import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  CheckmarkCircle01Icon,
  NineCircleIcon,
} from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { DisambiguationPromptArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";

interface DisambiguationPromptCardProps {
  data: DisambiguationPromptArtifactData;
  onSelect?: (pendingId: string, optionId: string) => Promise<void>;
}

export function DisambiguationPromptCard({
  data,
  onSelect,
}: DisambiguationPromptCardProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(
    data.options[0]?.id ?? null
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const expired = useMemo(() => {
    const expiresAt = new Date(data.expiresAt).getTime();
    return Number.isFinite(expiresAt) && expiresAt < Date.now();
  }, [data.expiresAt]);

  const handleContinue = async () => {
    if (!onSelect || !selectedOptionId || expired) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSelect(data.pendingId, selectedOptionId);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Failed to apply selection. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-[20px] border border-border/70 bg-card/95 shadow-[0_12px_36px_rgba(0,0,0,0.12)]">
      <div className="border-b border-border/60 px-4 py-3.5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
              expired || data.error
                ? "border-amber-500/25 bg-amber-500/10 text-amber-300"
                : "border-accent/25 bg-accent/10 text-accent"
            )}
          >
            <HugeiconsIcon
              icon={expired || data.error ? NineCircleIcon : CheckmarkCircle01Icon}
              size={16}
            />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
              Clarify selection
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {data.title}
            </p>
            {data.description ? (
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {data.description}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-2 px-4 py-3.5">
        {data.options.map((option, index) => {
          const selected = selectedOptionId === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelectedOptionId(option.id)}
              disabled={expired || submitting}
              className={cn(
                "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                selected
                  ? "border-accent/35 bg-accent/10"
                  : "border-border/70 bg-muted/15 hover:border-border hover:bg-muted/25",
                (expired || submitting) && "cursor-not-allowed opacity-60"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                  selected
                    ? "border-accent/35 bg-accent/15 text-accent"
                    : "border-border/60 bg-background/70 text-muted-foreground"
                )}
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {option.label}
                </p>
                {option.description ? (
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {option.description}
                  </p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-background/70 px-4 py-3">
        <div className="text-[11px] text-muted-foreground">
          {expired
            ? "This question expired. Ask again if you still need to continue."
            : "Pick one option to continue the workflow."}
          {submitError ? (
            <span className="ml-2 text-destructive">{submitError}</span>
          ) : null}
        </div>
        <Button
          size="sm"
          className="rounded-full"
          onClick={handleContinue}
          disabled={!selectedOptionId || submitting || expired || !onSelect}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} />
          {submitting ? "Continuing..." : submitError ? "Retry" : "Continue"}
        </Button>
      </div>
    </div>
  );
}

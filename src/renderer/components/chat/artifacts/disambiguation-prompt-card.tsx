import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon, CheckmarkCircle01Icon, NineCircleIcon } from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { DisambiguationPromptArtifactData } from "../types";
import { Button } from "../../ui/button";
import { cn } from "../../../lib/utils";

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
      const message =
        error instanceof Error
          ? error.message
          : "Failed to apply selection. Please retry.";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <div className="flex items-start gap-2">
        {expired || data.error ? (
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 text-amber-400 shrink-0" />
        ) : (
          <HugeiconsIcon icon={CheckmarkCircle01Icon} className="mt-0.5 text-accent shrink-0" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{data.title}</p>
          {data.description ? (
            <p className="text-xs text-muted-foreground mt-1">
              {data.description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        {data.options.map((option) => (
          <button
            type="button"
            key={option.id}
            onClick={() => setSelectedOptionId(option.id)}
            className={cn(
              "w-full text-left rounded-lg border px-2.5 py-2 transition-colors",
              selectedOptionId === option.id
                ? "border-accent bg-accent/10"
                : "border-border bg-muted/20 hover:bg-muted/40"
            )}
            disabled={expired || submitting}
          >
            <p className="text-xs font-medium text-foreground truncate">
              {option.label}
            </p>
            {option.description ? (
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {option.description}
              </p>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {expired ? "Selection expired" : "Select one option to continue"}
        </span>
        {submitError ? (
          <span className="text-[11px] text-red-400">{submitError}</span>
        ) : null}
        <Button
          size="sm"
          className="h-7 px-2.5 text-xs"
          onClick={handleContinue}
          disabled={!selectedOptionId || submitting || expired || !onSelect}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} className="mr-1" />
          {submitting ? "Continuing..." : submitError ? "Retry" : "Continue"}
        </Button>
      </div>
    </div>
  );
}

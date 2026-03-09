import { useEffect, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Button } from "../../ui/button";
import { cn } from "../../../lib/utils";
import type { DisambiguationPromptArtifactData } from "../types";

interface DisambiguationAccordionProps {
  prompt: DisambiguationPromptArtifactData | null;
  disabled?: boolean;
  onSelect: (
    pendingId: string,
    optionId: string,
    optionLabel?: string
  ) => Promise<void>;
}

export function DisambiguationAccordion({
  prompt,
  disabled = false,
  onSelect,
}: DisambiguationAccordionProps) {
  const [expanded, setExpanded] = useState(true);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(
    prompt?.options?.[0]?.id ?? null
  );
  const [submitting, setSubmitting] = useState(false);
  const [dismissedPendingId, setDismissedPendingId] = useState<string | null>(
    null
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!prompt) return;
    setSelectedOptionId(prompt.options?.[0]?.id ?? null);
    setSubmitError(null);
  }, [prompt?.pendingId]);

  if (!prompt) return null;
  if (dismissedPendingId === prompt.pendingId) return null;

  const isExpired = new Date(prompt.expiresAt).getTime() < Date.now();

  const handleContinue = async () => {
    if (!selectedOptionId || submitting || disabled || isExpired) return;
    const selectedOption = prompt.options.find(
      (option) => option.id === selectedOptionId
    );
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSelect(prompt.pendingId, selectedOptionId, selectedOption?.label);
      setDismissedPendingId(prompt.pendingId);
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
    <div className="rounded-lg border border-border bg-card/90 backdrop-blur p-2 mb-2">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="w-full flex items-center justify-between gap-2 px-1 py-1.5 text-left"
      >
        <div>
          <p className="text-xs font-medium text-foreground">{prompt.title}</p>
          {prompt.description ? (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {prompt.description}
            </p>
          ) : null}
        </div>
        <CaretDownIcon
          className={cn(
            "text-muted-foreground transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>

      {expanded ? (
        <div className="space-y-2 pt-2">
          <div className="max-h-44 overflow-auto space-y-1.5 pr-1">
            {prompt.options.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setSelectedOptionId(option.id)}
                disabled={disabled || submitting || isExpired}
                className={cn(
                  "w-full rounded-md border px-2 py-1.5 text-left transition-colors",
                  selectedOptionId === option.id
                    ? "border-accent bg-accent/10"
                    : "border-border bg-muted/20 hover:bg-muted/40"
                )}
              >
                <p className="text-xs text-foreground truncate">
                  {option.label}
                </p>
                {option.description ? (
                  <p className="text-[11px] text-muted-foreground truncate">
                    {option.description}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">
              {isExpired
                ? "Selection expired. Ask again."
                : "Choose one and continue"}
            </span>
            {submitError ? (
              <span className="text-[11px] text-red-400">{submitError}</span>
            ) : null}
            <Button
              size="sm"
              className="h-7 px-2.5 text-xs"
              disabled={
                !selectedOptionId || submitting || disabled || isExpired
              }
              onClick={handleContinue}
            >
              {submitting
                ? "Continuing..."
                : submitError
                  ? "Retry"
                  : "Continue"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

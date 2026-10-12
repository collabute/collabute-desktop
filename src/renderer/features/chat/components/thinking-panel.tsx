import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { AiBrain01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { t } from "@renderer/lib/i18n";
import { formatThoughtDuration } from "../lib/chat-reasoning";

/** Collapses the blank-line runs the model emits between thinking blocks. */
function tidyReasoning(reasoning: string): string {
  return reasoning.trim().replace(/\n{3,}/g, "\n\n");
}

/**
 * Live view of the model's thinking. Open while the model is thinking so the
 * wait reads as progress, then collapses to "Thought for Ns" once the answer
 * starts. The user's own toggle wins over the automatic open/close.
 */
export function ThinkingPanel({
  reasoning,
  active,
  durationMs,
}: {
  reasoning: string;
  active: boolean;
  durationMs: number;
}) {
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? active;
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (body && active && open) body.scrollTop = body.scrollHeight;
  }, [reasoning, active, open]);

  return (
    <div className="group -ms-0.5" data-slot="thinking-panel">
      <button
        type="button"
        onClick={() => setUserOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-start text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:text-foreground focus-visible:outline-none active:scale-[0.995]"
        aria-expanded={open}
      >
        <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center">
          <HugeiconsIcon
            icon={AiBrain01Icon}
            size={15}
            className="text-muted-foreground"
          />
        </span>
        <span className="flex min-w-0 items-center gap-2 text-[14px] leading-5 tracking-[-0.25px]">
          {active ? (
            <span className="thinking-shimmer" role="status" aria-live="polite">
              {t("Thinking")}
            </span>
          ) : (
            <span className="whitespace-nowrap">
              {formatThoughtDuration(durationMs)}
            </span>
          )}
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={13}
            className={`flex-shrink-0 text-muted-foreground/70 transition-transform duration-150 ease-out ${open ? "rotate-90" : "rtl:-scale-x-100"}`}
          />
        </span>
      </button>
      {open ? (
        <div
          ref={bodyRef}
          dir="auto"
          className="ms-[18px] mt-1 max-h-60 overflow-y-auto border-s border-border/70 py-0.5 ps-[19px] whitespace-pre-wrap text-small leading-5 tracking-[-0.2px] text-muted-foreground"
        >
          {tidyReasoning(reasoning)}
        </div>
      ) : null}
    </div>
  );
}

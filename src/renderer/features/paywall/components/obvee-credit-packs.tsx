import { OBVEE_CREDIT_PACK_CHOICES } from "@shared/lib/billing";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { getCreditPackChoice } from "../lib/personal-plans";

interface ObveeCreditPacksProps {
  isBusy: boolean;
  onBuy: (packs: number) => void;
  className?: string;
}

/** Buy 10, 30 or 60 Obvee minutes ($5, $15, $30). */
export function ObveeCreditPacks({
  isBusy,
  onBuy,
  className,
}: ObveeCreditPacksProps) {
  return (
    <div
      role="group"
      aria-label={t("Buy Obvee minutes")}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {OBVEE_CREDIT_PACK_CHOICES.map((packs) => {
        const choice = getCreditPackChoice(packs);
        return (
          <button
            key={packs}
            type="button"
            disabled={isBusy}
            onClick={() => onBuy(packs)}
            className="inline-flex h-9 items-center rounded-full border border-border px-4 text-[13px] font-medium text-foreground transition-colors hover:border-foreground/25 disabled:cursor-not-allowed disabled:text-muted-foreground"
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

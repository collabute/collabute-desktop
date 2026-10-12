import { useState } from "react";
import type { ProactiveCard, ProjectHealthSignal } from "@shared/types";
import { formatNumber, t, translateServerLabel } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { getMorningBriefingCardTitle } from "./morning-briefing-card-title";
import { SourceIcon } from "./source-icon";

const VISIBLE_ROWS = 3;

const HEALTH_LABELS: Record<
  ProjectHealthSignal,
  { label: string; className: string }
> = {
  on_track: { label: t("On track"), className: "bg-success/10 text-success" },
  at_risk: { label: t("At risk"), className: "bg-warning/12 text-warning" },
  blocked: {
    label: t("Blocked"),
    className: "bg-destructive/12 text-destructive",
  },
};

type OpenCard = (
  card: ProactiveCard,
  target?: ProactiveCard["clickTarget"]
) => void;

function NeedsYouRow({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: OpenCard;
}) {
  const title = getMorningBriefingCardTitle(card);
  const body = card.body?.replace(/\s+/g, " ").trim();
  const ctaLabel = card.cta?.label?.trim();
  const cta = ctaLabel ? translateServerLabel(ctaLabel) : t("Open");
  const health = card.richContent?.projectTask?.health;
  const urgent = card.priority === "critical";

  return (
    <li className="border-t border-border first:border-t-0">
      <button
        type="button"
        onClick={() => onOpen(card, card.cta ?? card.clickTarget)}
        aria-label={`${title}. ${cta}`}
        className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 px-[18px] py-3.5 text-start outline-none transition-colors duration-[var(--motion-fast)] hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]"
      >
        <span className="flex size-8 items-center justify-center rounded-[10px] border border-border bg-muted/70 text-muted-foreground">
          <SourceIcon card={card} className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span
              dir="auto"
              className="line-clamp-2 text-[13.5px] font-medium leading-5 tracking-[-0.005em] text-foreground"
            >
              {title}
            </span>
          </span>
          {body || health || urgent ? (
            <span className="mt-0.5 flex min-w-0 items-center gap-2 text-xs leading-[18px] text-muted-foreground">
              {urgent ? (
                <span className="shrink-0 rounded-full bg-destructive/12 px-1.5 py-px text-[10.5px] font-medium text-destructive">
                  {t("Urgent")}
                </span>
              ) : null}
              {health ? (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-medium",
                    HEALTH_LABELS[health].className
                  )}
                >
                  {HEALTH_LABELS[health].label}
                </span>
              ) : null}
              {body ? (
                <span dir="auto" className="truncate">
                  {body}
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
        <span className="inline-flex h-[30px] shrink-0 items-center rounded-full border border-border px-3.5 text-xs font-medium text-foreground transition-colors duration-[var(--motion-fast)] group-hover:border-foreground/25 group-hover:bg-foreground/[0.04]">
          {cta}
        </span>
      </button>
    </li>
  );
}

function NeedsYouSkeleton() {
  return (
    <ul aria-label={t("Loading updates")}>
      {[0, 1, 2].map((row) => (
        <li
          key={row}
          className="flex items-center gap-3.5 border-t border-border px-[18px] py-4 first:border-t-0"
        >
          <span className="ui-skeleton size-8 rounded-[10px]" />
          <span className="flex-1 space-y-2">
            <span className="ui-skeleton block h-3 w-3/4 rounded-full" />
            <span className="ui-skeleton block h-2.5 w-1/2 rounded-full" />
          </span>
        </li>
      ))}
    </ul>
  );
}

const SUGGESTIONS = [t("What's on my schedule?"), t("Show my recent meetings")];

function NeedsYouEmpty({
  onSuggestionClick,
}: {
  onSuggestionClick?: (suggestion: string) => void;
}) {
  const [beforeEmphasis, afterEmphasis = ""] = t(
    "Nothing needs you {emphasis}"
  ).split("{emphasis}");
  return (
    <div className="px-[18px] pb-5 pt-2">
      <p className="font-display text-[19px] leading-snug tracking-[-0.015em] text-foreground">
        {beforeEmphasis}
        <em className="font-light">{t("right now.")}</em>
        {afterEmphasis}
      </p>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted-foreground">
        {t(
          "When a meeting, Slack thread or ticket needs your call, it lands here."
        )}
      </p>
      {onSuggestionClick ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSuggestionClick(suggestion)}
              className="h-[30px] rounded-full border border-border px-3.5 text-xs font-medium text-foreground outline-none transition-colors duration-[var(--motion-fast)] hover:border-foreground/25 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface NeedsYouCardProps {
  cards: ProactiveCard[];
  loading?: boolean;
  onOpen: OpenCard;
  onSuggestionClick?: (suggestion: string) => void;
  className?: string;
}

export function NeedsYouCard({
  cards,
  loading,
  onOpen,
  onSuggestionClick,
  className,
}: NeedsYouCardProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? cards : cards.slice(0, VISIBLE_ROWS);
  const hiddenCount = cards.length - visible.length;

  return (
    <section
      aria-label={t("Needs you")}
      className={cn(
        "overflow-hidden rounded-[18px] border border-border bg-card",
        className
      )}
    >
      <header className="flex items-center justify-between px-[18px] pb-2 pt-4">
        <h2 className="text-eyebrow">{t("Needs you")}</h2>
        {cards.length > 0 ? (
          <span className="font-mono text-caption text-muted-foreground">
            {formatNumber(cards.length)}
          </span>
        ) : null}
      </header>

      {loading && cards.length === 0 ? (
        <NeedsYouSkeleton />
      ) : cards.length === 0 ? (
        <NeedsYouEmpty onSuggestionClick={onSuggestionClick} />
      ) : (
        <>
          <ul>
            {visible.map((card) => (
              <NeedsYouRow key={card.id} card={card} onOpen={onOpen} />
            ))}
          </ul>
          {hiddenCount > 0 || expanded ? (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="w-full border-t border-border px-[18px] py-2.5 text-start text-xs font-medium text-muted-foreground outline-none transition-colors duration-[var(--motion-fast)] hover:text-foreground focus-visible:text-foreground"
            >
              {expanded
                ? t("Show less")
                : t("{count} more", { count: hiddenCount })}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

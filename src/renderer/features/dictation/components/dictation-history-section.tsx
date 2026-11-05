import { useMemo, useState } from "react";
import { Delete02Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { isWindowsPlatform } from "@renderer/lib/platform";
import {
  DICTATION_HISTORY_LIMIT,
  type DictationHistoryEntry,
} from "@shared/dictation-history";
import { dictationDayKey } from "@shared/dictation-stats";
import { dayFromKey, groupDictationHistory } from "../lib/history-groups";
import { DictationCopyButton } from "./dictation-copy-button";

/** Rows drawn at first; more on request, so 500 entries don't render at once. */
const PAGE_SIZE = 100;
/** Longer entries start clamped with a "Show all" toggle. */
const LONG_ENTRY_CHARS = 320;

function dayLabel(day: string): string {
  const date = dayFromKey(day);
  if (!date) return t("Earlier");
  const today = new Date();
  if (day === dictationDayKey(today)) return t("Today");
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === dictationDayKey(yesterday)) return t("Yesterday");
  return date.toLocaleDateString(getIntlLocale(), {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}

function HistoryRow({ entry }: { entry: DictationHistoryEntry }) {
  const [expanded, setExpanded] = useState(false);
  const long = entry.text.length > LONG_ENTRY_CHARS;
  const time = timeLabel(entry.createdAt);
  return (
    <li className="group flex items-start gap-4 px-4 py-3">
      <time
        dateTime={entry.createdAt || undefined}
        className="mt-0.5 w-16 shrink-0 text-caption tabular-nums text-muted-foreground"
      >
        {time}
      </time>
      <div className="min-w-0 flex-1">
        <p
          dir="auto"
          className={
            long && !expanded
              ? "line-clamp-4 whitespace-pre-wrap break-words text-small leading-relaxed text-foreground"
              : "whitespace-pre-wrap break-words text-small leading-relaxed text-foreground"
          }
        >
          {entry.text}
        </p>
        {long ? (
          <button
            type="button"
            className="mt-1 text-meta text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? t("Show less") : t("Show all")}
          </button>
        ) : null}
      </div>
      <DictationCopyButton text={entry.text} />
    </li>
  );
}

export function DictationHistorySection({
  history,
}: {
  history: DictationHistoryEntry[];
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const groups = groupDictationHistory(history, query);
    let left = limit;
    const shown = [];
    let total = 0;
    for (const group of groups) {
      total += group.entries.length;
      if (left <= 0) continue;
      const entries = group.entries.slice(0, left);
      left -= entries.length;
      shown.push({ ...group, entries });
    }
    return { groups: shown, total, hidden: Math.max(0, total - limit) };
  }, [history, query, limit]);

  const clear = async () => {
    setClearing(true);
    setError(null);
    const result = await window.collabute.dictation
      .clearHistory()
      .catch(() => ({ success: false }));
    setClearing(false);
    if (!result.success) {
      setError(t("History could not be cleared. Try again."));
      return;
    }
    setConfirming(false);
    setQuery("");
  };

  return (
    <section className="space-y-3" aria-labelledby="dictation-history-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="dictation-history-heading" className="text-eyebrow">
            {t("History")}
          </h2>
          <p className="mt-1.5 text-small text-muted-foreground">
            {isWindowsPlatform()
              ? t("Kept on this PC, up to your last {limit} dictations.", {
                  limit: DICTATION_HISTORY_LIMIT,
                })
              : t("Kept on this Mac, up to your last {limit} dictations.", {
                  limit: DICTATION_HISTORY_LIMIT,
                })}
          </p>
        </div>
        {history.length > 0 ? (
          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE_SIZE);
                }}
                placeholder={t("Search history")}
                aria-label={t("Search history")}
                className="h-8 rounded-full ps-8"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full text-muted-foreground"
              onClick={() => {
                setError(null);
                setConfirming(true);
              }}
            >
              <HugeiconsIcon icon={Delete02Icon} size={14} />
              {t("Clear history")}
            </Button>
          </div>
        ) : null}
      </div>

      {history.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card">
          <EmptyState
            variant="compact"
            title={t("Nothing dictated yet")}
            description={t(
              "Everything you dictate lands here, grouped by day, so you can find it and copy it again."
            )}
          />
        </div>
      ) : visible.total === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-4 py-8 text-center text-small text-muted-foreground">
          {t("No dictations match “{query}”.", { query: query.trim() })}
        </div>
      ) : (
        <div className="space-y-6">
          {visible.groups.map((group) => (
            <div key={group.day || "undated"} className="space-y-2">
              <h3 className="text-label">{dayLabel(group.day)}</h3>
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {group.entries.map((entry) => (
                  <HistoryRow key={entry.id} entry={entry} />
                ))}
              </ul>
            </div>
          ))}
          {visible.hidden > 0 ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setLimit((value) => value + PAGE_SIZE)}
              >
                {t("Show {count} more", {
                  count: Math.min(PAGE_SIZE, visible.hidden),
                })}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!clearing) setConfirming(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Clear dictation history?")}</DialogTitle>
            <DialogDescription>
              {isWindowsPlatform()
                ? t(
                    "This deletes all {count} dictations from this PC. Your word counts and time saved stay.",
                    { count: history.length }
                  )
                : t(
                    "This deletes all {count} dictations from this Mac. Your word counts and time saved stay.",
                    { count: history.length }
                  )}
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <InlineNotice tone="error" className="mt-4">
              {error}
            </InlineNotice>
          ) : null}
          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              disabled={clearing}
              onClick={() => setConfirming(false)}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={clearing}
              onClick={() => void clear()}
            >
              {clearing ? t("Clearing…") : t("Clear history")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

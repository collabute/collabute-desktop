import { useCallback, useEffect, useMemo, useState } from "react";
import { Settings02Icon } from "@hugeicons/core-free-icons";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { isVoicePlatform, voiceKeyPlatform } from "@renderer/lib/platform";
import { cn } from "@renderer/lib/utils";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import type { DictationReplacement } from "@shared/dictation-dictionary";
import type { DictationHistoryEntry } from "@shared/dictation-history";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutLabel,
  dictationShortcutParts,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import {
  SPEAKING_WORDS_PER_MINUTE,
  summarizeDictationStats,
  TYPING_WORDS_PER_MINUTE,
  type DictationStats,
} from "@shared/dictation-stats";
import type { SettingsTabId } from "@shared/types";
import { DictationDictionarySection } from "./dictation-dictionary-section";
import { DictationHistorySection } from "./dictation-history-section";

function Keys({ keys }: { keys: string[] }) {
  return (
    <span dir="ltr" className="inline-flex gap-1" aria-hidden="true">
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="grid h-8 min-w-8 place-items-center rounded-[9px] border border-border bg-foreground/[0.04] px-2 font-mono text-small text-foreground shadow-[inset_0_-1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

function HowToDictate({
  shortcut,
  onOpenSettings,
}: {
  shortcut: DictationShortcut | null;
  onOpenSettings: () => void;
}) {
  const current = shortcut ?? DEFAULT_DICTATION_SHORTCUT;
  const keyPlatform = voiceKeyPlatform();
  // Windows: a shortcut that couldn't be set up isn't offered as working.
  const health = useVoiceShortcutHealth();
  const dictationBroken = shortcutFailed(health, "dictation");
  const flowBroken = shortcutFailed(health, "flow");
  const keys = dictationShortcutParts(current, keyPlatform);
  // Modifier shortcuts are a double-tap, so show the key twice.
  const shownKeys = current.kind === "modifier" ? [...keys, ...keys] : keys;
  const label = dictationShortcutLabel(current, keyPlatform);
  const primary = dictationBroken
    ? t("The dictation shortcut isn’t working. Open Settings › Dictation.")
    : current.kind === "modifier"
      ? t("Double-tap {key} and talk. Tap it once to paste.", { key: label })
      : t("Press {key} and talk. Press it again to paste.", { key: label });
  const agentOff = flowBlockedByDictation(current, keyPlatform);
  const flowKeys = flowShortcutLabel(keyPlatform);
  const agentLine =
    flowBroken && !agentOff
      ? t(
          "The Flow shortcut isn’t working. Use Talk to Flow on the home screen."
        )
      : keyPlatform === "windows"
        ? agentOff
          ? t(
              "Talking to Flow is off while dictation uses {keys}. Change the dictation shortcut in Settings.",
              { keys: flowKeys }
            )
          : t("Press {keys} to talk to Flow.", { keys: flowKeys })
        : agentOff
          ? t(
              "Talking to Flow is off while dictation uses ⌘. Switch dictation back to ⌃ ⌃ in Settings."
            )
          : t("Double-tap ⌘ to talk to Flow.");

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className={cn(
            "flex min-w-0 items-center gap-4 transition-opacity",
            shortcut ? "opacity-100" : "opacity-0"
          )}
        >
          <Keys keys={shownKeys} />
          <div className="min-w-0">
            <p className="text-small font-medium text-foreground">{primary}</p>
            <p className="mt-0.5 text-meta text-muted-foreground">
              {agentLine}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25 hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <HugeiconsIcon icon={Settings02Icon} size={14} />
          {t("Dictation settings")}
        </button>
      </div>
    </div>
  );
}

function formatTimeSaved(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 1 && minutes > 0) return t("Under 1 min");
  if (rounded < 60) return t("{count} min", { count: rounded });
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours >= 100 || rest === 0) return t("{hours} h", { hours });
  return t("{hours} h {minutes} min", { hours, minutes: rest });
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 bg-card px-5 py-4">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-display text-[28px] leading-tight tracking-[-0.02em] text-foreground tabular-nums">
        {value}
      </p>
    </div>
  );
}

function DictationStatsCard({ stats }: { stats: DictationStats }) {
  // Re-read the date on focus so "Today" rolls over if the app stays open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  useEffect(() => setNow(new Date()), [stats]);

  const summary = summarizeDictationStats(stats, now);
  const number = useMemo(() => new Intl.NumberFormat(getIntlLocale()), []);

  return (
    <section className="space-y-3" aria-labelledby="dictation-stats-heading">
      <h2 id="dictation-stats-heading" className="text-eyebrow">
        {t("Words dictated")}
      </h2>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border @[640px]/page:grid-cols-4">
        <StatTile label={t("Today")} value={number.format(summary.today)} />
        <StatTile
          label={t("Last 7 days")}
          value={number.format(summary.lastSevenDays)}
        />
        <StatTile
          label={t("All time")}
          value={number.format(summary.allTime)}
        />
        <StatTile
          label={t("Time saved")}
          value={formatTimeSaved(summary.minutesSaved)}
        />
      </div>
      <p className="text-caption text-muted-foreground">
        {t(
          "Time saved compares typing at {typing} words a minute with speaking at about {speaking}.",
          {
            typing: TYPING_WORDS_PER_MINUTE,
            speaking: SPEAKING_WORDS_PER_MINUTE,
          }
        )}
      </p>
    </section>
  );
}

export function DictationView({
  onOpenSettings,
}: {
  onOpenSettings: (tab: SettingsTabId) => void;
}) {
  const voiceOn = isVoicePlatform();
  const [shortcut, setShortcut] = useState<DictationShortcut | null>(null);
  const [history, setHistory] = useState<DictationHistoryEntry[] | null>(null);
  const [stats, setStats] = useState<DictationStats | null>(null);
  const [dictionary, setDictionary] = useState<DictationReplacement[] | null>(
    null
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!voiceOn) return;
    let active = true;
    const api = window.collabute.dictation;
    const fail = () => {
      if (active) setLoadFailed(true);
    };
    void api
      .getShortcut()
      .catch(() => DEFAULT_DICTATION_SHORTCUT)
      .then((value) => {
        if (active) setShortcut(value);
      });
    void api.getHistory().then((value) => {
      if (active) setHistory(value);
    }, fail);
    void api.getStats().then((value) => {
      if (active) setStats(value);
    }, fail);
    void api.getDictionary().then((value) => {
      if (active) setDictionary(value);
    }, fail);
    const offHistory = api.onHistory((value) => {
      if (active) setHistory(value);
    });
    const offStats = api.onStats((value) => {
      if (active) setStats(value);
    });
    return () => {
      active = false;
      offHistory();
      offStats();
    };
  }, [voiceOn]);

  const saveDictionary = useCallback(
    async (next: DictationReplacement[]): Promise<boolean> => {
      try {
        const result = await window.collabute.dictation.setDictionary(next);
        setDictionary(result.entries);
        return result.success;
      } catch {
        return false;
      }
    },
    []
  );

  const header = (
    <header>
      <h1 className="headline-arrive font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-foreground">
        {t("Dictation.")}
        <em className="block font-light italic">{t("Talk, and it types.")}</em>
      </h1>
      <p className="headline-arrive-sub mt-3 max-w-lg text-[13.5px] text-muted-foreground">
        {t(
          "Speak into whatever field your cursor is in, in any app. Collabute writes it down and pastes it."
        )}
      </p>
    </header>
  );

  if (!voiceOn) {
    return (
      <PageScrollLayout contentClassName="max-w-3xl space-y-8 pt-10 sm:pt-12">
        {header}
        <EmptyState
          title={t("Available on Mac")}
          description={t(
            "System-wide dictation into any text field is Mac-only for now."
          )}
        />
      </PageScrollLayout>
    );
  }

  return (
    <PageScrollLayout contentClassName="max-w-3xl space-y-10 pb-20 pt-10 sm:pt-12">
      {header}
      <HowToDictate
        shortcut={shortcut}
        onOpenSettings={() => onOpenSettings("dictation")}
      />
      {loadFailed ? (
        <EmptyState
          title={t("Dictation history couldn't load")}
          description={t("Restart Collabute and try again.")}
        />
      ) : history && stats && dictionary ? (
        <>
          <DictationStatsCard stats={stats} />
          <DictationDictionarySection
            entries={dictionary}
            onChange={saveDictionary}
          />
          <DictationHistorySection history={history} />
        </>
      ) : (
        <LoadingState label={t("Loading your dictations…")} rows={3} />
      )}
    </PageScrollLayout>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Copy01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@renderer/components/ui/avatar";
import { Button } from "@renderer/components/ui/button";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { Switch } from "@renderer/components/ui/switch";
import { Tabs } from "@renderer/components/ui/tabs";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { FLOW_INSIGHTS_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { createNumberFormat, getAppLanguage, getIntlLocale, isRtl, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { SPEAKING_WORDS_PER_MINUTE, TYPING_WORDS_PER_MINUTE } from "@shared/dictation-stats";
import {
  localDateKey,
  type FlowCategory,
  type FlowInsights,
  type FlowLeaderboard,
  type FlowLeaderboardEntry,
  type FlowLeaderboardPeriod,
  type FlowResult,
} from "@shared/flow-insights";
import {
  buildHeatmap,
  initials,
  leaderboardView,
  podiumOrder,
  streakStatus,
  withShares,
  wordsThisWeek,
  type HeatmapCell,
} from "../lib/flow-insights";
import { renderShareCard } from "../lib/flow-share-card";
import { TeamUsagePanel } from "./dictation-team-usage-panel";

export function formatTimeSaved(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 1 && minutes > 0) return t("Under 1 min");
  if (rounded < 60) return t("{count} min", { count: rounded });
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours >= 100 || rest === 0) return t("{hours} h", { hours });
  return t("{hours} h {minutes} min", { hours, minutes: rest });
}

export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 bg-card px-5 py-4">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-display text-[28px] leading-tight tracking-[-0.02em] text-foreground tabular-nums">
        {value}
      </p>
      {note ? <p className="mt-0.5 truncate text-caption text-muted-foreground">{note}</p> : null}
    </div>
  );
}

const CARD = "rounded-2xl border border-border bg-card p-5";

function categoryLabel(category: FlowCategory): string {
  switch (category) {
    case "personal_message":
      return t("Personal messages");
    case "work_message":
      return t("Work messages");
    case "email":
      return t("Email");
    case "ai_prompt":
      return t("AI prompts");
    case "document":
      return t("Documents");
    case "code":
      return t("Code");
    default:
      return t("Other");
  }
}

function daysLabel(count: number): string {
  if (count === 1) return t("1 day");
  if (count === 2) return t("2 days");
  // Arabic counts 3-10 take the plural (أيام); 0 and 11+ take the singular (يومًا).
  if (getAppLanguage() === "ar" && (count === 0 || count > 10)) return t("{count} days (0 or 11+)", { count });
  return t("{count} days", { count });
}

function wordsLabel(count: number): string {
  return count === 1 ? t("1 word") : t("{count} words", { count });
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(getIntlLocale(), { ...options, timeZone: "UTC" });
}

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

const BAND_CLASSES = [
  "bg-foreground/[0.07]",
  "bg-primary/25",
  "bg-primary/50",
  "bg-primary/75",
  "bg-primary",
];

function Heatmap({ insights, today }: { insights: FlowInsights; today: string }) {
  const grid = useMemo(() => buildHeatmap(insights.days, today), [insights.days, today]);
  const streak = streakStatus(insights, today);
  const format = useMemo(
    () => dateFormat({ weekday: "short", month: "short", day: "numeric", year: "numeric" }),
    []
  );
  const number = useMemo(() => createNumberFormat(), []);
  const describe = (cell: HeatmapCell) =>
    t("{date}: {words} words in {apps} apps", {
      date: format.format(utcDate(cell.date)),
      words: number.format(cell.words),
      apps: number.format(cell.apps),
    });

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-small font-medium text-foreground">{t("Streak")}</h3>
        <p className="text-caption text-muted-foreground">
          {t("Current {current} · Longest {longest}", {
            current: daysLabel(streak.current),
            longest: daysLabel(streak.longest),
          })}
        </p>
      </div>
      {streak.atRisk ? (
        <p className="mt-1 text-caption text-muted-foreground">{t("Dictate today to keep your streak going.")}</p>
      ) : null}
      <div className="mt-4 overflow-x-auto">
        <div role="list" aria-label={t("Words per day, last 26 weeks")} className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
          {grid.flat().map((cell) => (
            <span
              key={cell.date}
              role={cell.future ? undefined : "listitem"}
              aria-label={cell.future ? undefined : describe(cell)}
              aria-hidden={cell.future || undefined}
              title={cell.future ? undefined : describe(cell)}
              className={cn("size-[11px] rounded-[3px]", cell.future ? "invisible" : BAND_CLASSES[cell.band])}
            />
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-caption text-muted-foreground" aria-hidden="true">
        <span>{t("Less")}</span>
        {BAND_CLASSES.map((band) => (
          <span key={band} className={cn("size-[11px] rounded-[3px]", band)} />
        ))}
        <span>{t("More")}</span>
      </div>
    </div>
  );
}

function WeeklyChart({ weekly }: { weekly: FlowInsights["weekly"] }) {
  const max = Math.max(1, ...weekly.map((week) => week.words));
  const format = useMemo(() => dateFormat({ month: "short", day: "numeric" }), []);
  const number = useMemo(() => createNumberFormat(), []);
  if (weekly.length === 0) return null;
  return (
    <div className={CARD}>
      <h3 className="text-small font-medium text-foreground">{t("Words per week")}</h3>
      <div className="mt-4 flex h-32 items-end gap-1.5" role="list" aria-label={t("Words per week")}>
        {weekly.map((week) => {
          const label = t("Week of {date}: {words} words", {
            date: format.format(utcDate(week.weekStart)),
            words: number.format(week.words),
          });
          return (
            <div key={week.weekStart} role="listitem" aria-label={label} title={label} className="flex h-full flex-1 items-end">
              <div
                className={cn("w-full rounded-t-[4px]", week.words > 0 ? "bg-primary/70" : "bg-foreground/[0.07]")}
                style={{ height: `${Math.max(3, (week.words / max) * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-caption text-muted-foreground">
        <span>{format.format(utcDate(weekly[0].weekStart))}</span>
        <span>{t("This week")}</span>
      </div>
    </div>
  );
}

function ShareList({ title, rows }: { title: string; rows: { label: string; words: number; share: number }[] }) {
  const number = useMemo(() => createNumberFormat(), []);
  return (
    <div className={CARD}>
      <h3 className="text-small font-medium text-foreground">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-caption text-muted-foreground">{t("Nothing in the last 30 days yet.")}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((row) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3 text-small">
                <span className="truncate text-foreground">{row.label}</span>
                <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                  {number.format(row.words)}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.round(row.share * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShareButtons({ insights, today }: { insights: FlowInsights; today: string }) {
  const [status, setStatus] = useState<"idle" | "busy" | "copied" | "saved" | "failed">("idle");
  const share = async (action: "copy" | "save") => {
    setStatus("busy");
    const number = createNumberFormat();
    try {
      const png = await renderShareCard({
        rtl: isRtl(),
        title: t("My week with Flow dictation"),
        stats: [
          { label: t("Words this week"), value: number.format(wordsThisWeek(insights.weekly, today)) },
          { label: t("Words per minute"), value: insights.wpm === null ? "—" : number.format(Math.round(insights.wpm)) },
          { label: t("Day streak"), value: number.format(insights.streak.current) },
        ],
        footer: t("Talk, and it types. collabute.ai"),
      });
      const done = await window.collabute.flow.shareCard(png, action);
      if (done) trackEvent(FLOW_INSIGHTS_EVENTS.SHARED, { action });
      setStatus(done ? (action === "copy" ? "copied" : "saved") : "idle");
    } catch {
      setStatus("failed");
    }
  };
  return (
    <div className="flex items-center gap-2">
      <span className="text-caption text-muted-foreground" aria-live="polite">
        {status === "copied"
          ? t("Image copied")
          : status === "saved"
            ? t("Image saved")
            : status === "failed"
              ? t("Couldn't make the image")
              : ""}
      </span>
      <Button variant="outline" size="sm" disabled={status === "busy"} onClick={() => void share("copy")}>
        <HugeiconsIcon icon={Copy01Icon} size={14} />
        {t("Share")}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("Save image")}
        title={t("Save image")}
        disabled={status === "busy"}
        onClick={() => void share("save")}
      >
        <HugeiconsIcon icon={Download01Icon} size={14} />
      </Button>
    </div>
  );
}

function InsightsPanel({ insights, today }: { insights: FlowInsights; today: string }) {
  const number = useMemo(() => createNumberFormat(), []);
  const minutesSaved = Math.max(
    0,
    insights.totalWords / TYPING_WORDS_PER_MINUTE - insights.totalWords / SPEAKING_WORDS_PER_MINUTE
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border @[640px]/page:grid-cols-4">
        <StatTile
          label={t("Words per minute")}
          value={insights.wpm === null ? "—" : number.format(Math.round(insights.wpm))}
          note={
            insights.wpmPercentile !== null
              ? t("Faster than {percent}% of Flow users", { percent: insights.wpmPercentile })
              : insights.wpm === null
                ? t("Dictate 200 words to see it")
                : undefined
          }
        />
        <StatTile label={t("Total words")} value={number.format(insights.totalWords)} />
        <StatTile label={t("Fixes made")} value={number.format(insights.totalFixes)} />
        <StatTile label={t("Time saved")} value={formatTimeSaved(minutesSaved)} />
      </div>
      <p className="text-caption text-muted-foreground">
        {t("Time saved compares typing at {typing} words a minute with speaking at about {speaking}.", {
          typing: TYPING_WORDS_PER_MINUTE,
          speaking: SPEAKING_WORDS_PER_MINUTE,
        })}
      </p>
      <WeeklyChart weekly={insights.weekly} />
      <Heatmap insights={insights} today={today} />
      <div className="grid gap-3 @[640px]/page:grid-cols-2">
        <ShareList
          title={t("Top apps")}
          rows={withShares(insights.topApps).map((row) => ({ label: row.app, words: row.words, share: row.share }))}
        />
        <ShareList
          title={t("What you dictate")}
          rows={withShares(insights.categories, 7).map((row) => ({
            label: categoryLabel(row.category),
            words: row.words,
            share: row.share,
          }))}
        />
      </div>
    </div>
  );
}

function MemberAvatar({ entry, size }: { entry: FlowLeaderboardEntry; size?: "sm" | "lg" }) {
  return (
    <Avatar size={size}>
      {entry.image ? <AvatarImage src={entry.image} alt="" /> : null}
      <AvatarFallback>{initials(entry.name)}</AvatarFallback>
    </Avatar>
  );
}

function memberName(entry: FlowLeaderboardEntry): string {
  const name = entry.name ?? t("Teammate");
  return entry.isMe ? t("{name} (you)", { name }) : name;
}

function LeaderboardRow({ entry }: { entry: FlowLeaderboardEntry }) {
  const number = useMemo(() => createNumberFormat(), []);
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2",
        entry.isMe ? "bg-primary/10 ring-1 ring-primary/30" : ""
      )}
    >
      <span className="w-7 shrink-0 text-center text-caption text-muted-foreground tabular-nums">
        {entry.rank === null ? "—" : number.format(entry.rank)}
      </span>
      <MemberAvatar entry={entry} size="sm" />
      <span className="min-w-0 flex-1 truncate text-small text-foreground">{memberName(entry)}</span>
      <span className="shrink-0 text-small text-muted-foreground tabular-nums">{wordsLabel(entry.words)}</span>
    </li>
  );
}

const PODIUM_HEIGHTS = ["h-24", "h-16", "h-12"];

function LeaderboardPanel() {
  const [period, setPeriod] = useState<FlowLeaderboardPeriod>("week");
  const [board, setBoard] = useState<FlowResult<FlowLeaderboard> | null>(null);
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setBoard(null);
    void window.collabute.flow
      .getLeaderboard(period)
      .catch(() => ({ ok: false, error: "failed" }) as const)
      .then((result) => {
        if (!active) return;
        setBoard(result);
        if (result.ok) {
          setHidden(result.data.hidden);
          trackEvent(FLOW_INSIGHTS_EVENTS.LEADERBOARD_VIEWED, {
            period,
            members: result.data.members.length,
            noOrg: result.data.reason === "no_org",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [period, attempt]);

  const toggleVisible = async (visible: boolean) => {
    setSaving(true);
    setSaveFailed(false);
    setHidden(!visible);
    const result = await window.collabute.flow
      .setLeaderboardHidden(!visible)
      .catch(() => ({ ok: false, error: "failed" }) as const);
    setSaving(false);
    if (!result.ok) {
      setHidden(visible);
      setSaveFailed(true);
      return;
    }
    trackEvent(FLOW_INSIGHTS_EVENTS.LEADERBOARD_VISIBILITY_CHANGED, { hidden: result.data.flowLeaderboardHidden });
    setHidden(result.data.flowLeaderboardHidden);
    setAttempt((value) => value + 1);
  };

  const view = board?.ok ? leaderboardView(board.data) : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          ariaLabel={t("Leaderboard period")}
          activeTab={period}
          onChange={setPeriod}
          tabs={[
            { id: "week", label: t("This week") },
            { id: "all", label: t("All time") },
          ]}
        />
        {view?.empty !== "no_org" && hidden !== null ? (
          <label className="flex items-center gap-2 text-small text-foreground">
            <Switch checked={!hidden} disabled={saving} onCheckedChange={(checked) => void toggleVisible(checked)} />
            {t("Show me on my team's leaderboard")}
          </label>
        ) : null}
      </div>
      {saveFailed ? (
        <InlineNotice tone="error">{t("Your leaderboard setting couldn't be saved. Try again.")}</InlineNotice>
      ) : null}
      {!board ? (
        <LoadingState label={t("Loading the leaderboard…")} rows={2} />
      ) : !board.ok || !view ? (
        <InlineNotice tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {!board.ok && board.error === "offline" ? t("You're offline.") : t("The leaderboard couldn't load.")}
            </span>
            <Button size="xs" variant="outline" onClick={() => setAttempt((value) => value + 1)}>
              {t("Try again")}
            </Button>
          </div>
        </InlineNotice>
      ) : view.empty ? (
        <EmptyState
          variant="compact"
          title={
            view.empty === "no_org"
              ? t("Join or create a team to see a leaderboard")
              : view.empty === "hidden"
                ? t("You're hidden from your team's leaderboard")
                : t("No one on your team has dictated yet")
          }
          description={
            view.empty === "hidden"
              ? t("Turn on the switch above to see the board and appear on it.")
              : view.empty === "no_words"
                ? t("Words dictated with Flow show up here.")
                : undefined
          }
        />
      ) : (
        <>
          <div className="flex items-end justify-center gap-3">
            {podiumOrder(view.podium).map(({ entry, place }) => (
              <div key={entry.userId} className="flex w-28 min-w-0 flex-col items-center gap-1.5 text-center">
                <MemberAvatar entry={entry} size="lg" />
                <span className={cn("w-full truncate text-small", entry.isMe ? "font-medium text-foreground" : "text-foreground")}>
                  {memberName(entry)}
                </span>
                <span className="text-caption text-muted-foreground tabular-nums">{wordsLabel(entry.words)}</span>
                <div
                  className={cn(
                    "grid w-full place-items-center rounded-t-xl font-display text-[22px] text-foreground",
                    place === 1 ? "bg-primary/25" : "bg-foreground/[0.06]",
                    PODIUM_HEIGHTS[place - 1]
                  )}
                >
                  {createNumberFormat().format(entry.rank ?? place)}
                </div>
              </div>
            ))}
          </div>
          {view.rest.length > 0 || view.pinned ? (
            <ol className="space-y-1">
              {view.rest.map((entry) => (
                <LeaderboardRow key={entry.userId} entry={entry} />
              ))}
              {view.pinned ? (
                <>
                  <li aria-hidden="true" className="px-3 text-caption text-muted-foreground">⋯</li>
                  <LeaderboardRow entry={view.pinned} />
                </>
              ) : null}
            </ol>
          ) : null}
          {board.data.period === "week" ? (
            <p className="text-caption text-muted-foreground">{t("The week starts on Monday.")}</p>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * Flow insights from the gateway (speed, words, fixes, streak, apps) and the
 * team leaderboard, plus team usage for org owners and admins. `fallback` (this Mac's own counts)
 * shows when insights can't load.
 */
export function DictationInsightsSection({ fallback }: { fallback: ReactNode }) {
  const [selectedTab, setTab] = useState<"insights" | "leaderboard" | "team">("insights");
  const { data: permissions } = useMyPermissions();
  // The gateway has the final say: a 403 hides the tab without an error.
  const [teamForbidden, setTeamForbidden] = useState(false);
  const hideTeamUsage = useCallback(() => setTeamForbidden(true), []);
  const canSeeTeamUsage = !teamForbidden && (permissions?.role === "owner" || permissions?.role === "admin");
  const tab = selectedTab === "team" && !canSeeTeamUsage ? "insights" : selectedTab;
  const [result, setResult] = useState<FlowResult<FlowInsights> | null>(null);
  // "Today" is this Mac's local date; the gateway dates days in the profile's timezone, so they can differ near midnight.
  const [today, setToday] = useState(() => localDateKey(new Date()));
  const viewed = useRef(false);

  const load = useCallback(() => {
    setResult(null);
    setToday(localDateKey(new Date()));
    void window.collabute.flow
      .getInsights()
      .catch(() => ({ ok: false, error: "failed" }) as const)
      .then((value) => {
        setResult(value);
        if (value.ok && !viewed.current) {
          viewed.current = true;
          trackEvent(FLOW_INSIGHTS_EVENTS.INSIGHTS_VIEWED, {
            totalWords: value.data.totalWords,
            hasWpm: value.data.wpm !== null,
          });
        }
      });
  }, []);

  useEffect(load, [load]);

  const insights = result?.ok ? result.data : null;
  const empty = insights !== null && insights.totalWords === 0 && insights.days.length === 0;

  return (
    <section className="space-y-4" aria-labelledby="dictation-insights-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h2 id="dictation-insights-heading" className="text-eyebrow">
            {t("Insights")}
          </h2>
          <Tabs
            variant="pill"
            ariaLabel={t("Insights")}
            activeTab={tab}
            onChange={setTab}
            tabs={[
              { id: "insights", label: t("Your stats") },
              { id: "leaderboard", label: t("Leaderboard") },
              ...(canSeeTeamUsage ? [{ id: "team" as const, label: t("Team usage") }] : []),
            ]}
          />
        </div>
        {tab === "insights" && insights && !empty ? <ShareButtons insights={insights} today={today} /> : null}
      </div>
      {tab === "team" ? (
        <TeamUsagePanel onForbidden={hideTeamUsage} />
      ) : tab === "leaderboard" ? (
        <LeaderboardPanel />
      ) : !result ? (
        <LoadingState label={t("Loading your insights…")} rows={2} />
      ) : !insights ? (
        <div className="space-y-3">
          <InlineNotice tone={!result.ok && result.error !== "signed_out" ? "warning" : "info"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {!result.ok && result.error === "offline"
                  ? t("You're offline. Showing what this Mac counted.")
                  : !result.ok && result.error === "signed_out"
                    ? t("Sign in to see your insights. Showing what this Mac counted.")
                    : t("Insights couldn't load. Showing what this Mac counted.")}
              </span>
              <Button size="xs" variant="outline" onClick={load}>
                {t("Try again")}
              </Button>
            </div>
          </InlineNotice>
          {fallback}
        </div>
      ) : empty ? (
        <EmptyState
          variant="compact"
          title={t("Your insights start with your first dictation")}
          description={t("Dictate into any app and your speed, streak and top apps show up here.")}
        />
      ) : (
        <InsightsPanel insights={insights} today={today} />
      )}
    </section>
  );
}

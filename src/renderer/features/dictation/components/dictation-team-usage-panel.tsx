import { useEffect, useMemo, useState } from "react";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@renderer/components/ui/avatar";
import { Button } from "@renderer/components/ui/button";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Input } from "@renderer/components/ui/input";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { Popover, PopoverContent, PopoverTrigger } from "@renderer/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@renderer/components/ui/select";
import { Tabs } from "@renderer/components/ui/tabs";
import { FLOW_INSIGHTS_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { createNumberFormat, getIntlLocale, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { FlowResult } from "@shared/flow-insights";
import {
  TEAM_USAGE_CSV_COLUMNS,
  type TeamUsage,
  type TeamUsageCsvColumn,
  type TeamUsageExportResult,
  type TeamUsageMember,
  type TeamUsageRange,
} from "@shared/flow-team-usage";
import { initials } from "../lib/flow-insights";
import {
  activeUsersSeries,
  isTeamUsageEmpty,
  searchMembers,
  sortMembers,
  stackedWeeks,
  type ActiveUsersGranularity,
  type MemberSort,
} from "../lib/flow-team-usage";

const CARD = "rounded-2xl border border-border bg-card p-5";
const ALL_APPS = "__all__";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(getIntlLocale(), { ...options, timeZone: "UTC" });
}

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function roleLabel(role: string): string {
  if (role === "owner") return t("Owner");
  if (role === "admin") return t("Admin");
  if (role === "pm") return t("PM");
  return t("Member");
}

function columnLabel(column: TeamUsageCsvColumn): string {
  switch (column) {
    case "user":
      return t("User");
    case "email":
      return t("Email");
    case "app":
      return t("App");
    case "words":
      return t("Words");
    default:
      return t("Takes");
  }
}

function lastActiveLabel(value: string | null): string {
  if (!value) return t("Never");
  const date = DATE.test(value) ? utcDate(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat({ month: "short", day: "numeric", year: "numeric" }).format(date);
}

function UsageTile({ label, value, change }: { label: string; value: number; change?: number | null }) {
  const number = useMemo(() => createNumberFormat(), []);
  const percent = useMemo(
    () => createNumberFormat({ style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }),
    []
  );
  return (
    <div className="min-w-0 bg-card px-5 py-4">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-display text-[28px] leading-tight tracking-[-0.02em] text-foreground tabular-nums">
        {number.format(value)}
      </p>
      {change !== undefined && change !== null ? (
        <p
          className={cn(
            "mt-0.5 truncate text-caption tabular-nums",
            change > 0 ? "text-success" : change < 0 ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {t("{change} vs the previous period", { change: percent.format(change / 100) })}
        </p>
      ) : null}
    </div>
  );
}

function WordsByWeekChart({ weeks }: { weeks: TeamUsage["wordsByWeek"] }) {
  const bars = useMemo(() => stackedWeeks(weeks), [weeks]);
  const format = useMemo(() => dateFormat({ month: "short", day: "numeric" }), []);
  const number = useMemo(() => createNumberFormat(), []);
  if (bars.length === 0) return null;
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-small font-medium text-foreground">{t("Words per week")}</h3>
        <div className="flex items-center gap-3 text-caption text-muted-foreground" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-primary/70" />
            {t("Desktop")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-primary/30" />
            {t("Mobile")}
          </span>
        </div>
      </div>
      <div className="mt-4 flex h-32 items-end gap-1" role="list" aria-label={t("Words per week")}>
        {bars.map((week) => {
          const label = t("Week of {date}: {desktop} desktop words, {mobile} mobile words", {
            date: format.format(utcDate(week.weekStart)),
            desktop: number.format(week.desktopWords),
            mobile: number.format(week.mobileWords),
          });
          return (
            <div key={week.weekStart} role="listitem" aria-label={label} title={label} className="flex h-full flex-1 flex-col justify-end">
              {week.words > 0 ? (
                <>
                  <div className="w-full rounded-t-[4px] bg-primary/30" style={{ height: `${week.mobileHeight}%` }} />
                  <div
                    className={cn("w-full bg-primary/70", week.mobileWords > 0 ? "" : "rounded-t-[4px]")}
                    style={{ height: `${week.desktopHeight}%` }}
                  />
                </>
              ) : (
                <div className="h-[3%] w-full rounded-t-[4px] bg-foreground/[0.07]" />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-caption text-muted-foreground">
        <span>{format.format(utcDate(bars[0].weekStart))}</span>
        <span>{format.format(utcDate(bars[bars.length - 1].weekStart))}</span>
      </div>
    </div>
  );
}

function ActiveUsersChart({ active }: { active: TeamUsage["activeUsers"] }) {
  const [granularity, setGranularity] = useState<ActiveUsersGranularity>("weekly");
  const bars = useMemo(() => activeUsersSeries(active, granularity), [active, granularity]);
  const format = useMemo(
    () => dateFormat(granularity === "monthly" ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" }),
    [granularity]
  );
  const number = useMemo(() => createNumberFormat(), []);
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-small font-medium text-foreground">{t("Active users")}</h3>
        <Tabs
          variant="segmented"
          ariaLabel={t("Active users")}
          activeTab={granularity}
          onChange={setGranularity}
          tabs={[
            { id: "daily", label: t("Daily") },
            { id: "weekly", label: t("Weekly") },
            { id: "monthly", label: t("Monthly") },
          ]}
        />
      </div>
      {bars.length === 0 ? (
        <p className="mt-3 text-caption text-muted-foreground">{t("No activity in this period yet.")}</p>
      ) : (
        <>
          <div className="mt-4 flex h-28 items-end gap-[2px]" role="list" aria-label={t("Active users")}>
            {bars.map((bar) => {
              const label = t("{date}: {users} active users", {
                date: format.format(utcDate(bar.date)),
                users: number.format(bar.users),
              });
              return (
                <div key={bar.date} role="listitem" aria-label={label} title={label} className="flex h-full flex-1 items-end">
                  <div
                    className={cn("w-full rounded-t-[3px]", bar.users > 0 ? "bg-primary/70" : "bg-foreground/[0.07]")}
                    style={{ height: `${Math.max(3, bar.height)}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-caption text-muted-foreground">
            <span>{format.format(utcDate(bars[0].date))}</span>
            <span>{format.format(utcDate(bars[bars.length - 1].date))}</span>
          </div>
        </>
      )}
    </div>
  );
}

function TopApps({ usage }: { usage: TeamUsage }) {
  const number = useMemo(() => createNumberFormat(), []);
  const percent = useMemo(() => createNumberFormat({ style: "percent", maximumFractionDigits: 1 }), []);
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-small font-medium text-foreground">{t("Top apps")}</h3>
        <p className="text-caption text-muted-foreground">
          {t("{count} apps in total", { count: number.format(usage.distinctApps) })}
        </p>
      </div>
      {usage.topApps.length === 0 ? (
        <p className="mt-3 text-caption text-muted-foreground">{t("No activity in this period yet.")}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {usage.topApps.map((row) => (
            <li key={row.app}>
              <div className="flex items-baseline justify-between gap-3 text-small">
                <span className="truncate text-foreground">{row.app}</span>
                <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                  {number.format(row.words)} · {percent.format(row.share / 100)}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${row.share}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SortHeader({
  label,
  column,
  sort,
  ascending,
  onSort,
}: {
  label: string;
  column: MemberSort;
  sort: MemberSort;
  ascending: boolean;
  onSort: (column: MemberSort) => void;
}) {
  const active = sort === column;
  return (
    <th
      scope="col"
      aria-sort={active ? (ascending ? "ascending" : "descending") : "none"}
      className="px-3 py-2 text-end font-normal"
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn("inline-flex items-center gap-1 hover:text-foreground", active ? "text-foreground" : "")}
      >
        {label}
        <span aria-hidden="true">{active ? (ascending ? "↑" : "↓") : ""}</span>
      </button>
    </th>
  );
}

function MembersTable({ members }: { members: TeamUsageMember[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MemberSort>("words");
  const [ascending, setAscending] = useState(false);
  const rows = useMemo(() => sortMembers(searchMembers(members, query), sort, ascending), [members, query, sort, ascending]);
  const number = useMemo(() => createNumberFormat(), []);
  const onSort = (column: MemberSort) => {
    setAscending(column === sort ? !ascending : false);
    setSort(column);
  };
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-small font-medium text-foreground">{t("Members")}</h3>
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Search members")}
          aria-label={t("Search members")}
          className="h-8 w-56"
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-caption text-muted-foreground">{t("No members match your search.")}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-small">
            <thead className="text-caption text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="px-3 py-2 text-start font-normal">{t("Member")}</th>
                <th scope="col" className="px-3 py-2 text-start font-normal">{t("Role")}</th>
                <SortHeader label={t("Words")} column="words" sort={sort} ascending={ascending} onSort={onSort} />
                <th scope="col" className="px-3 py-2 text-end font-normal">{t("Takes")}</th>
                <SortHeader label={t("Last active")} column="lastActive" sort={sort} ascending={ascending} onSort={onSort} />
              </tr>
            </thead>
            <tbody>
              {rows.map((member) => (
                <tr key={member.userId} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar size="sm">
                        {member.image ? <AvatarImage src={member.image} alt="" /> : null}
                        <AvatarFallback>{initials(member.name ?? member.email)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-foreground">{member.name ?? member.email ?? t("Teammate")}</p>
                        {member.name && member.email ? (
                          <p className="truncate text-caption text-muted-foreground" dir="ltr">{member.email}</p>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{roleLabel(member.role)}</td>
                  <td className="px-3 py-2 text-end tabular-nums text-foreground">{number.format(member.words)}</td>
                  <td className="px-3 py-2 text-end tabular-nums text-muted-foreground">{number.format(member.takes)}</td>
                  <td className="px-3 py-2 text-end text-muted-foreground">{lastActiveLabel(member.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Stays mounted across filter changes so a running export keeps its state; `disabled` only blocks new ones. */
function ExportButton({
  range,
  app,
  disabled,
  onForbidden,
}: {
  range: TeamUsageRange;
  app: string | null;
  disabled: boolean;
  onForbidden: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState<TeamUsageCsvColumn[]>([...TEAM_USAGE_CSV_COLUMNS]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TeamUsageExportResult | null>(null);

  const toggle = (column: TeamUsageCsvColumn, checked: boolean) =>
    setColumns((current) =>
      TEAM_USAGE_CSV_COLUMNS.filter((item) => (item === column ? checked : current.includes(item)))
    );

  const exportCsv = async () => {
    if (disabled) return;
    setBusy(true);
    setResult(null);
    const value = await window.collabute.flow
      .exportTeamUsage({ range, app }, columns)
      .catch(() => ({ ok: false, error: "failed" }) as const);
    setBusy(false);
    if (!value.ok && value.error === "forbidden") return onForbidden();
    if (!value.ok && value.error === "canceled") return;
    setOpen(false);
    setResult(value);
    if (value.ok) {
      trackEvent(FLOW_INSIGHTS_EVENTS.TEAM_USAGE_EXPORTED, {
        range,
        columns: columns.length,
        appFilter: app !== null,
        truncated: value.truncated,
      });
    }
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" disabled={disabled && !busy}>
            <HugeiconsIcon icon={Download01Icon} size={14} />
            {busy ? t("Exporting…") : t("Export CSV")}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-60 space-y-3">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-caption text-muted-foreground">{t("Columns (each row is one day)")}</legend>
            {TEAM_USAGE_CSV_COLUMNS.map((column) => (
              <label key={column} className="flex items-center gap-2 text-small text-foreground">
                <input
                  type="checkbox"
                  checked={columns.includes(column)}
                  onChange={(event) => toggle(column, event.target.checked)}
                  className="size-4 shrink-0 rounded-[4px] accent-primary"
                />
                {columnLabel(column)}
              </label>
            ))}
          </fieldset>
          <Button
            size="sm"
            className="w-full"
            disabled={busy || disabled || columns.length === 0}
            onClick={() => void exportCsv()}
          >
            {busy ? t("Exporting…") : t("Export")}
          </Button>
        </PopoverContent>
      </Popover>
      {result ? (
        <div className="basis-full" aria-live="polite">
          <InlineNotice tone={result.ok ? (result.truncated ? "warning" : "success") : "error"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {result.ok
                  ? result.truncated
                    ? t("Saved {file}. It has only the first 100,000 rows; export a shorter range for the rest.", {
                        file: result.filename,
                      })
                    : t("Saved {file}.", { file: result.filename })
                  : result.error === "offline"
                    ? t("You're offline.")
                    : t("The CSV couldn't be exported. Try again.")}
              </span>
              {result.ok ? (
                <Button size="xs" variant="outline" onClick={() => void window.collabute.flow.showTeamUsageExport()}>
                  {t("Show in Finder")}
                </Button>
              ) : null}
            </div>
          </InlineNotice>
        </div>
      ) : null}
    </>
  );
}

/** Org-wide Flow usage for owners and admins. `onForbidden` hides the tab when the gateway says no. */
export function TeamUsagePanel({ onForbidden }: { onForbidden: () => void }) {
  const [range, setRange] = useState<TeamUsageRange>("30d");
  const [app, setApp] = useState<string | null>(null);
  const [apps, setApps] = useState<{ range: TeamUsageRange; names: string[] } | null>(null);
  const [result, setResult] = useState<FlowResult<TeamUsage> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [noOrg, setNoOrg] = useState(false);

  useEffect(() => {
    let active = true;
    setResult(null);
    void window.collabute.flow
      .getTeamUsage({ range, app })
      .catch(() => ({ ok: false, error: "failed" }) as const)
      .then((value) => {
        if (!active) return;
        if (!value.ok && value.error === "forbidden") return onForbidden();
        setResult(value);
        if (!value.ok) return;
        setNoOrg(value.data.reason === "no_org");
        if (app === null) setApps({ range, names: value.data.topApps.map((row) => row.app) });
        trackEvent(FLOW_INSIGHTS_EVENTS.TEAM_USAGE_VIEWED, {
          range,
          appFilter: app !== null,
          members: value.data.totals.members,
          activeUsers: value.data.totals.activeUsers,
          noOrg: value.data.reason === "no_org",
        });
      });
    return () => {
      active = false;
    };
  }, [range, app, attempt, onForbidden]);

  // A filtered response lists only that app, so with a filter on, the dropdown's apps for a new range come from
  // an unfiltered request.
  const appsRange = apps?.range ?? null;
  useEffect(() => {
    if (app === null || appsRange === range) return;
    let active = true;
    void window.collabute.flow
      .getTeamUsage({ range, app: null })
      .catch(() => ({ ok: false, error: "failed" }) as const)
      .then((value) => {
        if (active && value.ok) setApps({ range, names: value.data.topApps.map((row) => row.app) });
      });
    return () => {
      active = false;
    };
  }, [range, app, appsRange]);

  const usage = result?.ok ? result.data : null;
  const appNames = apps?.names ?? [];
  // Keep the picked app selectable even when it's not in the new range's top apps.
  const appOptions = app !== null && !appNames.includes(app) ? [app, ...appNames] : appNames;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            variant="segmented"
            ariaLabel={t("Usage period")}
            activeTab={range}
            onChange={setRange}
            tabs={[
              { id: "7d", label: t("7 days") },
              { id: "30d", label: t("30 days") },
              { id: "90d", label: t("90 days") },
              { id: "all", label: t("All time") },
            ]}
          />
          {appOptions.length > 0 ? (
            <Select value={app ?? ALL_APPS} onValueChange={(value) => setApp(value === ALL_APPS ? null : value)}>
              <SelectTrigger className="h-8 w-44 rounded-full" aria-label={t("Filter by app")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_APPS}>{t("All apps")}</SelectItem>
                {appOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        {noOrg ? null : <ExportButton range={range} app={app} disabled={!usage} onForbidden={onForbidden} />}
      </div>
      {!result ? (
        <LoadingState label={t("Loading team usage…")} rows={2} />
      ) : !usage ? (
        <InlineNotice tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {!result.ok && result.error === "offline"
                ? t("You're offline.")
                : !result.ok && result.error === "signed_out"
                  ? t("Sign in to see team usage.")
                  : t("Team usage couldn't load.")}
            </span>
            <Button size="xs" variant="outline" onClick={() => setAttempt((value) => value + 1)}>
              {t("Try again")}
            </Button>
          </div>
        </InlineNotice>
      ) : usage.reason === "no_org" ? (
        <EmptyState variant="compact" title={t("Join or create a team to see its usage")} />
      ) : isTeamUsageEmpty(usage) ? (
        <EmptyState
          variant="compact"
          title={t("No one on your team has dictated in this period")}
          description={t("Words your team dictates with Flow show up here.")}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border @[640px]/page:grid-cols-4">
            <UsageTile label={t("Words")} value={usage.totals.words} change={usage.change.words} />
            <UsageTile label={t("Active users")} value={usage.totals.activeUsers} change={usage.change.activeUsers} />
            <UsageTile label={t("Takes")} value={usage.totals.takes} />
            <UsageTile label={t("Members")} value={usage.totals.members} />
          </div>
          <WordsByWeekChart weeks={usage.wordsByWeek} />
          <div className="grid gap-3 @[640px]/page:grid-cols-2">
            <ActiveUsersChart active={usage.activeUsers} />
            <TopApps usage={usage} />
          </div>
          <MembersTable members={usage.members} />
        </>
      )}
    </div>
  );
}

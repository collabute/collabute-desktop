import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckListIcon, CheckmarkCircle01Icon, CloudIcon, NineCircleIcon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "framer-motion";
import type {
  VercelBillingSummaryArtifactData,
  VercelBuildLogSummaryArtifactData,
  VercelDeploymentStatusArtifactData,
  VercelProjectSelectionArtifactData,
  VercelRuntimeIncidentSummaryArtifactData,
} from "../types";
import { Badge } from "../../ui/badge";
import { cn } from "../../../lib/utils";
import type { ReactNode } from "react";

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — VERCEL ARTIFACT CARDS
 *
 * Read top-to-bottom. Each `at` value is ms after mount.
 *
 *   0ms   card shell fades in, scale 0.985 -> 1.0
 * 100ms   metadata rows slide in (staggered 35ms)
 * 200ms   secondary details become visible
 * ───────────────────────────────────────────────────────── */

const TIMING = {
  shellAppear: 0.24,
  rowStagger: 0.035,
  detailsDelay: 0.2,
};

const SPRING = {
  shell: { type: "spring" as const, stiffness: 320, damping: 28 },
  row: { type: "spring" as const, stiffness: 360, damping: 30 },
};

function formatRelativeTime(
  dateLike: string | null | undefined
): string | null {
  if (!dateLike) return null;

  const date = new Date(dateLike);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
}

function formatDateTime(dateLike: string | null | undefined): string | null {
  if (!dateLike) return null;
  const date = new Date(dateLike);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString();
}

function normalizeUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

function openExternal(url: string) {
  const normalized = normalizeUrl(url);
  void window.collabute.shell.openExternal(normalized);
}

function getDeploymentStateTone(stateRaw: string | null | undefined): {
  label: string;
  className: string;
  isCritical: boolean;
} {
  const state = (stateRaw ?? "unknown").toLowerCase();

  if (state.includes("ready") || state.includes("success")) {
    return {
      label: stateRaw ?? "READY",
      className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
      isCritical: false,
    };
  }
  if (
    state.includes("error") ||
    state.includes("fail") ||
    state.includes("canceled")
  ) {
    return {
      label: stateRaw ?? "FAILED",
      className: "bg-red-500/10 text-red-400 border-red-500/30",
      isCritical: true,
    };
  }
  return {
    label: stateRaw ?? "PENDING",
    className: "bg-orange-500/10 text-orange-400 border-orange-500/30",
    isCritical: false,
  };
}

function Shell({
  title,
  count,
  critical,
  children,
}: {
  title: string;
  count?: number;
  critical?: boolean;
  children: ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { ...SPRING.shell, duration: TIMING.shellAppear }
      }
      className={cn(
        "bg-card rounded-xl p-4 border text-xs",
        critical ? "border-red-500/30" : "border-border"
      )}
    >
      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
        <HugeiconsIcon icon={CloudIcon} className="shrink-0 transition-colors" />
        <span className="font-medium">{title}</span>
        {typeof count === "number" ? (
          <span className="ml-auto bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
            {count}
          </span>
        ) : null}
      </div>
      {children}
    </motion.div>
  );
}

function Row({
  index,
  children,
  className,
}: {
  index: number;
  children: ReactNode;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : {
              ...SPRING.row,
              duration: 0.18,
              delay: index * TIMING.rowStagger,
            }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function VercelProjectSelectionCard({
  data,
}: {
  data: VercelProjectSelectionArtifactData;
}) {
  if (data.error) {
    return (
      <Shell title="Vercel Project Lookup" critical>
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 shrink-0" />
          <p>{data.error}</p>
        </div>
      </Shell>
    );
  }

  if (data.selectionKind === "project_detail" && data.project) {
    return (
      <Shell title="Vercel Project">
        <div className="space-y-2">
          <Row index={0} className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-medium text-foreground truncate">
              {data.project.name}
            </p>
            <Badge variant="outline" className="text-[10px]">
              {data.project.framework ?? "framework unknown"}
            </Badge>
          </Row>
          {data.project.latestDeploymentUrl ? (
            <Row
              index={1}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
            >
              <p className="truncate text-muted-foreground">
                {data.project.latestDeploymentUrl}
              </p>
              <button
                type="button"
                onClick={() => openExternal(data.project!.latestDeploymentUrl!)}
                className="shrink-0 rounded-md px-2 py-1 text-foreground hover:bg-muted transition-colors"
                title="Open deployment"
              >
                <HugeiconsIcon icon={SquareArrowUp01Icon} />
              </button>
            </Row>
          ) : null}
          {Array.isArray(data.project.domains) &&
          data.project.domains.length > 0 ? (
            <Row index={2} className="text-muted-foreground">
              Domains: {data.project.domains.slice(0, 3).join(", ")}
            </Row>
          ) : null}
        </div>
      </Shell>
    );
  }

  const items =
    data.selectionKind === "team"
      ? (data.teams ?? []).map((team) => team.name)
      : (data.projects ?? []).map((project) => project.name);
  const isTeamSelection = data.selectionKind === "team";

  return (
    <Shell
      title={isTeamSelection ? "Vercel Teams" : "Vercel Projects"}
      count={items.length}
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No results found.</p>
      ) : (
        <div className="space-y-1.5">
          {items.slice(0, 8).map((name, index) => (
            <Row
              key={`${name}-${index}`}
              index={index}
              className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground truncate"
            >
              {name}
            </Row>
          ))}
        </div>
      )}
    </Shell>
  );
}

export function VercelDeploymentStatusCard({
  data,
}: {
  data: VercelDeploymentStatusArtifactData;
}) {
  if (data.error) {
    return (
      <Shell title="Deployment Status" critical>
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 shrink-0" />
          <p>{data.error}</p>
        </div>
      </Shell>
    );
  }

  const deployment = data.deployment ?? data.latestDeployment ?? null;
  if (!deployment) {
    return (
      <Shell title="Deployment Status">
        <p className="text-sm text-muted-foreground">
          No deployment details available.
        </p>
      </Shell>
    );
  }

  const stateTone = getDeploymentStateTone(deployment.state);
  const createdRelative = formatRelativeTime(deployment.createdAt);
  const createdExact = formatDateTime(deployment.createdAt);
  const readyRelative = formatRelativeTime(data.deployment?.readyAt ?? null);
  const recent = (data.deployments ?? []).slice(0, 3);

  return (
    <Shell title="Deployment Status" critical={stateTone.isCritical}>
      <div className="space-y-2.5">
        <Row index={0} className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={cn("text-[10px] border", stateTone.className)}
          >
            {stateTone.label}
          </Badge>
          {deployment.target ? (
            <Badge variant="outline" className="text-[10px]">
              {deployment.target}
            </Badge>
          ) : null}
          {deployment.id ? (
            <span className="ml-auto text-[10px] text-muted-foreground">
              #{deployment.id.slice(0, 8)}
            </span>
          ) : null}
        </Row>

        {deployment.url ? (
          <Row
            index={1}
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
          >
            <p className="truncate text-muted-foreground">{deployment.url}</p>
            <button
              type="button"
              onClick={() => openExternal(deployment.url!)}
              className="shrink-0 rounded-md px-2 py-1 text-foreground hover:bg-muted transition-colors"
              title="Open deployment"
            >
              <HugeiconsIcon icon={SquareArrowUp01Icon} />
            </button>
          </Row>
        ) : null}

        {createdRelative ? (
          <Row index={2} className="text-muted-foreground">
            Created {createdRelative}
            {createdExact ? ` (${createdExact})` : ""}
          </Row>
        ) : null}
        {readyRelative ? (
          <Row index={3} className="text-muted-foreground">
            Ready {readyRelative}
          </Row>
        ) : null}

        {recent.length > 1 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="pt-1"
          >
            <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              Recent deployments
            </p>
            <div className="space-y-1">
              {recent.map((item, index) => (
                <Row
                  key={`${item.id ?? "deployment"}-${index}`}
                  index={index + 4}
                  className="flex items-center gap-2 text-[11px] text-muted-foreground"
                >
                  <span className="truncate">
                    {item.url ?? item.id ?? "unknown deployment"}
                  </span>
                  <span className="ml-auto">{item.state ?? "UNKNOWN"}</span>
                </Row>
              ))}
            </div>
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

export function VercelBuildLogSummaryCard({
  data,
}: {
  data: VercelBuildLogSummaryArtifactData;
}) {
  if (data.error) {
    return (
      <Shell title="Build Log Summary" critical>
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 shrink-0" />
          <p>{data.error}</p>
        </div>
      </Shell>
    );
  }

  const rootCauses = Array.isArray(data.rootCauses) ? data.rootCauses : [];
  const likelyFixes = Array.isArray(data.likelyFixes) ? data.likelyFixes : [];
  const sampleLogs = Array.isArray(data.sampleLogs) ? data.sampleLogs : [];

  return (
    <Shell title="Build Failure Analysis" count={data.totalLines}>
      <div className="space-y-2.5">
        <Row index={0} className="flex items-center gap-2">
          {rootCauses.length > 0 ? (
            <Badge
              variant="outline"
              className="border-red-500/30 bg-red-500/10 text-red-300"
            >
              <HugeiconsIcon icon={NineCircleIcon} />
              Root causes found
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            >
              <HugeiconsIcon icon={CheckmarkCircle01Icon} />
              No clear root cause
            </Badge>
          )}
        </Row>

        {rootCauses.length > 0 ? (
          <div className="space-y-1.5">
            {rootCauses.slice(0, 4).map((cause, index) => (
              <Row
                key={`${cause.label}-${index}`}
                index={index + 1}
                className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground"
              >
                <span className="text-foreground font-medium">
                  {cause.label}
                </span>
                <span className="ml-2 text-muted-foreground">
                  ({cause.count})
                </span>
              </Row>
            ))}
          </div>
        ) : null}

        {likelyFixes.length > 0 ? (
          <Row
            index={6}
            className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-muted-foreground"
          >
            <span className="text-foreground font-medium">Likely fix:</span>{" "}
            {likelyFixes[0]}
          </Row>
        ) : null}

        {sampleLogs.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="space-y-1"
          >
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Example lines
            </p>
            {sampleLogs.slice(0, 2).map((line, index) => (
              <Row
                key={`log-line-${index}`}
                index={index + 7}
                className="rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground"
              >
                {line}
              </Row>
            ))}
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

export function VercelRuntimeIncidentSummaryCard({
  data,
}: {
  data: VercelRuntimeIncidentSummaryArtifactData;
}) {
  if (data.error) {
    return (
      <Shell title="Runtime Incident Summary" critical>
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 shrink-0" />
          <p>{data.error}</p>
        </div>
      </Shell>
    );
  }

  const incidents = Array.isArray(data.incidents) ? data.incidents : [];
  const hasIncidents = incidents.length > 0 && data.incidentCount > 0;

  return (
    <Shell
      title="Runtime Incident Summary"
      count={data.totalEntries}
      critical={hasIncidents}
    >
      <div className="space-y-2.5">
        <Row index={0} className="flex items-center gap-2">
          {hasIncidents ? (
            <Badge
              variant="outline"
              className="border-orange-500/30 bg-orange-500/10 text-orange-300"
            >
              <HugeiconsIcon icon={NineCircleIcon} />
              {data.incidentCount} incident pattern
              {data.incidentCount === 1 ? "" : "s"}
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            >
              <HugeiconsIcon icon={CheckmarkCircle01Icon} />
              No incident spikes
            </Badge>
          )}
        </Row>

        {hasIncidents ? (
          <div className="space-y-1.5">
            {incidents.slice(0, 4).map((incident, index) => (
              <Row
                key={`${incident.signature}-${index}`}
                index={index + 1}
                className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground"
              >
                <div className="flex items-start gap-2">
                  <HugeiconsIcon icon={CheckListIcon} className="mt-0.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-foreground">
                      [{incident.level}] {incident.sampleMessage}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {incident.count} hit{incident.count === 1 ? "" : "s"}
                      {incident.statusCode
                        ? ` • HTTP ${incident.statusCode}`
                        : ""}
                    </p>
                  </div>
                </div>
              </Row>
            ))}
          </div>
        ) : null}

        {data.filters ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="flex flex-wrap gap-1.5"
          >
            {data.filters.environment ? (
              <Badge variant="outline" className="text-[10px]">
                env:{data.filters.environment}
              </Badge>
            ) : null}
            {data.filters.statusCode ? (
              <Badge variant="outline" className="text-[10px]">
                status:{data.filters.statusCode}
              </Badge>
            ) : null}
            {data.filters.since ? (
              <Badge variant="outline" className="text-[10px]">
                since:{data.filters.since}
              </Badge>
            ) : null}
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

export function VercelBillingSummaryCard({
  data,
}: {
  data: VercelBillingSummaryArtifactData;
}) {
  if (data.error) {
    return (
      <Shell title="Billing Summary" critical>
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
          <HugeiconsIcon icon={NineCircleIcon} className="mt-0.5 shrink-0" />
          <p>{data.error}</p>
        </div>
      </Shell>
    );
  }

  const daily = Array.isArray(data.dailyTrend) ? data.dailyTrend : [];
  const maxDaily = Math.max(1, ...daily.map((entry) => entry.amount || 0));
  const topServices = Array.isArray(data.topServices) ? data.topServices : [];
  const topProjects = Array.isArray(data.topProjects) ? data.topProjects : [];
  const gaps = Array.isArray(data.optimizationGaps)
    ? data.optimizationGaps
    : [];

  return (
    <Shell title="Billing Summary">
      <div className="space-y-2.5">
        <Row index={0} className="flex items-center justify-between gap-2">
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          >
            Total {data.totalCost.currency} {data.totalCost.amount.toFixed(2)}
          </Badge>
          <span className="text-[11px] text-muted-foreground">
            {new Date(data.from).toLocaleDateString()} -{" "}
            {new Date(data.to).toLocaleDateString()}
          </span>
        </Row>

        {topServices.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Top services
            </p>
            {topServices.slice(0, 3).map((service, index) => (
              <Row
                key={`${service.name}-${index}`}
                index={index + 1}
                className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground">
                    {service.name}
                  </span>
                  <span className="text-[11px]">
                    {service.amount.toFixed(2)} ({service.pct.toFixed(1)}%)
                  </span>
                </div>
              </Row>
            ))}
          </div>
        ) : null}

        {topProjects.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Top projects
            </p>
            {topProjects.slice(0, 3).map((project, index) => (
              <Row
                key={`${project.project}-${index}`}
                index={index + 4}
                className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-muted-foreground"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground">
                    {project.project}
                  </span>
                  <span className="text-[11px]">
                    {project.amount.toFixed(2)} ({project.pct.toFixed(1)}%)
                  </span>
                </div>
              </Row>
            ))}
          </div>
        ) : null}

        {daily.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="space-y-1"
          >
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Daily trend (last {Math.min(daily.length, 14)}d)
            </p>
            <div className="flex items-end gap-1 rounded-lg border border-border bg-muted/20 px-2 py-2">
              {daily.slice(-14).map((entry) => (
                <div
                  key={entry.date}
                  className="flex-1 rounded-sm bg-emerald-400/70"
                  style={{
                    height: `${Math.max(3, Math.round((entry.amount / maxDaily) * 28))}px`,
                  }}
                  title={`${entry.date}: ${entry.amount.toFixed(2)}`}
                />
              ))}
            </div>
          </motion.div>
        ) : null}

        {gaps.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Optimization gaps
            </p>
            {gaps.slice(0, 3).map((gap, index) => (
              <Row
                key={`${gap.title}-${index}`}
                index={index + 7}
                className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-orange-200"
              >
                <p className="text-foreground font-medium">{gap.title}</p>
                <p className="text-[11px] mt-0.5">
                  Potential impact: ${gap.impactUsd.toFixed(2)} -{" "}
                  {gap.suggestion}
                </p>
              </Row>
            ))}
          </div>
        ) : null}

        {Array.isArray(data.notes) && data.notes.length > 0 ? (
          <div className="space-y-1">
            {data.notes.slice(0, 2).map((note, index) => (
              <p
                key={`note-${index}`}
                className="text-[11px] text-muted-foreground"
              >
                {note}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

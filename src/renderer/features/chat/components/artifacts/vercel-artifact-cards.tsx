import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "framer-motion";
import type {
  VercelBillingSummaryArtifactData,
  VercelBuildLogSummaryArtifactData,
  VercelDeploymentStatusArtifactData,
  VercelProjectSelectionArtifactData,
  VercelRuntimeIncidentSummaryArtifactData,
} from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import type { ReactNode } from "react";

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

function normalizeUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

function openExternal(url: string) {
  const normalized = normalizeUrl(url);
  void window.collabute.shell.openExternal(normalized);
}

function getStateColor(
  stateRaw: string | null | undefined
): "emerald" | "red" | "orange" {
  const state = (stateRaw ?? "").toLowerCase();
  if (state.includes("ready") || state.includes("success")) return "emerald";
  if (
    state.includes("error") ||
    state.includes("fail") ||
    state.includes("canceled")
  )
    return "red";
  return "orange";
}

function getStateDotClass(color: "emerald" | "red" | "orange"): string {
  switch (color) {
    case "emerald":
      return "bg-emerald-500 shadow-[0_0_4px_rgba(34,197,94,0.4)]";
    case "red":
      return "bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.4)]";
    case "orange":
      return "bg-orange-500 shadow-[0_0_4px_rgba(245,158,11,0.4)]";
  }
}

function getStateLabelClass(color: "emerald" | "red" | "orange"): string {
  switch (color) {
    case "emerald":
      return "text-emerald-500";
    case "red":
      return "text-red-400";
    case "orange":
      return "text-orange-400";
  }
}

function getIncidentBorderColor(
  level: string | null | undefined
): string {
  const l = (level ?? "").toLowerCase();
  if (l.includes("error") || l.includes("critical") || l.includes("fatal"))
    return "border-l-red-500";
  if (l.includes("warn") || l.includes("warning")) return "border-l-orange-500";
  return "border-l-muted-foreground/30";
}

function Shell({
  critical,
  children,
}: {
  title?: string;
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
        "bg-card rounded-xl p-5 border text-xs transition-colors hover:border-border/80",
        critical ? "border-red-500/30" : "border-border"
      )}
    >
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

function StateDot({ color }: { color: "emerald" | "red" | "orange" }) {
  return (
    <span
      className={cn(
        "inline-block h-1.5 w-1.5 rounded-full",
        getStateDotClass(color)
      )}
    />
  );
}

function ErrorBlock({
  message,
}: {
  message: string;
}) {
  return (
    <Shell critical>
      <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
        <HugeiconsIcon icon={Cancel01Icon} className="mt-0.5 shrink-0" />
        <p className="text-[12px]">{message}</p>
      </div>
    </Shell>
  );
}

/* ─────────────────────────────────────────────────────────
 * PROJECT SELECTION CARD
 * ───────────────────────────────────────────────────────── */

export function VercelProjectSelectionCard({
  data,
}: {
  data: VercelProjectSelectionArtifactData;
}) {
  if (data.error) {
    return <ErrorBlock message={data.error} />;
  }

  if (data.selectionKind === "project_detail" && data.project) {
    const project = data.project;
    return (
      <Shell>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[13px] text-foreground tracking-tight truncate">
              {project.name}
            </span>
            {project.framework ? (
              <span className="ml-auto text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                {project.framework}
              </span>
            ) : null}
          </div>
          {project.latestDeploymentUrl ? (
            <Row index={0} className="space-y-1">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  openExternal(project.latestDeploymentUrl!);
                }}
                className="font-mono text-[14px] text-foreground hover:underline flex items-center gap-1.5"
              >
                {project.latestDeploymentUrl.replace(/^https?:\/\//, "")}
                <HugeiconsIcon
                  icon={SquareArrowUp01Icon}
                  className="text-muted-foreground text-[10px] shrink-0"
                />
              </a>
            </Row>
          ) : null}
          {Array.isArray(project.domains) && project.domains.length > 0 ? (
            <Row
              index={1}
              className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap"
            >
              {project.domains.slice(0, 3).map((domain, i) => (
                <span key={domain}>
                  {i > 0 && <span className="opacity-30">•</span>}
                  {domain}
                </span>
              ))}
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

  return (
    <Shell>
      <div className="space-y-1.5">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground/60 font-semibold mb-2">
          {data.selectionKind === "team" ? "Teams" : "Projects"}
        </p>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No results found.</p>
        ) : (
          <div className="space-y-1.5">
            {items.slice(0, 8).map((name, index) => (
              <Row
                key={`${name}-${index}`}
                index={index}
                className="text-[12px] text-foreground/80 py-0.5"
              >
                {name}
              </Row>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}

/* ─────────────────────────────────────────────────────────
 * DEPLOYMENT STATUS CARD
 * ───────────────────────────────────────────────────────── */

export function VercelDeploymentStatusCard({
  data,
}: {
  data: VercelDeploymentStatusArtifactData;
}) {
  if (data.error) {
    return <ErrorBlock message={data.error} />;
  }

  const deployment = data.deployment ?? data.latestDeployment ?? null;
  if (!deployment) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground">
          No deployment details available.
        </p>
      </Shell>
    );
  }

  const stateColor = getStateColor(deployment.state);
  const stateLabel = deployment.state ?? "unknown";
  const createdRelative = formatRelativeTime(deployment.createdAt);
  const recent = (data.deployments ?? []).slice(0, 3);

  return (
    <Shell critical={stateColor === "red"}>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[13px] text-foreground tracking-tight">
            {deployment.url
              ? deployment.url.replace(/^https?:\/\//, "").split(".")[0]
              : "Deployment"}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <StateDot color={stateColor} />
            <span
              className={cn(
                "text-[11px] font-medium uppercase tracking-wider",
                getStateLabelClass(stateColor)
              )}
            >
              {stateLabel}
            </span>
          </div>
        </div>

        {deployment.url ? (
          <Row index={0} className="space-y-1 mb-5">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                openExternal(deployment.url!);
              }}
              className="font-mono text-[14px] text-foreground hover:underline flex items-center gap-1.5"
            >
              {deployment.url.replace(/^https?:\/\//, "")}
              <HugeiconsIcon
                icon={SquareArrowUp01Icon}
                className="text-muted-foreground text-[10px] shrink-0"
              />
            </a>
            <div className="text-[10px] text-muted-foreground flex items-center gap-2">
              {createdRelative ? <span>Deployed {createdRelative}</span> : null}
              {deployment.target ? (
                <>
                  <span className="opacity-30">•</span>
                  <span>
                    {deployment.target.charAt(0).toUpperCase() +
                      deployment.target.slice(1)}{" "}
                    (main)
                  </span>
                </>
              ) : null}
              {deployment.id ? (
                <>
                  <span className="opacity-30">•</span>
                  <span className="font-mono">#{deployment.id.slice(0, 8)}</span>
                </>
              ) : null}
            </div>
          </Row>
        ) : null}

        {recent.length > 1 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="pt-4 border-t border-border/50 space-y-1.5"
          >
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground/60 font-semibold mb-2">
              Recent
            </p>
            {recent.map((item, index) => {
              const itemStateColor = getStateColor(item.state);
              return (
                <Row
                  key={`${item.id ?? "dep"}-${index}`}
                  index={index}
                  className="text-[11px] text-foreground/80 flex justify-between"
                >
                  <span className="truncate">
                    {item.url
                      ? item.url.replace(/^https?:\/\//, "").split(".")[0]
                      : item.id?.slice(0, 8) ?? "unknown"}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    <StateDot color={itemStateColor} />
                    <span className="text-muted-foreground font-mono">
                      {item.state ?? "unknown"}
                    </span>
                  </div>
                </Row>
              );
            })}
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

/* ─────────────────────────────────────────────────────────
 * BUILD LOG SUMMARY CARD
 * ───────────────────────────────────────────────────────── */

export function VercelBuildLogSummaryCard({
  data,
}: {
  data: VercelBuildLogSummaryArtifactData;
}) {
  if (data.error) {
    return <ErrorBlock message={data.error} />;
  }

  const rootCauses = Array.isArray(data.rootCauses) ? data.rootCauses : [];
  const likelyFixes = Array.isArray(data.likelyFixes) ? data.likelyFixes : [];
  const sampleLogs = Array.isArray(data.sampleLogs) ? data.sampleLogs : [];
  const hasRootCauses = rootCauses.length > 0;

  return (
    <Shell critical={hasRootCauses}>
      <div className="space-y-4">
        <Row index={0} className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {hasRootCauses ? (
              <HugeiconsIcon
                icon={Cancel01Icon}
                className="text-red-500 text-base shrink-0"
              />
            ) : (
              <HugeiconsIcon
                icon={CheckmarkCircle01Icon}
                className="text-emerald-500 text-base shrink-0"
              />
            )}
            <span className="font-medium text-[13px] text-foreground">
              {hasRootCauses
                ? `${data.totalLines} errors found during build`
                : "Build completed"}
            </span>
          </div>
          {data.idOrUrl ? (
            <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
              #{data.idOrUrl.slice(0, 8)}
            </span>
          ) : null}
        </Row>

        {hasRootCauses ? (
          <div className="space-y-2">
            {rootCauses.slice(0, 4).map((cause, index) => (
              <Row
                key={`cause-${index}`}
                index={index + 1}
                className="flex items-start gap-2.5"
              >
                <span className="text-red-400 font-bold mt-0.5 shrink-0">
                  {index + 1}.
                </span>
                <span className="text-[12px] text-foreground">
                  {cause.label}
                  <span className="text-muted-foreground ml-1.5">
                    ({cause.count})
                  </span>
                </span>
              </Row>
            ))}
          </div>
        ) : null}

        {likelyFixes.length > 0 ? (
          <Row
            index={6}
            className="bg-accent/5 border-l-[3px] border-l-accent p-3 rounded-r-md"
          >
            <p className="text-[10px] uppercase tracking-widest text-accent font-bold mb-1">
              Likely Fix
            </p>
            <p className="text-[12px] text-foreground/90">{likelyFixes[0]}</p>
          </Row>
        ) : null}

        {sampleLogs.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="rounded-md bg-[#0d0d0d] border border-border p-3"
          >
            {sampleLogs.slice(0, 2).map((line, index) => (
              <p
                key={`log-${index}`}
                className={cn(
                  "font-mono text-[11px] leading-relaxed",
                  "text-red-400"
                )}
              >
                {line}
              </p>
            ))}
            {sampleLogs.length > 2 ? (
              <p className="text-[11px] text-muted-foreground/30 mt-1">
                ... {data.totalLines - 2} more lines
              </p>
            ) : null}
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

/* ─────────────────────────────────────────────────────────
 * RUNTIME INCIDENT SUMMARY CARD
 * ───────────────────────────────────────────────────────── */

export function VercelRuntimeIncidentSummaryCard({
  data,
}: {
  data: VercelRuntimeIncidentSummaryArtifactData;
}) {
  if (data.error) {
    return <ErrorBlock message={data.error} />;
  }

  const incidents = Array.isArray(data.incidents) ? data.incidents : [];
  const hasIncidents = incidents.length > 0 && data.incidentCount > 0;

  return (
    <Shell critical={hasIncidents}>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[13px] text-foreground">
              {hasIncidents
                ? `${data.incidentCount} Active Incident${data.incidentCount === 1 ? "" : "s"}`
                : "No Active Incidents"}
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">
            Last 24h
          </span>
        </div>

        {hasIncidents ? (
          <div className="space-y-4">
            {incidents.slice(0, 4).map((incident, index) => (
              <Row
                key={`incident-${index}`}
                index={index}
                className={cn(
                  "border-l-2 pl-4 py-0.5",
                  getIncidentBorderColor(incident.level)
                )}
              >
                <div className="flex justify-between items-start mb-0.5">
                  <span className="text-[12px] font-medium text-foreground">
                    {incident.sampleMessage}
                  </span>
                  {incident.latestTimestamp ? (
                    <span className="text-[10px] text-muted-foreground shrink-0 ml-2">
                      {formatRelativeTime(incident.latestTimestamp)}
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                  <span>
                    {incident.count} occurrence{incident.count === 1 ? "" : "s"}
                  </span>
                  {incident.statusCode ? (
                    <>
                      <span className="opacity-30">•</span>
                      <span>HTTP {incident.statusCode}</span>
                    </>
                  ) : null}
                  {incident.level ? (
                    <>
                      <span className="opacity-30">•</span>
                      <span>{incident.level}</span>
                    </>
                  ) : null}
                </div>
              </Row>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground">
            <HugeiconsIcon
              icon={CheckmarkCircle01Icon}
              className="text-emerald-500 shrink-0"
            />
            <span className="text-[12px]">No incident patterns detected</span>
          </div>
        )}

        {data.filters ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: TIMING.detailsDelay }}
            className="flex flex-wrap gap-1.5"
          >
            {data.filters.environment ? (
              <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted/50 border border-border/50">
                env:{data.filters.environment}
              </span>
            ) : null}
            {data.filters.statusCode ? (
              <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted/50 border border-border/50">
                status:{data.filters.statusCode}
              </span>
            ) : null}
            {data.filters.since ? (
              <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted/50 border border-border/50">
                since:{data.filters.since}
              </span>
            ) : null}
          </motion.div>
        ) : null}
      </div>
    </Shell>
  );
}

/* ─────────────────────────────────────────────────────────
 * BILLING SUMMARY CARD
 * ───────────────────────────────────────────────────────── */

export function VercelBillingSummaryCard({
  data,
}: {
  data: VercelBillingSummaryArtifactData;
}) {
  if (data.error) {
    return <ErrorBlock message={data.error} />;
  }

  const daily = Array.isArray(data.dailyTrend) ? data.dailyTrend : [];
  const maxDaily = Math.max(1, ...daily.map((entry) => entry.amount || 0));
  const topServices = Array.isArray(data.topServices) ? data.topServices : [];
  const gaps = Array.isArray(data.optimizationGaps)
    ? data.optimizationGaps
    : [];

  return (
    <Shell>
      <div className="space-y-6">
        <Row index={0} className="flex items-baseline justify-between">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">
              Current Estimated Cost
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-foreground tracking-tight">
                {data.totalCost.currency} {data.totalCost.amount.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-muted-foreground font-mono block">
              {new Date(data.from).toLocaleDateString()} —{" "}
              {new Date(data.to).toLocaleDateString()}
            </span>
          </div>
        </Row>

        {topServices.length > 0 ? (
          <div className="space-y-2.5">
            {topServices.slice(0, 3).map((service, index) => (
              <Row
                key={`svc-${index}`}
                index={index + 1}
                className="space-y-1.5"
              >
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-foreground/80">{service.name}</span>
                  <span className="text-muted-foreground">
                    {service.amount.toFixed(2)}
                  </span>
                </div>
                <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      index === 0
                        ? "bg-foreground"
                        : "bg-foreground/40"
                    )}
                    style={{ width: `${Math.max(service.pct, 2)}%` }}
                  />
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
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground/60 font-semibold">
              Daily trend (last {Math.min(daily.length, 14)}d)
            </p>
            <div className="flex items-end gap-1 rounded-md bg-muted/30 border border-border/50 px-2 py-2">
              {daily.slice(-14).map((entry) => (
                <div
                  key={entry.date}
                  className="flex-1 rounded-sm bg-foreground/60"
                  style={{
                    height: `${Math.max(3, Math.round((entry.amount / maxDaily) * 32))}px`,
                  }}
                  title={`${entry.date}: ${entry.amount.toFixed(2)}`}
                />
              ))}
            </div>
          </motion.div>
        ) : null}

        {gaps.length > 0 ? (
          <div className="space-y-2">
            {gaps.slice(0, 2).map((gap, index) => (
              <Row
                key={`gap-${index}`}
                index={index + 5}
                className="flex items-start gap-3 p-3 bg-orange-500/5 border border-orange-500/10 rounded-lg"
              >
                <span className="px-1.5 py-0.5 bg-orange-500 text-white text-[10px] font-bold rounded shrink-0">
                  -${gap.impactUsd.toFixed(0)}
                </span>
                <div>
                  <p className="text-[12px] text-foreground font-medium">
                    {gap.title}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {gap.suggestion}
                  </p>
                </div>
              </Row>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
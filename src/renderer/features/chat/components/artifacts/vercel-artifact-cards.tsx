import { getIntlLocale, t } from "@renderer/lib/i18n";
import type { ReactNode } from "react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import type {
  VercelBillingSummaryArtifactData,
  VercelBuildLogSummaryArtifactData,
  VercelDeploymentStatusArtifactData,
  VercelProjectSelectionArtifactData,
  VercelRuntimeIncidentSummaryArtifactData,
} from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardFooter,
  ChatCardLink,
  ChatCardMeta,
  ChatCardNotice,
  ChatCardRow,
  ChatCardRows,
  ChatCardTitle,
  PropChip,
  PropList,
  StatusPill,
  type ChatCardState,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader } from "./action-card-states";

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
  if (diffMins < 1) return t("just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays < 7) return t("{count}d ago", { count: diffDays });
  return date.toLocaleDateString(getIntlLocale());
}

function normalizeUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

function hostLabel(url: string | null | undefined): string | null {
  return url ? url.replace(/^https?:\/\//, "").replace(/\/$/, "") : null;
}

type DeployTone = "success" | "danger" | "pending";

function deployTone(state: string | null | undefined): DeployTone {
  const normalized = (state ?? "").toLowerCase();
  if (normalized.includes("ready") || normalized.includes("success"))
    return "success";
  if (
    normalized.includes("error") ||
    normalized.includes("fail") ||
    normalized.includes("cancel")
  ) {
    return "danger";
  }
  return "pending";
}

/** Read-only Vercel result: same shell as every other chat card. */
function VercelCard({
  verb,
  target = "Vercel",
  status,
  state = "idle",
  children,
  footer,
}: {
  verb: string;
  target?: string;
  status?: ReactNode;
  state?: ChatCardState;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <ChatCard state={state}>
      <ActionCardHeader
        header={{ provider: "vercel", verb, target }}
        status={status}
      />
      <ChatCardBody>{children}</ChatCardBody>
      {footer ? <ChatCardFooter>{footer}</ChatCardFooter> : null}
    </ChatCard>
  );
}

function ErrorBlock({ verb, message }: { verb: string; message: string }) {
  return (
    <VercelCard
      verb={verb}
      state="failed"
      status={<StatusPill tone="danger">{t("Failed")}</StatusPill>}
    >
      <ChatCardNotice tone="danger" role="alert" className="mt-0">
        {message}
      </ChatCardNotice>
    </VercelCard>
  );
}

/* ── Project selection ─────────────────────────────────── */

export function VercelProjectSelectionCard({
  data,
}: {
  data: VercelProjectSelectionArtifactData;
}) {
  if (data.error) return <ErrorBlock verb="Vercel" message={data.error} />;

  if (data.selectionKind === "project_detail" && data.project) {
    const project = data.project;
    const deploymentUrl = project.latestDeploymentUrl
      ? normalizeUrl(project.latestDeploymentUrl)
      : null;
    return (
      <VercelCard
        verb={t("Project")}
        status={
          project.framework ? (
            <StatusPill tone="neutral">{project.framework}</StatusPill>
          ) : null
        }
        footer={
          deploymentUrl ? (
            <ChatCardLink href={deploymentUrl}>
              {t("Open latest deployment")}
            </ChatCardLink>
          ) : null
        }
      >
        <ChatCardTitle className="truncate">{project.name}</ChatCardTitle>
        {deploymentUrl ? (
          <ChatCardDescription className="font-mono text-xs">
            {hostLabel(deploymentUrl)}
          </ChatCardDescription>
        ) : null}
        {Array.isArray(project.domains) && project.domains.length > 0 ? (
          <PropList>
            {project.domains.slice(0, 3).map((domain) => (
              <PropChip key={domain}>{domain}</PropChip>
            ))}
          </PropList>
        ) : null}
      </VercelCard>
    );
  }

  const items =
    data.selectionKind === "team"
      ? (data.teams ?? []).map((team) => team.name)
      : (data.projects ?? []).map((project) => project.name);

  return (
    <VercelCard
      verb={data.selectionKind === "team" ? t("Teams") : t("Projects")}
      status={
        items.length > 0 ? (
          <StatusPill tone="neutral">{items.length}</StatusPill>
        ) : null
      }
    >
      {items.length === 0 ? (
        <p className="text-small leading-5 text-muted-foreground">
          {t("No results found.")}
        </p>
      ) : (
        <ChatCardRows className="-mt-0.5 mb-[-14px] border-t-0">
          {items.slice(0, 8).map((name, index) => (
            <ChatCardRow key={`${name}-${index}`}>
              <span className="min-w-0 truncate text-foreground">{name}</span>
            </ChatCardRow>
          ))}
        </ChatCardRows>
      )}
    </VercelCard>
  );
}

/* ── Deployment status ─────────────────────────────────── */

export function VercelDeploymentStatusCard({
  data,
}: {
  data: VercelDeploymentStatusArtifactData;
}) {
  if (data.error)
    return <ErrorBlock verb={t("Deployment")} message={data.error} />;

  const deployment = data.deployment ?? data.latestDeployment ?? null;
  if (!deployment) {
    return (
      <VercelCard verb={t("Deployment")}>
        <p className="text-small leading-5 text-muted-foreground">
          {t("No deployment details available.")}
        </p>
      </VercelCard>
    );
  }

  const tone = deployTone(deployment.state);
  const url = deployment.url ? normalizeUrl(deployment.url) : null;
  const recent = (data.deployments ?? []).slice(0, 3);
  const meta = [
    formatRelativeTime(deployment.createdAt)
      ? `Deployed ${formatRelativeTime(deployment.createdAt)}`
      : null,
    deployment.target,
    deployment.id ? `#${deployment.id.slice(0, 8)}` : null,
  ].filter(Boolean);
  const stateLabel = (deployment.state ?? "unknown").toLowerCase();

  return (
    <VercelCard
      verb={t("Deployment")}
      state={tone === "danger" ? "failed" : "idle"}
      status={
        <StatusPill
          tone={
            tone === "success"
              ? "success"
              : tone === "danger"
                ? "danger"
                : "running"
          }
        >
          {stateLabel.charAt(0).toUpperCase() + stateLabel.slice(1)}
        </StatusPill>
      }
      footer={
        url ? (
          <ChatCardLink href={url}>{t("Open deployment")}</ChatCardLink>
        ) : null
      }
    >
      <ChatCardTitle>
        {hostLabel(deployment.url)?.split(".")[0] ?? t("Deployment")}
      </ChatCardTitle>
      {meta.length > 0 ? (
        <ChatCardMeta className="mt-0.5">{meta.join(" · ")}</ChatCardMeta>
      ) : null}
      {recent.length > 1 ? (
        <ChatCardRows className="mb-[-14px]">
          {recent.map((item, index) => {
            const itemTone = deployTone(item.state);
            return (
              <ChatCardRow key={`${item.id ?? "dep"}-${index}`}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    itemTone === "success" && "bg-success",
                    itemTone === "danger" && "bg-destructive",
                    itemTone === "pending" && "bg-warning"
                  )}
                />
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {hostLabel(item.url)?.split(".")[0] ??
                    item.id?.slice(0, 8) ??
                    "unknown"}
                </span>
                <span className="shrink-0 text-xs text-chat-faint">
                  {(item.state ?? "unknown").toLowerCase()}
                </span>
              </ChatCardRow>
            );
          })}
        </ChatCardRows>
      ) : null}
    </VercelCard>
  );
}

/* ── Build logs ────────────────────────────────────────── */

export function VercelBuildLogSummaryCard({
  data,
}: {
  data: VercelBuildLogSummaryArtifactData;
}) {
  if (data.error)
    return <ErrorBlock verb={t("Build logs")} message={data.error} />;

  const rootCauses = Array.isArray(data.rootCauses) ? data.rootCauses : [];
  const likelyFixes = Array.isArray(data.likelyFixes) ? data.likelyFixes : [];
  const sampleLogs = Array.isArray(data.sampleLogs) ? data.sampleLogs : [];
  const failed = rootCauses.length > 0;

  return (
    <VercelCard
      verb={t("Build logs")}
      target={data.idOrUrl ? `Vercel · #${data.idOrUrl.slice(0, 8)}` : "Vercel"}
      state={failed ? "failed" : "idle"}
      status={
        failed ? (
          <StatusPill tone="danger">
            {t("{count} errors", { count: data.totalLines })}
          </StatusPill>
        ) : (
          <StatusPill tone="success">{t("Passed")}</StatusPill>
        )
      }
    >
      <ChatCardTitle>
        {failed
          ? t("{count} errors found during build", { count: data.totalLines })
          : t("Build completed")}
      </ChatCardTitle>
      {failed ? (
        <ChatCardRows
          className={
            likelyFixes.length > 0 || sampleLogs.length > 0
              ? undefined
              : "mb-[-14px]"
          }
        >
          {rootCauses.slice(0, 4).map((cause, index) => (
            <ChatCardRow key={`cause-${index}`}>
              <HugeiconsIcon
                icon={AlertCircleIcon}
                aria-hidden="true"
                className="size-4 shrink-0 text-destructive"
              />
              <span className="min-w-0 flex-1 truncate text-foreground">
                {cause.label}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-chat-faint">
                ×{cause.count}
              </span>
            </ChatCardRow>
          ))}
        </ChatCardRows>
      ) : null}
      {likelyFixes.length > 0 ? (
        <ChatCardNotice tone="info">
          <span className="font-medium text-foreground">
            {t("Likely fix:")}{" "}
          </span>
          {likelyFixes[0]}
        </ChatCardNotice>
      ) : null}
      {sampleLogs.length > 0 ? (
        <pre
          dir="ltr"
          className="mt-3 overflow-x-auto rounded-[10px] border border-border bg-chat-inset px-3 py-2 font-mono text-xs leading-5 text-muted-foreground"
        >
          {sampleLogs.slice(0, 2).join("\n")}
          {sampleLogs.length > 2
            ? `\n… ${t("{count} more lines", { count: data.totalLines - 2 })}`
            : ""}
        </pre>
      ) : null}
    </VercelCard>
  );
}

/* ── Runtime incidents ─────────────────────────────────── */

export function VercelRuntimeIncidentSummaryCard({
  data,
}: {
  data: VercelRuntimeIncidentSummaryArtifactData;
}) {
  if (data.error)
    return <ErrorBlock verb={t("Runtime incidents")} message={data.error} />;

  const incidents = Array.isArray(data.incidents) ? data.incidents : [];
  const hasIncidents = incidents.length > 0 && data.incidentCount > 0;
  const filterChips = data.filters
    ? [
        data.filters.environment ? `env: ${data.filters.environment}` : null,
        data.filters.statusCode ? `status: ${data.filters.statusCode}` : null,
        data.filters.since ? `since: ${data.filters.since}` : null,
      ].filter((chip): chip is string => Boolean(chip))
    : [];

  return (
    <VercelCard
      verb={t("Runtime incidents")}
      target={t("Last 24h")}
      state={hasIncidents ? "failed" : "idle"}
      status={
        hasIncidents ? (
          <StatusPill tone="danger">
            {t("{count} active", { count: data.incidentCount })}
          </StatusPill>
        ) : (
          <StatusPill tone="success">{t("All clear")}</StatusPill>
        )
      }
    >
      <ChatCardTitle>
        {hasIncidents
          ? data.incidentCount === 1
            ? t("1 active incident")
            : t("{count} active incidents", { count: data.incidentCount })
          : t("No active incidents")}
      </ChatCardTitle>
      {hasIncidents ? (
        <ChatCardRows
          className={filterChips.length > 0 ? undefined : "mb-[-14px]"}
        >
          {incidents.slice(0, 4).map((incident, index) => (
            <ChatCardRow key={`incident-${index}`} className="items-start">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-[7px] size-1.5 shrink-0 rounded-full",
                  incident.level === "warning" ? "bg-warning" : "bg-destructive"
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-foreground">
                  {incident.sampleMessage}
                </span>
                <span className="block text-xs leading-4 text-chat-faint">
                  {[
                    incident.count === 1
                      ? t("1 occurrence")
                      : t("{count} occurrences", { count: incident.count }),
                    incident.statusCode ? `HTTP ${incident.statusCode}` : null,
                    incident.level,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {incident.latestTimestamp ? (
                <span className="shrink-0 text-xs text-chat-faint">
                  {formatRelativeTime(incident.latestTimestamp)}
                </span>
              ) : null}
            </ChatCardRow>
          ))}
        </ChatCardRows>
      ) : (
        <ChatCardDescription>
          {t("No incident patterns detected.")}
        </ChatCardDescription>
      )}
      {filterChips.length > 0 ? (
        <PropList>
          {filterChips.map((chip) => (
            <PropChip key={chip} className="font-mono">
              {chip}
            </PropChip>
          ))}
        </PropList>
      ) : null}
    </VercelCard>
  );
}

/* ── Billing ───────────────────────────────────────────── */

export function VercelBillingSummaryCard({
  data,
}: {
  data: VercelBillingSummaryArtifactData;
}) {
  if (data.error)
    return <ErrorBlock verb={t("Usage and cost")} message={data.error} />;

  const daily = Array.isArray(data.dailyTrend) ? data.dailyTrend : [];
  const maxDaily = Math.max(1, ...daily.map((entry) => entry.amount || 0));
  const topServices = Array.isArray(data.topServices) ? data.topServices : [];
  const gaps = Array.isArray(data.optimizationGaps)
    ? data.optimizationGaps
    : [];
  const range = `${new Date(data.from).toLocaleDateString(getIntlLocale())} – ${new Date(data.to).toLocaleDateString(getIntlLocale())}`;

  return (
    <VercelCard verb={t("Usage and cost")} target={range}>
      <p className="text-xs leading-4 text-chat-faint">
        {t("Current estimated cost")}
      </p>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
        {data.totalCost.currency} {data.totalCost.amount.toFixed(2)}
      </p>
      {topServices.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {topServices.slice(0, 3).map((service, index) => (
            <li key={`svc-${index}`}>
              <div className="mb-1 flex justify-between gap-3 text-xs leading-4">
                <span className="truncate text-muted-foreground">
                  {service.name}
                </span>
                <span className="shrink-0 tabular-nums text-chat-faint">
                  {service.amount.toFixed(2)}
                </span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-chat-raised">
                <div
                  className={cn(
                    "h-full rounded-full",
                    index === 0 ? "bg-foreground/80" : "bg-foreground/35"
                  )}
                  style={{ width: `${Math.max(service.pct, 2)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {daily.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs leading-4 text-chat-faint">
            Daily trend (last {Math.min(daily.length, 14)}d)
          </p>
          <div
            dir="ltr"
            className="mt-1.5 flex h-11 items-end gap-1 rounded-lg border border-border bg-chat-inset px-2 py-1.5"
            aria-hidden="true"
          >
            {daily.slice(-14).map((entry) => (
              <div
                key={entry.date}
                className="flex-1 rounded-sm bg-foreground/45"
                style={{
                  height: `${Math.max(3, Math.round((entry.amount / maxDaily) * 32))}px`,
                }}
                title={`${entry.date}: ${entry.amount.toFixed(2)}`}
              />
            ))}
          </div>
        </div>
      ) : null}
      {gaps.slice(0, 2).map((gap, index) => (
        <ChatCardNotice key={`gap-${index}`} tone="warning">
          <p className="font-medium">
            {gap.title}
            <span className="ms-1.5 font-normal text-warning">
              save ~${gap.impactUsd.toFixed(0)}
            </span>
          </p>
          <p className="text-muted-foreground">{gap.suggestion}</p>
        </ChatCardNotice>
      ))}
    </VercelCard>
  );
}

import { useMemo, type ReactNode } from "react";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { LoadingState } from "@renderer/components/ui/loading-state";
import {
  PAGE_CONTAINER_CLASS,
  PageScrollLayout,
} from "@renderer/components/layout/page-container";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { useInboxUnreadCount } from "@renderer/features/inbox/hooks/use-inbox-queries";
import type { AgentJob, AgentJobAction } from "@shared/agent-jobs";
import type { ActivityTab } from "../lib/activity-tabs";
import { groupAgentJobs } from "../lib/agent-job-groups";
import { useAgentJobs } from "../hooks/use-agent-jobs";
import { AgentJobRow } from "./agent-job-row";

interface ActivityViewProps {
  tab: ActivityTab;
  onTabChange: (tab: ActivityTab) => void;
  /** The inbox, as App wires it (deep links into meetings and routines). */
  inbox: ReactNode;
  /** Routines: list, detail or create, as App wires them. */
  scheduled: ReactNode;
}

/** What Flow did, is doing, and has scheduled; plus the inbox. */
export function ActivityView({
  tab,
  onTabChange,
  inbox,
  scheduled,
}: ActivityViewProps) {
  const { jobs, loaded, act } = useAgentJobs();
  const { data: unreadCount = 0 } = useInboxUnreadCount();
  const needsYouCount = jobs.filter((job) => job.status === "needs_you").length;

  const tabs: TabItem<ActivityTab>[] = [
    { id: "jobs", label: t("Jobs"), badge: needsYouCount || undefined },
    { id: "inbox", label: t("Inbox"), badge: unreadCount || undefined },
    { id: "scheduled", label: t("Scheduled") },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className={cn(PAGE_CONTAINER_CLASS, "shrink-0 pt-4")}>
        <Tabs
          tabs={tabs}
          activeTab={tab}
          onChange={onTabChange}
          ariaLabel={t("Activity")}
        />
      </div>
      <div className="min-h-0 flex-1">
        {tab === "jobs" ? (
          <JobsTab jobs={jobs} loaded={loaded} onAction={act} />
        ) : tab === "inbox" ? (
          inbox
        ) : (
          scheduled
        )}
      </div>
    </div>
  );
}

function JobsTab({
  jobs,
  loaded,
  onAction,
}: {
  jobs: AgentJob[];
  loaded: boolean;
  onAction: (action: AgentJobAction, jobId: string) => void;
}) {
  const groups = useMemo(() => groupAgentJobs(jobs), [jobs]);

  if (!loaded) {
    return (
      <PageScrollLayout>
        <LoadingState label={t("Loading Obvee’s jobs…")} />
      </PageScrollLayout>
    );
  }

  if (jobs.length === 0) {
    return (
      <PageScrollLayout>
        <EmptyState
          title={t("Nothing running")}
          description={t(
            "Ask Flow for something that takes a while, like research or a coding task. It runs here while you keep working."
          )}
        />
      </PageScrollLayout>
    );
  }

  return (
    <PageScrollLayout>
      <JobSection
        title={t("Needs you")}
        jobs={groups.needsYou}
        onAction={onAction}
      />
      <JobSection
        title={t("Running")}
        jobs={groups.queuedOrRunning}
        onAction={onAction}
      />
      <JobSection
        title={t("Done")}
        jobs={groups.finished}
        onAction={onAction}
      />
    </PageScrollLayout>
  );
}

function JobSection({
  title,
  jobs,
  onAction,
}: {
  title: string;
  jobs: AgentJob[];
  onAction: (action: AgentJobAction, jobId: string) => void;
}) {
  if (jobs.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-1.5 px-3 text-label text-muted-foreground">{title}</h2>
      <div className="space-y-0.5">
        {jobs.map((job) => (
          <AgentJobRow key={job.id} job={job} onAction={onAction} />
        ))}
      </div>
    </section>
  );
}

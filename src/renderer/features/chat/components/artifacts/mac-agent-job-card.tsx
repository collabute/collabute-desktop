import { useCallback, useEffect, useState, type ReactNode } from "react";
import { LaptopIcon } from "@hugeicons/core-free-icons";
import type { AgentJobAction } from "@shared/agent-jobs";
import { Button } from "@renderer/components/ui/button";
import { useAgentJobs } from "@renderer/features/activity/hooks/use-agent-jobs";
import { lookupAgentJob } from "@renderer/features/activity/lib/agent-jobs-store";
import {
  CHAT_STATE_PILL,
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardFooter,
  ChatCardHeader,
  ChatCardMeta,
  ChatCardNotice,
  ChatCardTitle,
  ServiceLogo,
  StatusPill,
  chatCardLinkClass,
  type ChatCardState,
  type ChatStatusTone,
} from "@renderer/features/chat/components/chat-card";
import type { Artifact } from "@renderer/features/chat/components/types";
import {
  formatJobElapsed,
  macAgentJobCardState,
  parseMacAgentJobRef,
  type MacAgentJobCardState,
  type MacAgentJobRef,
} from "@renderer/features/chat/lib/mac-agent-job";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

const footerButtonClass = "h-[30px] px-3 text-small";

function pillFor(
  state: MacAgentJobCardState,
  now: number
): { tone: ChatStatusTone; label: string } {
  switch (state.kind) {
    case "checking":
      return { tone: "neutral", label: t("Checking") };
    case "starting":
    case "queued":
      return { tone: "running", label: t("Starting") };
    case "running":
      return {
        tone: "running",
        label: t("Working · {elapsed}", {
          elapsed: formatJobElapsed(now - state.since),
        }),
      };
    case "needs_you":
      return { tone: "pending", label: t("Needs you") };
    case "done":
      return CHAT_STATE_PILL.done!;
    case "failed":
      return CHAT_STATE_PILL.failed!;
    case "stopped":
      return { tone: "neutral", label: t("Stopped") };
    case "unavailable":
      return { tone: "neutral", label: t("No longer available") };
  }
}

function cardStateFor(state: MacAgentJobCardState): ChatCardState {
  switch (state.kind) {
    case "starting":
    case "queued":
    case "running":
      return "running";
    case "needs_you":
      return "pending";
    case "done":
      return "done";
    case "failed":
      return "failed";
    default:
      return "idle";
  }
}

/**
 * A job the chat started on the user's Mac, as it is now. Pure: the live
 * wrapper below feeds it the app's job list.
 */
export function MacAgentJobCardView({
  jobRef,
  state,
  now,
  busy = false,
  onAction,
}: {
  jobRef: MacAgentJobRef;
  state: MacAgentJobCardState;
  now: number;
  busy?: boolean;
  onAction?: (action: AgentJobAction, jobId: string) => void;
}) {
  const job = "job" in state ? state.job : null;
  const pill = pillFor(state, now);
  const title = job?.title ?? jobRef.title ?? t("Work on your Mac");
  const where = jobRef.project
    ? t("In {project}", { project: jobRef.project })
    : jobRef.continues
      ? t("Continues “{title}”", { title: jobRef.continues })
      : null;
  const act = (action: AgentJobAction) => onAction?.(action, jobRef.jobId);

  let body: ReactNode = null;
  let footerHint: ReactNode = null;
  const actions: ReactNode[] = [];

  switch (state.kind) {
    case "checking":
    case "starting":
      break;
    case "unavailable":
      body = (
        <ChatCardDescription>
          {t("This job isn't in the app any more.")}
        </ChatCardDescription>
      );
      break;
    case "queued":
    case "running": {
      const step = state.job.detail;
      const progress = state.job.progress;
      body = (
        <>
          {step ? (
            <ChatCardDescription dir="auto">{step}</ChatCardDescription>
          ) : null}
          {progress !== null ? (
            <div className="mt-2.5 h-1 w-full max-w-60 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{
                  width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`,
                }}
              />
            </div>
          ) : null}
        </>
      );
      actions.push(
        <Button
          key="stop"
          type="button"
          size="sm"
          variant="ghost"
          className={cn(footerButtonClass, "text-muted-foreground")}
          disabled={busy}
          aria-label={t("Stop {title}", { title })}
          onClick={() => act("cancel")}
        >
          {t("Stop")}
        </Button>
      );
      break;
    }
    case "needs_you":
      body = (
        <ChatCardNotice tone="warning" role="status">
          <span dir="auto">
            {state.question ?? t("The agent is waiting for you.")}
          </span>
        </ChatCardNotice>
      );
      if (state.answerable && state.isQuestion) {
        // The agent's own question wants words, not yes or no.
        footerHint = (
          <span className="text-xs text-chat-faint">
            {t("Reply here with your answer.")}
          </span>
        );
      } else if (state.answerable) {
        actions.push(
          <Button
            key="deny"
            type="button"
            size="sm"
            variant="ghost"
            className={cn(footerButtonClass, "text-muted-foreground")}
            disabled={busy}
            aria-label={t("Deny {title}", { title })}
            onClick={() => act("deny")}
          >
            {t("Deny")}
          </Button>,
          <Button
            key="approve"
            type="button"
            size="sm"
            className={footerButtonClass}
            disabled={busy}
            aria-label={t("Approve {title}", { title })}
            onClick={() => act("approve")}
          >
            {t("Approve")}
          </Button>
        );
      } else {
        footerHint = (
          <span className="text-xs text-chat-faint">
            {t("Open the job to answer it.")}
          </span>
        );
      }
      break;
    case "done":
      body = state.result ? (
        <ChatCardDescription dir="auto" className="line-clamp-3">
          {state.result}
        </ChatCardDescription>
      ) : null;
      break;
    case "failed":
      body = (
        <ChatCardNotice tone="danger" role="status">
          <span dir="auto">{state.reason ?? t("Something went wrong.")}</span>
        </ChatCardNotice>
      );
      break;
    case "stopped":
      body = (
        <ChatCardDescription>{t("You stopped this job.")}</ChatCardDescription>
      );
      break;
  }

  return (
    <ChatCard
      state={cardStateFor(state)}
      data-job-state={state.kind}
      className={cn(state.kind === "failed" && "border-destructive/30")}
    >
      <ChatCardHeader
        logo={<ServiceLogo icon={LaptopIcon} />}
        verb={jobRef.agent ?? t("Agent")}
        target={t("on your Mac")}
        status={<StatusPill tone={pill.tone}>{pill.label}</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardTitle dir="auto">{title}</ChatCardTitle>
        {where ? <ChatCardMeta dir="auto">{where}</ChatCardMeta> : null}
        {body}
      </ChatCardBody>
      {job || footerHint ? (
        <ChatCardFooter hint={footerHint}>
          {job ? (
            <button
              type="button"
              className={chatCardLinkClass}
              onClick={() => act("open")}
            >
              {t("View job")}
            </button>
          ) : null}
          {actions}
        </ChatCardFooter>
      ) : null}
    </ChatCard>
  );
}

/** Re-renders every second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

/** How long to wait before looking a job up again after an error. */
export const MAC_AGENT_JOB_RETRY_MS = 15_000;

/**
 * The live card: follows the job through the app's shared job list (pushed
 * from the main process on every `agent-job:updated`), so it moves on its
 * own. A job missing from that list is looked up by id.
 */
export function MacAgentJobCard({ artifact }: { artifact: Artifact }) {
  const jobRef = parseMacAgentJobRef(artifact.data);
  const jobId = jobRef?.jobId ?? null;
  const restored = jobRef?.restored === true;
  const { jobs, loaded, lookups, act } = useAgentJobs();
  const [busy, setBusy] = useState(false);

  const job = jobId ? jobs.find((entry) => entry.id === jobId) : undefined;
  const found = job !== undefined;
  const lookup = jobId ? lookups[jobId] : undefined;
  const now = useNow(job?.status === "running");

  // Not in the list once it has loaded: ask the server for it. After an
  // error (offline, signed out) try again a little later; a 404 is final.
  useEffect(() => {
    if (!jobId || found || !loaded) return;
    if (lookup === undefined) {
      lookupAgentJob(jobId);
      return;
    }
    if (lookup !== "error") return;
    const timer = window.setTimeout(
      () => lookupAgentJob(jobId),
      MAC_AGENT_JOB_RETRY_MS
    );
    return () => window.clearTimeout(timer);
  }, [jobId, found, loaded, lookup]);

  const handleAction = useCallback(
    (action: AgentJobAction, id: string) => {
      if (action === "open") {
        void act(action, id);
        return;
      }
      setBusy(true);
      void act(action, id).finally(() => setBusy(false));
    },
    [act]
  );

  if (!jobRef) return null;
  const state = macAgentJobCardState({ job, lookup, restored });
  return (
    <MacAgentJobCardView
      jobRef={jobRef}
      state={state}
      now={now}
      busy={busy}
      onAction={handleAction}
    />
  );
}

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
  LinkIcon,
  CalendarIcon,
  EnvelopeIcon,
  ChatIcon,
  CloudIcon,
} from "@renderer/lib/hugeicons";
import type { IntegrationType } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import {
  getConnectPromptActionLabel,
  inferRequiredAction,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import { LinearBrandIcon } from "@renderer/features/integrations/components/linear-brand-icon";
import type { ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import {
  connectPromptSubtitle,
  connectPromptTitle,
} from "@renderer/features/chat/lib/connect-prompt-continue";

interface ConnectPromptCardProps {
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
  reason?: ConnectPromptArtifactData["reason"];
  requiredAction?: ConnectPromptArtifactData["requiredAction"];
  resume?: ConnectPromptArtifactData["resume"];
  availableProjects?: ConnectPromptArtifactData["availableProjects"];
  scope?: ConnectPromptArtifactData["scope"];
  toolName?: string;
  onConnect?: (options?: { projectId?: string }) => Promise<void> | void;
  onSkip?: () => Promise<void> | void;
  layout?: "standalone" | "inline";
  hasPrecedingText?: boolean;
}

const INTEGRATION_CONFIG: Record<
  IntegrationType,
  { icon: typeof LinkIcon; color: string; bgColor: string; logoSrc?: string }
> = {
  google_calendar: {
    icon: CalendarIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/google-calendar-logo.png",
  },
  outlook_calendar: {
    icon: CalendarIcon,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    logoSrc: "/Microsoft_Outlook-Logo.wine-4240596842.png",
  },
  linear: {
    icon: LinkIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/linear-icon.png",
  },
  jira: {
    icon: LinkIcon,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    logoSrc: "/jira-logo.png",
  },
  google: {
    icon: CalendarIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/google-calendar-logo.png",
  },
  gmail: {
    icon: EnvelopeIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/gmail-logo.webp",
  },
  slack: {
    icon: ChatIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/slack-logo.png",
  },
  microsoft_teams: {
    icon: ChatIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
    logoSrc: "/teams-logo.png",
  },
  vercel: {
    icon: CloudIcon,
    color: "text-white dark:text-black",
    bgColor: "bg-neutral-900 dark:bg-white dark:text-black",
    logoSrc: "/vercel-logo.svg",
  },
  github: {
    icon: LinkIcon,
    color: "text-foreground",
    bgColor: "bg-muted/60",
    logoSrc: "/github-invertocat-black.png",
  },
  posthog: {
    icon: LinkIcon,
    color: "text-orange-400",
    bgColor: "bg-orange-500/10",
    logoSrc: "/posthog-logo-stacked.png",
  },
  notion: {
    icon: LinkIcon,
    color: "text-foreground",
    bgColor: "bg-muted/60",
    logoSrc: "/notion-logo.png",
  },
  TASK_PROVIDER: {
    icon: LinkIcon,
    color: "text-accent",
    bgColor: "bg-accent/10",
  },
};

function ConnectPromptLogo({
  integrationType,
  logoSrc,
  icon: Icon,
  color,
}: {
  integrationType: IntegrationType;
  logoSrc?: string;
  icon: typeof LinkIcon;
  color: string;
}) {
  const normalizedProvider = normalizeIntegrationProvider(integrationType);

  if (normalizedProvider === "linear") {
    return (
      <LinearBrandIcon
        variant="onBrandButton"
        className="pointer-events-none h-5 w-5 shrink-0"
      />
    );
  }

  if (logoSrc) {
    return (
      <img
        src={logoSrc}
        alt=""
        className="pointer-events-none h-5 w-5 shrink-0 object-contain"
      />
    );
  }

  return <Icon className={cn("pointer-events-none h-5 w-5 shrink-0", color)} />;
}

export function ConnectPromptCard({
  integrationType,
  integrationName,
  message,
  reason,
  requiredAction,
  resume,
  availableProjects,
  scope,
  toolName,
  onConnect,
  onSkip,
  layout = "standalone",
}: ConnectPromptCardProps) {
  const [state, setState] = useState<"idle" | "connecting" | "failed" | "skipped">(
    "idle"
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [projects, setProjects] = useState<
    NonNullable<ConnectPromptArtifactData["availableProjects"]>
  >(availableProjects ?? []);
  const [selectedProjectId, setSelectedProjectId] = useState(
    availableProjects?.[0]?.id ?? ""
  );
  const [loadingProjects, setLoadingProjects] = useState(false);
  const normalizedProvider = normalizeIntegrationProvider(integrationType);
  const config =
    INTEGRATION_CONFIG[normalizedProvider ?? integrationType] ??
    INTEGRATION_CONFIG.TASK_PROVIDER;
  const Icon = config.icon;
  const action = inferRequiredAction({
    integrationType,
    integrationName,
    message,
    reason,
    requiredAction,
  });
  const needsPosthogProjectPicker =
    normalizedProvider === "posthog" &&
    (action === "select_project" || action === "select_default_project");
  const canConnect = Boolean(onConnect);
  const actionLabel = getConnectPromptActionLabel({
    type: "connect_prompt",
    notConnected: true,
    integrationType,
    integrationName,
    message,
    reason,
    requiredAction: action,
    resume,
  });
  const supportingCopy =
    action === "ask_admin"
      ? "Your workspace admin needs to connect or enable this integration."
      : action === "upgrade"
        ? "Your current plan does not include this integration."
        : action === "select_default_team"
          ? "Choose a default Linear team before using this workflow."
          : action === "select_default_project" || action === "select_project"
            ? normalizedProvider === "posthog"
              ? "Choose a PostHog project to continue."
              : "Choose a default Jira project before using this workflow."
            : "";
  const busy = state === "connecting" || loadingProjects;
  const primaryLabel =
    state === "connecting"
      ? needsPosthogProjectPicker
        ? "Selecting…"
        : "Connecting…"
      : loadingProjects
        ? "Loading…"
        : action === "connect" || action === "reconnect"
          ? action === "reconnect"
            ? "Reconnect"
            : "Connect"
          : actionLabel;

  useEffect(() => {
    if (!needsPosthogProjectPicker) return;
    if (availableProjects && availableProjects.length > 0) {
      setProjects(availableProjects);
      setSelectedProjectId((current) => current || availableProjects[0]?.id || "");
      return;
    }

    let cancelled = false;
    setLoadingProjects(true);
    void window.collabute.posthogMcp
      .getProjects()
      .then((listed) => {
        if (cancelled) return;
        setProjects(listed);
        setSelectedProjectId((current) => current || listed[0]?.id || "");
        if (listed.length === 0) {
          setLocalError(
            "No PostHog projects were found. Reconnect PostHog or pick a project in Settings."
          );
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setLocalError(
          error instanceof Error
            ? error.message
            : "Failed to load PostHog projects"
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingProjects(false);
      });

    return () => {
      cancelled = true;
    };
  }, [availableProjects, needsPosthogProjectPicker]);

  const handleConnect = async () => {
    if (!onConnect || busy) return;
    if (needsPosthogProjectPicker && !selectedProjectId) {
      setLocalError("Select a PostHog project to continue.");
      return;
    }
    setState("connecting");
    setLocalError(null);
    try {
      await onConnect(
        needsPosthogProjectPicker ? { projectId: selectedProjectId } : undefined
      );
      setState("idle");
    } catch (error) {
      setState("failed");
      setLocalError(
        error instanceof Error ? error.message : "Connection failed"
      );
    }
  };

  const handleSkip = async () => {
    if (!onSkip || busy) return;
    setState("skipped");
    setLocalError(null);
    try {
      await onSkip();
    } catch (error) {
      setState("failed");
      setLocalError(
        error instanceof Error ? error.message : "Could not continue"
      );
    }
  };

  if (state === "skipped") return null;

  const projectPicker =
    needsPosthogProjectPicker && projects.length > 0 ? (
      <select
        value={selectedProjectId}
        onChange={(event) => setSelectedProjectId(event.target.value)}
        disabled={busy}
        className="mt-1.5 h-8 max-w-[220px] rounded-lg border border-border bg-background px-2 text-[12px]"
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.organizationName
              ? `${project.name} (${project.organizationName})`
              : project.name}
          </option>
        ))}
      </select>
    ) : null;

  const content = (
    <div
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-card px-3 py-3"
      data-slot="connect-prompt-card"
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/70",
          config.bgColor
        )}
      >
        <ConnectPromptLogo
          integrationType={integrationType}
          logoSrc={config.logoSrc}
          icon={Icon}
          color={config.color}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium leading-5 tracking-[-0.25px] text-foreground">
          {connectPromptTitle(integrationName, scope)}
        </p>
        <p className="mt-0.5 truncate text-[12px] leading-4 text-muted-foreground">
          {connectPromptSubtitle(toolName, supportingCopy)}
        </p>
        {projectPicker}
        {localError ? (
          <p className="mt-1 text-[12px] leading-4 text-destructive">
            {localError}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onSkip ? (
          <button
            type="button"
            onClick={() => void handleSkip()}
            disabled={busy}
            className="h-9 cursor-pointer rounded-xl px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground disabled:cursor-wait disabled:opacity-50"
          >
            Skip
          </button>
        ) : null}
        {canConnect ? (
          <button
            type="button"
            onClick={() => void handleConnect()}
            disabled={
              busy || (needsPosthogProjectPicker && !selectedProjectId)
            }
            className="h-9 cursor-pointer rounded-xl border border-border bg-primary px-3.5 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-50"
          >
            {primaryLabel}
          </button>
        ) : (
          <span className="inline-flex h-9 items-center rounded-xl border border-border px-3 text-[13px] font-medium text-foreground">
            {primaryLabel}
          </span>
        )}
      </div>
    </div>
  );

  if (layout === "inline") {
    return content;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      {content}
    </motion.div>
  );
}

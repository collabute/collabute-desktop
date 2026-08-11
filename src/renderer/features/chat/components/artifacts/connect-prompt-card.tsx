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
import { Button, buttonVariants } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import {
  getConnectPromptActionLabel,
  inferRequiredAction,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import { LinearBrandIcon } from "@renderer/features/integrations/components/linear-brand-icon";
import type { ConnectPromptArtifactData } from "@renderer/features/chat/components/types";

interface ConnectPromptCardProps {
  integrationType: IntegrationType;
  integrationName: string;
  message: string;
  reason?: ConnectPromptArtifactData["reason"];
  requiredAction?: ConnectPromptArtifactData["requiredAction"];
  resume?: ConnectPromptArtifactData["resume"];
  availableProjects?: ConnectPromptArtifactData["availableProjects"];
  onConnect?: (options?: { projectId?: string }) => Promise<void> | void;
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

function ConnectPromptButtonLogo({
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
        className="pointer-events-none h-4 w-4 shrink-0"
      />
    );
  }

  if (logoSrc) {
    return (
      <img
        src={logoSrc}
        alt=""
        className="pointer-events-none h-4 w-4 shrink-0 object-contain"
      />
    );
  }

  return (
    <Icon className={cn("pointer-events-none h-4 w-4 shrink-0", color)} />
  );
}

export function ConnectPromptCard({
  integrationType,
  integrationName,
  message,
  reason,
  requiredAction,
  resume,
  availableProjects,
  onConnect,
  layout = "standalone",
  hasPrecedingText = true,
}: ConnectPromptCardProps) {
  const [state, setState] = useState<"idle" | "connecting" | "failed">("idle");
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
  const statusCopy =
    action === "connect" || action === "reconnect" ? "" : supportingCopy;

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
    if (!onConnect || state === "connecting") return;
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

  const projectPicker =
    needsPosthogProjectPicker && projects.length > 0 ? (
      <select
        value={selectedProjectId}
        onChange={(event) => setSelectedProjectId(event.target.value)}
        disabled={state === "connecting" || loadingProjects}
        className="h-9 max-w-[220px] rounded-xl border border-border bg-background px-3 text-sm"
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

  const buttonLabel =
    state === "connecting"
      ? needsPosthogProjectPicker
        ? "Selecting..."
        : "Connecting..."
      : loadingProjects
        ? "Loading projects..."
        : actionLabel;

  const actionButton = (
    <button
      type="button"
      onClick={handleConnect}
      disabled={
        state === "connecting" ||
        loadingProjects ||
        (needsPosthogProjectPicker && !selectedProjectId)
      }
      className={cn(
        buttonVariants({ variant: "default", size: "sm" }),
        "relative z-[1] h-9 w-fit shrink-0 cursor-pointer gap-2 rounded-xl px-3 text-sm shadow-sm"
      )}
    >
      {config.logoSrc || normalizedProvider === "linear" ? (
        <ConnectPromptButtonLogo
          integrationType={integrationType}
          logoSrc={config.logoSrc}
          icon={Icon}
          color={config.color}
        />
      ) : (
        <Icon
          className={cn("pointer-events-none h-4 w-4 shrink-0", config.color)}
        />
      )}
      {buttonLabel}
    </button>
  );

  const actionContent = canConnect ? (
    layout === "inline" ? (
      <div className="relative z-[1] flex flex-wrap items-center gap-2">
        {projectPicker}
        {actionButton}
      </div>
    ) : (
      <div className="flex flex-wrap items-center gap-2">
        {projectPicker}
        <Button
          variant="default"
          size="sm"
          type="button"
          onClick={handleConnect}
          disabled={
            state === "connecting" ||
            loadingProjects ||
            (needsPosthogProjectPicker && !selectedProjectId)
          }
          className="h-9 w-fit shrink-0 rounded-xl px-3 text-sm"
        >
          {config.logoSrc || normalizedProvider === "linear" ? (
            <ConnectPromptButtonLogo
              integrationType={integrationType}
              logoSrc={config.logoSrc}
              icon={Icon}
              color={config.color}
            />
          ) : (
            <Icon
              className={cn(
                "pointer-events-none h-4 w-4 shrink-0",
                config.color
              )}
            />
          )}
          {buttonLabel}
        </Button>
      </div>
    )
  ) : (
    <span
      className={cn(
        "inline-flex h-9 w-fit shrink-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground"
      )}
    >
      <Icon className={cn("h-4 w-4", config.color)} />
      {actionLabel}
    </span>
  );

  const bodyCopy =
    !hasPrecedingText && message.trim() ? message.trim() : statusCopy;

  const content = (
    <div
      className={cn(
        "relative z-[1] inline-flex max-w-full flex-col gap-2",
        layout === "inline" &&
          hasPrecedingText &&
          "mt-3 border-t border-border/50 pt-3"
      )}
    >
      {bodyCopy ? (
        <p className="text-sm leading-5 text-muted-foreground">{bodyCopy}</p>
      ) : null}
      {actionContent}
      {localError ? (
        <p className="text-xs text-destructive">{localError}</p>
      ) : null}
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

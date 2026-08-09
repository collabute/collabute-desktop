import { motion } from "framer-motion";
import { useState } from "react";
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
  onConnect?: () => Promise<void> | void;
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
  onConnect,
  layout = "standalone",
  hasPrecedingText = true,
}: ConnectPromptCardProps) {
  const [state, setState] = useState<"idle" | "connecting" | "failed">("idle");
  const [localError, setLocalError] = useState<string | null>(null);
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
          : action === "select_default_project"
            ? "Choose a default Jira project before using this workflow."
            : "";
  const statusCopy =
    action === "connect" || action === "reconnect"
      ? ""
      : supportingCopy;

  const handleConnect = async () => {
    if (!onConnect || state === "connecting") return;
    setState("connecting");
    setLocalError(null);
    try {
      await onConnect();
      setState("idle");
    } catch (error) {
      setState("failed");
      setLocalError(error instanceof Error ? error.message : "Connection failed");
    }
  };

  const actionContent = canConnect ? (
    layout === "inline" ? (
      <button
        type="button"
        onClick={handleConnect}
        disabled={state === "connecting"}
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
          <Icon className={cn("pointer-events-none h-4 w-4 shrink-0", config.color)} />
        )}
        {state === "connecting" ? "Connecting..." : actionLabel}
      </button>
    ) : (
      <Button
        variant="default"
        size="sm"
        type="button"
        onClick={handleConnect}
        disabled={state === "connecting"}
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
          <Icon className={cn("pointer-events-none h-4 w-4 shrink-0", config.color)} />
        )}
        {state === "connecting" ? "Connecting..." : actionLabel}
      </Button>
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
    !hasPrecedingText && message.trim()
      ? message.trim()
      : statusCopy;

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

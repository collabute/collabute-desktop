import { Calendar03Icon, Plug01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardFooter,
  ChatCardNotice,
  ChatCardRow,
  ChatCardRows,
  ChatCardTitle,
  ChatField,
  ServiceLogo,
  StatusPill,
  chatInputClass,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader } from "./action-card-states";
import { useEffect, useState } from "react";
import {
  getConnectPromptActionLabel,
  getIntegrationProviderLabel,
  inferRequiredAction,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import type {
  ConnectPromptArtifactData,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import {
  calendarProvidersToOffer,
  connectPromptSubtitle,
  connectPromptTitle,
  isCalendarConnectProvider,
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
  onConnect?: (options?: {
    projectId?: string;
    provider?: IntegrationType;
  }) => Promise<void> | void;
  onSkip?: () => Promise<void> | void;
  layout?: "standalone" | "inline";
  hasPrecedingText?: boolean;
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
  const [connectingProvider, setConnectingProvider] =
    useState<IntegrationType | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [projects, setProjects] = useState<
    NonNullable<ConnectPromptArtifactData["availableProjects"]>
  >(availableProjects ?? []);
  const [selectedProjectId, setSelectedProjectId] = useState(
    availableProjects?.[0]?.id ?? ""
  );
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState<{
    google: boolean;
    outlook: boolean;
  } | null>(null);
  const normalizedProvider = normalizeIntegrationProvider(integrationType);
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
  const calendarChoices =
    isCalendarConnectProvider(integrationType) &&
    (action === "connect" || action === "reconnect")
      ? calendarProvidersToOffer(calendarStatus)
      : [];
  const showCalendarChooser = calendarChoices.length > 1;
  const displayProvider =
    calendarChoices.length === 1 ? calendarChoices[0] : integrationType;
  const displayName =
    calendarChoices.length === 1
      ? getIntegrationProviderLabel(displayProvider, integrationName)
      : integrationName;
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
    if (!isCalendarConnectProvider(integrationType)) return;
    const getAll = window.collabute?.integrations?.getAllStatuses;
    let cancelled = false;
    const apply = (google: boolean, outlook: boolean) => {
      if (!cancelled) setCalendarStatus({ google, outlook });
    };
    const refresh = () => {
      if (!getAll) return;
      void getAll()
        .then((snapshot) => {
          apply(
            Boolean(snapshot.google?.connected),
            Boolean(snapshot.outlook?.connected)
          );
        })
        .catch(() => {
          // Status unknown: keep offering both calendars instead of guessing one.
        });
    };
    refresh();
    const unsubGoogle = window.collabute?.googleCalendar?.onCallback?.((result) => {
      if (result.success) {
        setCalendarStatus((prev) => ({
          google: true,
          outlook: prev?.outlook ?? false,
        }));
      }
      refresh();
    });
    const unsubOutlook = window.collabute?.outlookCalendar?.onCallback?.(
      (result) => {
        if (result.success) {
          setCalendarStatus((prev) => ({
            google: prev?.google ?? false,
            outlook: true,
          }));
        }
        refresh();
      }
    );
    return () => {
      cancelled = true;
      unsubGoogle?.();
      unsubOutlook?.();
    };
  }, [integrationType]);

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

  const handleConnect = async (provider?: IntegrationType) => {
    if (!onConnect || busy) return;
    if (needsPosthogProjectPicker && !selectedProjectId) {
      setLocalError("Select a PostHog project to continue.");
      return;
    }
    setState("connecting");
    setConnectingProvider(provider ?? displayProvider);
    setLocalError(null);
    try {
      const chosen = provider ?? displayProvider;
      await onConnect({
        ...(needsPosthogProjectPicker ? { projectId: selectedProjectId } : {}),
        ...(isCalendarConnectProvider(chosen) || chosen !== integrationType
          ? { provider: chosen }
          : {}),
      });
      if (chosen === "google_calendar" || chosen === "outlook_calendar") {
        setCalendarStatus((prev) => ({
          google: chosen === "google_calendar" ? true : Boolean(prev?.google),
          outlook: chosen === "outlook_calendar" ? true : Boolean(prev?.outlook),
        }));
      }
      setState("idle");
      setConnectingProvider(null);
    } catch (error) {
      setState("failed");
      setConnectingProvider(null);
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

  const skipButton = onSkip ? (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => void handleSkip()}
      disabled={busy}
      aria-label={
        isCalendarConnectProvider(integrationType)
          ? "Skip connecting a calendar"
          : `Skip connecting ${integrationName}`
      }
      className="h-[30px] px-3 text-[13px] text-muted-foreground"
    >
      Skip
    </Button>
  ) : null;

  const headerVerb =
    action === "upgrade"
      ? "Upgrade required"
      : action === "ask_admin"
        ? "Ask an admin"
        : action === "reconnect"
          ? "Reconnect"
          : action === "connect"
            ? "Connect"
            : "Finish setup";
  const pillLabel =
    action === "reconnect"
      ? "Expired"
      : action === "upgrade"
        ? "Plan limit"
        : action === "ask_admin"
          ? "Admin only"
          : action === "connect"
            ? "Not connected"
            : "Setup needed";

  const content = showCalendarChooser ? (
    <ChatCard
      data-slot="connect-prompt-card"
      role="group"
      aria-label="Connect a calendar"
      state="pending"
    >
      <ActionCardHeader
        header={{ icon: Calendar03Icon, verb: "Connect a calendar" }}
        status={<StatusPill tone="warning">Not connected</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardDescription className="mt-0">
          {connectPromptSubtitle(toolName, supportingCopy)}
        </ChatCardDescription>
        <ChatCardRows className="mb-[-14px]">
          {calendarChoices.map((provider) => {
            const connectingThis = connectingProvider === provider;
            const providerLabel = getIntegrationProviderLabel(provider);
            return (
              <ChatCardRow key={provider}>
                <ServiceLogo provider={provider} />
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {providerLabel}
                </span>
                {canConnect ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2.5 text-[13px]"
                    aria-label={`Connect ${providerLabel}`}
                    disabled={busy}
                    onClick={() => void handleConnect(provider)}
                  >
                    {connectingThis ? "Connecting…" : "Connect"}
                  </Button>
                ) : null}
              </ChatCardRow>
            );
          })}
        </ChatCardRows>
        {localError ? (
          <ChatCardNotice tone="danger" role="alert" className="mt-5">
            {localError}
          </ChatCardNotice>
        ) : null}
      </ChatCardBody>
      {skipButton ? <ChatCardFooter>{skipButton}</ChatCardFooter> : null}
    </ChatCard>
  ) : (
    <ChatCard data-slot="connect-prompt-card" state="pending">
      <ActionCardHeader
        header={{
          provider: displayProvider,
          icon: Plug01Icon,
          verb: headerVerb,
        }}
        status={<StatusPill tone="warning">{pillLabel}</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardTitle>{connectPromptTitle(displayName, scope)}</ChatCardTitle>
        <ChatCardDescription clamp={false}>
          {connectPromptSubtitle(toolName, supportingCopy)}
        </ChatCardDescription>
        {needsPosthogProjectPicker && projects.length > 0 ? (
          <ChatField label="PostHog project" className="mt-3 max-w-xs">
            <select
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              disabled={busy}
              className={chatInputClass}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.organizationName
                    ? `${project.name} (${project.organizationName})`
                    : project.name}
                </option>
              ))}
            </select>
          </ChatField>
        ) : null}
        {localError ? (
          <ChatCardNotice tone="danger" role="alert">
            {localError}
          </ChatCardNotice>
        ) : null}
      </ChatCardBody>
      <ChatCardFooter>
        {skipButton}
        {canConnect ? (
          <Button
            type="button"
            size="sm"
            className="h-[30px] px-3 text-[13px]"
            aria-label={`${primaryLabel} ${displayName}`}
            disabled={busy || (needsPosthogProjectPicker && !selectedProjectId)}
            onClick={() => void handleConnect()}
          >
            {primaryLabel}
          </Button>
        ) : (
          <span className="inline-flex h-[30px] items-center rounded-lg border border-border px-3 text-[13px] font-medium text-foreground">
            {primaryLabel}
          </span>
        )}
      </ChatCardFooter>
    </ChatCard>
  );

  if (layout === "inline") {
    return content;
  }

  return content;
}

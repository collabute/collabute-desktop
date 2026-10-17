import { t } from "@renderer/lib/i18n";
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
  inferRequiredAction,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import type {
  ConnectPromptArtifactData,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import {
  connectChoicesFor,
  connectChooserNoun,
  connectPromptSubtitle,
  connectPromptTitle,
  connectedInSnapshot,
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
  options?: ConnectPromptArtifactData["options"];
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
  options,
  toolName,
  onConnect,
  onSkip,
  layout = "standalone",
}: ConnectPromptCardProps) {
  const [state, setState] = useState<
    "idle" | "connecting" | "failed" | "skipped"
  >("idle");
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
  const [connected, setConnected] = useState<Record<string, boolean>>({});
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
      ? t("Your workspace admin needs to connect or enable this integration.")
      : action === "upgrade"
        ? t("Your current plan does not include this integration.")
        : action === "select_default_team"
          ? t("Choose a default Linear team before using this workflow.")
          : action === "select_default_project" || action === "select_project"
            ? normalizedProvider === "posthog"
              ? t("Choose a PostHog project to continue.")
              : t("Choose a default Jira project before using this workflow.")
            : "";
  const busy = state === "connecting" || loadingProjects;
  const choices =
    action === "connect" || action === "reconnect" || action === "open_settings"
      ? connectChoicesFor({
          integrationType,
          integrationName,
          message,
          options,
          scope,
          toolName,
        })
      : [];
  const showChooser = choices.length > 1;
  const choiceKey = choices.map((option) => option.provider).join(",");
  const chooserNoun = connectChooserNoun(choices);
  // connectChooserNoun returns English nouns; map them to whole phrases.
  const chooserConnectLabel =
    chooserNoun === "a calendar"
      ? t("Connect a calendar")
      : chooserNoun === "a task tracker"
        ? t("Connect a task tracker")
        : t("Connect an app");
  const chooserSkipLabel =
    chooserNoun === "a calendar"
      ? t("Skip connecting a calendar")
      : chooserNoun === "a task tracker"
        ? t("Skip connecting a task tracker")
        : t("Skip connecting an app");
  const primaryLabel =
    state === "connecting"
      ? needsPosthogProjectPicker
        ? t("Selecting…")
        : t("Connecting…")
      : loadingProjects
        ? t("Loading…")
        : action === "connect" || action === "reconnect"
          ? action === "reconnect"
            ? t("Reconnect")
            : t("Connect")
          : actionLabel;
  const primaryAriaLabel =
    state !== "connecting" && !loadingProjects && action === "connect"
      ? t("Connect {name}", { name: integrationName })
      : state !== "connecting" && !loadingProjects && action === "reconnect"
        ? t("Reconnect {name}", { name: integrationName })
        : `${primaryLabel} ${integrationName}`;

  useEffect(() => {
    if (!choiceKey.includes(",")) return;
    const getAll = window.collabute?.integrations?.getAllStatuses;
    const providers = choiceKey.split(",");
    let cancelled = false;
    const refresh = () => {
      if (!getAll) return;
      void getAll()
        .then((snapshot) => {
          if (cancelled) return;
          setConnected(
            Object.fromEntries(
              providers.map((provider) => [
                provider,
                connectedInSnapshot(snapshot, provider),
              ])
            )
          );
        })
        .catch(() => {
          // Status unknown: every row keeps its Connect button.
        });
    };
    refresh();
    const unsubscribers = [
      window.collabute?.googleCalendar?.onCallback?.(refresh),
      window.collabute?.outlookCalendar?.onCallback?.(refresh),
      window.collabute?.calendly?.onCallback?.(refresh),
      window.collabute?.calcom?.onCallback?.(refresh),
      window.collabute?.integrations?.onCallback?.(refresh),
    ];
    return () => {
      cancelled = true;
      for (const unsubscribe of unsubscribers) unsubscribe?.();
    };
  }, [choiceKey]);

  useEffect(() => {
    if (!needsPosthogProjectPicker) return;
    if (availableProjects && availableProjects.length > 0) {
      setProjects(availableProjects);
      setSelectedProjectId(
        (current) => current || availableProjects[0]?.id || ""
      );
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
            t(
              "No PostHog projects were found. Reconnect PostHog or pick a project in Settings."
            )
          );
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setLocalError(
          error instanceof Error
            ? error.message
            : t("Failed to load PostHog projects")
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
      setLocalError(t("Select a PostHog project to continue."));
      return;
    }
    setState("connecting");
    setConnectingProvider(provider ?? integrationType);
    setLocalError(null);
    try {
      const chosen = provider ?? integrationType;
      await onConnect({
        ...(needsPosthogProjectPicker ? { projectId: selectedProjectId } : {}),
        ...(isCalendarConnectProvider(chosen) || chosen !== integrationType
          ? { provider: chosen }
          : {}),
      });
      if (showChooser) {
        setConnected((prev) => ({ ...prev, [chosen]: true }));
      }
      setState("idle");
      setConnectingProvider(null);
    } catch (error) {
      setState("failed");
      setConnectingProvider(null);
      setLocalError(
        error instanceof Error ? error.message : t("Connection failed")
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
        error instanceof Error ? error.message : t("Could not continue")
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
        showChooser
          ? chooserSkipLabel
          : t("Skip connecting {name}", { name: integrationName })
      }
      className="h-[30px] px-3 text-small text-muted-foreground"
    >
      {t("Skip")}
    </Button>
  ) : null;

  const headerVerb =
    action === "upgrade"
      ? t("Upgrade required")
      : action === "ask_admin"
        ? t("Ask an admin")
        : action === "reconnect"
          ? t("Reconnect")
          : action === "connect"
            ? t("Connect")
            : t("Finish setup");
  const pillLabel =
    action === "reconnect"
      ? t("Expired")
      : action === "upgrade"
        ? t("Plan limit")
        : action === "ask_admin"
          ? t("Admin only")
          : action === "connect"
            ? t("Not connected")
            : t("Setup needed");

  const content = showChooser ? (
    <ChatCard
      data-slot="connect-prompt-card"
      role="group"
      aria-label={chooserConnectLabel}
      state="pending"
    >
      <ActionCardHeader
        header={{
          icon: chooserNoun === "a calendar" ? Calendar03Icon : Plug01Icon,
          verb: chooserConnectLabel,
        }}
        status={
          <StatusPill tone="warning">
            {action === "reconnect" ? t("Expired") : t("Not connected")}
          </StatusPill>
        }
      />
      <ChatCardBody>
        <ChatCardDescription className="mt-0">
          {connectPromptSubtitle(toolName, supportingCopy)}
        </ChatCardDescription>
        <ChatCardRows className="mb-[-14px]">
          {choices.map(({ provider, name, supported, note }) => {
            const connectingThis = connectingProvider === provider;
            const isConnected = connected[provider] === true;
            const sideNote = [
              isConnected ? t("Connected") : null,
              supported ? null : note,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <ChatCardRow key={provider}>
                <ServiceLogo provider={provider} />
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {name}
                </span>
                {supported && !isConnected && canConnect ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2.5 text-small"
                    aria-label={t("Connect {name}", { name })}
                    disabled={busy}
                    onClick={() => void handleConnect(provider)}
                  >
                    {connectingThis ? t("Connecting…") : t("Connect")}
                  </Button>
                ) : sideNote ? (
                  <span className="shrink-0 text-small text-muted-foreground">
                    {sideNote}
                  </span>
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
          provider: integrationType,
          icon: Plug01Icon,
          verb: headerVerb,
        }}
        status={<StatusPill tone="warning">{pillLabel}</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardTitle dir="auto">
          {connectPromptTitle(integrationName, scope)}
        </ChatCardTitle>
        <ChatCardDescription clamp={false}>
          {connectPromptSubtitle(toolName, supportingCopy)}
        </ChatCardDescription>
        {needsPosthogProjectPicker && projects.length > 0 ? (
          <ChatField label={t("PostHog project")} className="mt-3 max-w-xs">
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
            className="h-[30px] px-3 text-small"
            aria-label={primaryAriaLabel}
            disabled={busy || (needsPosthogProjectPicker && !selectedProjectId)}
            onClick={() => void handleConnect()}
          >
            {primaryLabel}
          </Button>
        ) : (
          <span className="inline-flex h-[30px] items-center rounded-lg border border-border px-3 text-small font-medium text-foreground">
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

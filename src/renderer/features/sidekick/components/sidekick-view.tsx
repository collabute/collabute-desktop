import { useEffect, useRef, useState } from "react";
import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { LinerIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useDisableImessage,
  useImessageStatus,
  useUpdateImessageSettings,
} from "@renderer/features/integrations/hooks/use-imessage-queries";
import type { AuthUser, UpdateImessageAgentSettingsInput } from "@shared/types";
import { getSubscriptionGateFromError } from "@renderer/lib/subscription-gate";
import { openPaywall } from "@renderer/features/paywall";
import { deriveSidekickPhase, type SidekickPhase } from "../lib/sidekick-state";
import { useSidekickSetup } from "../hooks/use-sidekick-setup";
import {
  SidekickNeedsAttention,
  SidekickPitch,
  SidekickStatusHero,
} from "./sidekick-hero";
import { SidekickSetupCard } from "./sidekick-setup-card";
import { SidekickBehaviorSettings } from "./sidekick-behavior-settings";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@renderer/features/settings/components/settings-ui";

function TurnOffRow({
  onTurnOff,
  isPending,
}: {
  onTurnOff: () => void;
  isPending: boolean;
}) {
  return (
    <SettingsCard>
      <SettingsRow
        title={t("Turn off your sidekick")}
        description={t(
          "It stops texting right away. You can set it up again anytime."
        )}
        control={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onTurnOff}
            disabled={isPending}
          >
            {isPending ? t("Turning off…") : t("Turn off")}
          </Button>
        }
      />
    </SettingsCard>
  );
}

/**
 * The Sidekick settings pane. One state machine drives everything:
 * pitch → waiting for the user's text (with live polling) → connected
 * celebration → day-to-day settings.
 */
export function SidekickView({ user }: { user: AuthUser | null }) {
  const [hasLocalPendingSetup, setHasLocalPendingSetup] = useState(false);
  const {
    data: status,
    isLoading,
    error: statusError,
    refetch: refetchStatus,
  } = useImessageStatus({
    pollWhilePending: true,
    hasLocalPendingSetup,
  });
  const setupStorageScope = user
    ? `${user.id}:${user.organizationId ?? "personal"}`
    : null;
  const setup = useSidekickSetup(
    status,
    setupStorageScope,
    setHasLocalPendingSetup
  );
  const updateSettings = useUpdateImessageSettings();
  const disableAgent = useDisableImessage();

  const [justConnected, setJustConnected] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const previousPhase = useRef<SidekickPhase | null>(null);

  // A subscription-gated 403 on the status read means the whole pane is
  // paywalled: show the pricing modal once, then a persistent upgrade panel.
  const statusGate = getSubscriptionGateFromError(statusError);
  const hasAutoOpenedPaywall = useRef(false);
  useEffect(() => {
    if (statusGate && !hasAutoOpenedPaywall.current) {
      hasAutoOpenedPaywall.current = true;
      openPaywall({ ...statusGate, source: "sidekick" });
    }
  }, [statusGate]);

  const statusPhase = status ? deriveSidekickPhase(status) : "not_set_up";
  // Right after generating a code the backend may still say "disabled" until
  // the next refetch — an unexpired local code means setup is underway.
  const phase: SidekickPhase =
    statusPhase === "not_set_up" && setup.setup && !setup.isExpired
      ? "waiting_for_text"
      : statusPhase;

  useEffect(() => {
    if (previousPhase.current === "waiting_for_text" && phase === "active") {
      setJustConnected(true);
      const timeout = window.setTimeout(() => setJustConnected(false), 8000);
      return () => window.clearTimeout(timeout);
    }
    previousPhase.current = phase;
  }, [phase]);

  const handleUpdateSettings = (updates: UpdateImessageAgentSettingsInput) => {
    setActionError(null);
    updateSettings.mutate(updates, {
      onError: (err) =>
        setActionError(
          err instanceof Error ? err.message : t("Couldn't save — try again")
        ),
    });
  };

  const handleTurnOff = () => {
    setActionError(null);
    disableAgent.mutate(undefined, {
      onSuccess: () => setup.clear(),
      onError: (err) =>
        setActionError(
          err instanceof Error
            ? err.message
            : t("Couldn't turn off your sidekick — try again")
        ),
    });
  };

  if (statusGate) {
    return (
      <SettingsSection label={t("Your sidekick")}>
        <SettingsRow
          title={t("Sidekick is on paid plans")}
          description={t(
            "Upgrade your workspace to text with your meeting sidekick over iMessage."
          )}
          control={
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => openPaywall({ ...statusGate, source: "sidekick" })}
            >
              {t("View plans")}
            </Button>
          }
        />
      </SettingsSection>
    );
  }

  if (statusError && !status) {
    return (
      <SettingsSection label={t("Your sidekick")}>
        <SettingsRow
          title={t("Couldn’t check on your sidekick")}
          description={t("It may still be running. Try again in a moment.")}
          control={
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => void refetchStatus()}
            >
              {t("Try again")}
            </Button>
          }
        />
      </SettingsSection>
    );
  }

  if (isLoading || !status) {
    return (
      <div className="flex items-center gap-2 py-4 text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="shrink-0 animate-spin" />
        <span className="text-sm">{t("Checking on your sidekick…")}</span>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {actionError ? (
        <InlineNotice tone="error">{actionError}</InlineNotice>
      ) : null}
      {setup.error ? (
        <InlineNotice tone="error">{setup.error}</InlineNotice>
      ) : null}

      <SettingsSection label={t("Your sidekick")} bare>
        {phase === "not_set_up" ? (
          <SidekickPitch
            onSetUp={setup.generate}
            isSettingUp={setup.isGenerating}
          />
        ) : null}

        {phase === "waiting_for_text" ? (
          <SidekickSetupCard
            setup={setup.setup}
            isExpired={setup.isExpired}
            secondsRemaining={setup.secondsRemaining}
            onGenerate={setup.generate}
            isGenerating={setup.isGenerating}
            onCancelSetup={handleTurnOff}
            isCancelling={disableAgent.isPending}
          />
        ) : null}

        {phase === "needs_attention" ? (
          <SidekickNeedsAttention
            status={status}
            onReconnect={setup.generate}
            isReconnecting={setup.isGenerating}
          />
        ) : null}

        {phase === "active" ? (
          <SidekickStatusHero status={status} justConnected={justConnected} />
        ) : null}
      </SettingsSection>

      {phase === "active" || phase === "needs_attention" ? (
        <>
          <SidekickBehaviorSettings
            settings={status.settings}
            disabled={updateSettings.isPending}
            isSaving={updateSettings.isPending}
            onUpdate={handleUpdateSettings}
          />
          <TurnOffRow
            onTurnOff={handleTurnOff}
            isPending={disableAgent.isPending}
          />
        </>
      ) : null}
    </div>
  );
}

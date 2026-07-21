import { useEffect, useRef, useState } from "react";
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

function TurnOffRow({
  onTurnOff,
  isPending,
}: {
  onTurnOff: () => void;
  isPending: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">
          Turn off your sidekick
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
          It stops texting immediately. You can set it up again anytime.
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={onTurnOff}
        disabled={isPending}
      >
        {isPending ? "Turning off…" : "Turn off"}
      </Button>
    </div>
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
          err instanceof Error ? err.message : "Couldn't save — try again"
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
            : "Couldn't turn off your sidekick — try again"
        ),
    });
  };

  if (statusGate) {
    return (
      <div className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-label">Sidekick</h3>
          <p className="text-xs text-muted-foreground">
            Your meeting sidekick, over iMessage.
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
          <p className="text-xs font-medium text-foreground">
            Sidekick is a paid feature
          </p>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Upgrade your workspace to text with your meeting sidekick over
            iMessage.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => openPaywall({ ...statusGate, source: "sidekick" })}
          >
            View plans
          </Button>
        </div>
      </div>
    );
  }

  if (statusError && !status) {
    return (
      <div className="flex flex-col items-start gap-3 py-4">
        <p className="text-sm text-muted-foreground">
          Couldn't check on your sidekick.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void refetchStatus()}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (isLoading || !status) {
    return (
      <div className="flex items-center gap-2 py-4 text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="shrink-0 animate-spin" />
        <span className="text-sm">Checking on your sidekick…</span>
      </div>
    );
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-label">Sidekick</h3>
        <p className="text-xs text-muted-foreground">
          Your meeting sidekick, over iMessage.
        </p>
      </div>

      {actionError ? (
        <InlineNotice tone="error">{actionError}</InlineNotice>
      ) : null}
      {setup.error ? (
        <InlineNotice tone="error">{setup.error}</InlineNotice>
      ) : null}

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

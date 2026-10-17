import { useCallback, useEffect, useState } from "react";
import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import {
  IntegrationManageDialog,
  IntegrationProviderLogo,
  type IntegrationTileStatus,
} from "@renderer/features/integrations/components";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import type { BookingProvider, BookingProviderStatus } from "@shared/types";

export const BOOKING_PROVIDER_META: Record<
  BookingProvider,
  { label: string; logoSrc: string }
> = {
  calendly: { label: "Calendly", logoSrc: "/calendly-logo.svg" },
  calcom: { label: "Cal.com", logoSrc: "/calcom-logo.svg" },
};

export function formatBookingConnectError(
  provider: BookingProvider,
  error?: string
): string {
  const label = BOOKING_PROVIDER_META[provider].label;
  if (error === "access_denied") {
    return t(
      "You chose not to give Collabute access to {provider}. Connect again whenever you're ready.",
      { provider: label }
    );
  }
  return t("{provider} connection failed", { provider: label });
}

/**
 * Browser OAuth for a booking source, mirroring Outlook: connect opens the
 * browser and stays pending until the completion deep link reports back.
 */
export function useBookingProviderConnection(
  provider: BookingProvider,
  statusFromApi: BookingProviderStatus,
  options: {
    onError: (message: string | null) => void;
    onChanged: () => void;
  }
) {
  const { onError, onChanged } = options;
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [optimistic, setOptimistic] = useState<
    "connected" | "disconnected" | null
  >(null);

  useEffect(() => {
    setOptimistic(null);
  }, [statusFromApi.connected]);

  useEffect(() => {
    const unsubscribe = window.collabute[provider].onCallback((result) => {
      if (result.success) {
        setOptimistic("connected");
        onError(null);
        trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
          integrationType: provider,
        });
      } else {
        setOptimistic(null);
        onError(formatBookingConnectError(provider, result.error));
        trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
          integrationType: provider,
          errorCode: result.error,
        });
      }
      setIsConnecting(false);
      onChanged();
    });
    return () => unsubscribe();
  }, [provider, onError, onChanged]);

  const connect = useCallback(async () => {
    setOptimistic(null);
    setIsConnecting(true);
    onError(null);
    let waitingForCallback = false;
    trackEvent(INTEGRATION_EVENTS.STARTED_AUTH, { integrationType: provider });
    try {
      const result = await window.collabute[provider].connect();
      if (result.success && result.pending) {
        waitingForCallback = true;
        return;
      }
      if (!result.success) {
        onError(
          result.error ??
            t("Failed to connect {provider}", {
              provider: BOOKING_PROVIDER_META[provider].label,
            })
        );
      }
    } catch {
      onError(
        t("Failed to connect {provider}", {
          provider: BOOKING_PROVIDER_META[provider].label,
        })
      );
    } finally {
      if (!waitingForCallback) {
        setIsConnecting(false);
        onChanged();
      }
    }
  }, [provider, onError, onChanged]);

  const disconnect = useCallback(async () => {
    setIsDisconnecting(true);
    setOptimistic("disconnected");
    onError(null);
    try {
      const result = await window.collabute[provider].disconnect();
      if (!result.success) {
        setOptimistic(null);
        onError(
          t("Failed to disconnect {provider}", {
            provider: BOOKING_PROVIDER_META[provider].label,
          })
        );
        return false;
      }
      onChanged();
      return true;
    } catch {
      setOptimistic(null);
      onError(
        t("Failed to disconnect {provider}", {
          provider: BOOKING_PROVIDER_META[provider].label,
        })
      );
      return false;
    } finally {
      setIsDisconnecting(false);
    }
  }, [provider, onError, onChanged]);

  const status: BookingProviderStatus =
    optimistic === "disconnected"
      ? { connected: false }
      : optimistic === "connected" && !statusFromApi.connected
        ? { ...statusFromApi, connected: true }
        : statusFromApi;

  const tileStatus = (): IntegrationTileStatus => {
    if (isConnecting || isDisconnecting) {
      return {
        kind: "pending",
        action: isDisconnecting ? "disconnect" : "connect",
      };
    }
    if (status.connected && status.needsReauth) return { kind: "needs_reauth" };
    if (status.connected) return { kind: "connected" };
    return { kind: "disconnected" };
  };

  return {
    status,
    isConnecting,
    isDisconnecting,
    connect,
    disconnect,
    tileStatus,
  };
}

interface BookingProviderManageDialogProps {
  provider: BookingProvider | null;
  status: BookingProviderStatus;
  isDisconnecting: boolean;
  onOpenChange: (open: boolean) => void;
  onDisconnect: () => void;
  onReconnect: () => void;
}

export function BookingProviderManageDialog({
  provider,
  status,
  isDisconnecting,
  onOpenChange,
  onDisconnect,
  onReconnect,
}: BookingProviderManageDialogProps) {
  if (!provider) return null;
  const meta = BOOKING_PROVIDER_META[provider];
  const account = status.email ?? status.displayName ?? null;

  return (
    <IntegrationManageDialog
      open
      onOpenChange={onOpenChange}
      title={meta.label}
      logo={
        <IntegrationProviderLogo
          src={meta.logoSrc}
          alt=""
          className="mb-0 mt-0 h-8 w-8"
        />
      }
    >
      <div className="space-y-4">
        {account ? (
          <p className="text-xs text-muted-foreground">
            {t("Connected as {email}", { email: account })}
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(
            "Adds booking details — invitee answers, event type — to your meetings. Works with or without a connected calendar."
          )}
        </p>
        {provider === "calendly" && status.webhookStatus === "unavailable_plan" ? (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            {t("Updates every 15 minutes on Calendly's free plan.")}
          </p>
        ) : null}
        {status.needsReauth ? (
          <div className="flex items-center gap-3 rounded-lg bg-[color-mix(in_srgb,var(--tone-sand)_12%,transparent)] px-3 py-2">
            <p className="min-w-0 flex-1 text-xs text-foreground">
              {t("Reconnect to restore access")}
            </p>
            <Button
              type="button"
              size="xs"
              variant="outline"
              className="rounded-full"
              onClick={onReconnect}
            >
              {t("Reconnect")}
            </Button>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3 pt-2">
          <span className="text-xs font-medium text-muted-foreground">
            {t("Danger zone")}
          </span>
          <Button
            variant="destructive"
            size="sm"
            onClick={onDisconnect}
            disabled={isDisconnecting}
            className="shrink-0 border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isDisconnecting ? t("Disconnecting…") : t("Disconnect")}
          </Button>
        </div>
      </div>
    </IntegrationManageDialog>
  );
}

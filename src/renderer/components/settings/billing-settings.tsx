import { useCallback, useEffect } from "react";
import { CreditCardIcon, ArrowSquareOutIcon } from "@phosphor-icons/react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import {
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "../../hooks/use-billing-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { OrgPermission } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";
import { toast } from "../../lib/toast";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusLabel(status?: string): string {
  switch (status) {
    case "trialing":
      return "Free trial";
    case "active":
      return "Active";
    case "past_due":
      return "Past due";
    case "canceled":
      return "Canceled";
    default:
      return status ?? "—";
  }
}

export function BillingSettings() {
  const { data: status, isLoading, refetch } = useBillingStatus();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const { data: permissions } = useMyPermissions();
  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(() => {
      refetch();
      toast.success("Subscription updated");
    });
    return unsub;
  }, [refetch]);

  const handleSubscribe = useCallback(async () => {
    if (!canManageBilling) {
      toast.error("Only org admins can manage billing");
      return;
    }
    trackEvent(SETTINGS_EVENTS.UPGRADED_PLAN, {});
    try {
      const { url } = await createCheckout.mutateAsync();
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to open checkout";
      toast.error(message);
    }
  }, [canManageBilling, createCheckout]);

  const handleManageSubscription = useCallback(async () => {
    if (!canManageBilling) return;
    trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {});
    try {
      const { url } = await createPortal.mutateAsync({
        returnUrl: "collabute://billing/success",
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to open billing portal";
      toast.error(message);
    }
  }, [canManageBilling, createPortal]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-muted rounded animate-pulse" />
        <div className="h-12 bg-muted rounded animate-pulse w-48" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-label mb-2">Subscription</h3>
        <Card className="border-border">
          <CardContent className="p-4 space-y-4">
            {status?.subscribed ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <CreditCardIcon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {statusLabel(status.status)}
                      </p>
                      {status.currentPeriodEnd && (
                        <p className="text-xs text-muted-foreground">
                          Renews {formatDate(status.currentPeriodEnd)}
                        </p>
                      )}
                    </div>
                  </div>
                  {canManageBilling && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleManageSubscription}
                      disabled={createPortal.isPending}
                      className="gap-1.5"
                    >
                      <ArrowSquareOutIcon className="h-3.5 w-3.5" />
                      Manage
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Billing is per seat. WorkOS syncs your team size to Stripe automatically.
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                    <CreditCardIcon className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">No active subscription</p>
                    <p className="text-xs text-muted-foreground">
                      Subscribe to unlock all features. 30-day free trial.
                    </p>
                  </div>
                </div>
                {canManageBilling && (
                  <Button
                    onClick={handleSubscribe}
                    disabled={createCheckout.isPending}
                  >
                    Subscribe
                  </Button>
                )}
                {!canManageBilling && (
                  <p className="text-xs text-muted-foreground">
                    Ask your org admin to subscribe.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

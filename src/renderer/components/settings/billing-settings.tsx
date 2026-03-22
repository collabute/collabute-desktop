import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { RotateClockwiseIcon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect } from "react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "../../hooks/use-billing-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { OrgPermission } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";
import { toast } from "../../lib/toast";

export function BillingSettings() {
  const { data: status, isLoading, refetch, isRefetching } = useBillingStatus();
  const { data: entitlement } = useBillingEntitlement();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const { data: permissions } = useMyPermissions();

  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const subscribed = status?.subscribed ?? false;
  const isPastDue = status?.status === "past_due";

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
      const message =
        err instanceof Error ? err.message : "Failed to open checkout";
      toast.error(message);
    }
  }, [canManageBilling, createCheckout]);

  const handleManageSubscription = useCallback(async () => {
    if (!canManageBilling) {
      toast.error("Only org admins can manage billing");
      return;
    }

    trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {});

    try {
      const { url } = await createPortal.mutateAsync({
        returnUrl: "collabute://billing/success",
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to open billing portal";
      toast.error(message);
    }
  }, [canManageBilling, createPortal]);

  const ctaLabel = subscribed || isPastDue ? "Manage" : "Upgrade";
  const ctaAction =
    subscribed || isPastDue ? handleManageSubscription : handleSubscribe;

  const planName = subscribed ? "Pro" : "Free";
  const meetingsUsed = entitlement?.usage.meetingsUsed ?? 0;
  const meetingsLimit = entitlement?.freeQuota.meetingsLimit ?? 10;
  const aiUsed = entitlement?.usage.aiActionsUsed ?? 0;
  const aiLimit = entitlement?.freeQuota.aiActionsLimit ?? 100;
  const meetingsPct = Math.min(
    100,
    Math.round((meetingsUsed / meetingsLimit) * 100)
  );
  const aiPct = Math.min(100, Math.round((aiUsed / aiLimit) * 100));

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-36 bg-muted rounded-lg animate-pulse" />
        <div className="h-28 bg-muted rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section>
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="text-label">Billing & subscription</h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-8 w-8 p-0"
            title="Refresh billing status"
          >
            <HugeiconsIcon icon={RotateClockwiseIcon} className={`h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <Card className="border-border/80">
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-lg font-medium text-foreground">
                  {planName}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {subscribed ? "Full workspace access" : "Currently free tier"}
                </p>
              </div>
              {canManageBilling && (
                <Button
                  onClick={ctaAction}
                  disabled={createCheckout.isPending || createPortal.isPending}
                  size="sm"
                  className=" px-4"
                  variant={subscribed || isPastDue ? "outline" : "default"}
                >
                  {ctaLabel}
                </Button>
              )}
            </div>

            {!subscribed && (
              <div className="rounded-lg border border-border bg-card/40 p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-foreground">Usage</p>
                  <p className="text-[11px] text-muted-foreground">
                    Usage on free tier
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Meetings</span>
                    <span className="text-foreground tabular-nums">
                      {meetingsUsed}/{meetingsLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${meetingsPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">AI actions</span>
                    <span className="text-foreground tabular-nums">
                      {aiUsed}/{aiLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${aiPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Stripe handles billing securely.
              </p>

              {canManageBilling && subscribed && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleManageSubscription}
                  disabled={createPortal.isPending}
                >
                  <HugeiconsIcon icon={SquareArrowUp01Icon} className="h-3.5 w-3.5" />
                  Billing portal
                </Button>
              )}
            </div>

            {!canManageBilling && (
              <p className="text-xs text-muted-foreground">
                Ask your org admin to manage billing.
              </p>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

import { useCallback, useEffect } from "react";
import {
  CreditCardIcon,
  ArrowSquareOutIcon,
  ArrowsClockwiseIcon,
  SparkleIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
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

function getTrialDaysLeft(dateStr?: string): number | null {
  if (!dateStr) return null;
  const now = new Date();
  const end = new Date(dateStr);
  const diffMs = end.getTime() - now.getTime();
  if (Number.isNaN(diffMs)) return null;
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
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
  const { data: status, isLoading, refetch, isRefetching } = useBillingStatus();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const { data: permissions } = useMyPermissions();
  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const isPastDue = status?.status === "past_due";
  const isTrialing = status?.status === "trialing";
  const trialDaysLeft = getTrialDaysLeft(status?.currentPeriodEnd);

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
      const message =
        err instanceof Error ? err.message : "Failed to open billing portal";
      toast.error(message);
    }
  }, [canManageBilling, createPortal]);

  const statusBadge = status?.subscribed
    ? isTrialing
      ? {
          label: "Free trial",
          className: "bg-primary/15 text-primary border-0",
        }
      : {
          label: "Active",
          className: "bg-success/15 text-success border-0",
        }
    : isPastDue
      ? {
          label: "Past due",
          className: "bg-destructive/15 text-destructive border-0",
        }
      : {
          label: "No active plan",
          className: "bg-muted text-muted-foreground border-0",
        };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-36 bg-muted rounded animate-pulse" />
        <div className="h-28 bg-muted rounded animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-label">Billing & subscription</h3>
            <p className="text-xs text-muted-foreground mt-1">
              30-day free trial, then pay-as-you-go by seat.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-8 w-8 p-0"
            title="Refresh"
          >
            <ArrowsClockwiseIcon
              className={`h-4 w-4 ${isRefetching ? "animate-spin" : ""}`}
            />
          </Button>
        </div>
        <Card className="border-border">
          <CardHeader className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <CreditCardIcon className="h-4 w-4 text-primary" />
                  Subscription status
                </CardTitle>
                <CardDescription>
                  {status?.subscribed
                    ? statusLabel(status.status)
                    : isPastDue
                      ? "Payment required to restore access."
                      : "Start your 30-day free trial to unlock all features."}
                </CardDescription>
              </div>
              <Badge className={statusBadge.className}>{statusBadge.label}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {status?.subscribed && (
              <div className="rounded-lg border border-border bg-card/60 p-3">
                <p className="text-sm text-foreground font-medium">
                  {isTrialing && trialDaysLeft !== null
                    ? `${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"} left in trial`
                    : "Subscription is active"}
                </p>
                {status.currentPeriodEnd && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {isTrialing ? "Trial ends" : "Renews"}{" "}
                    {formatDate(status.currentPeriodEnd)}
                  </p>
                )}
              </div>
            )}

            {!status?.subscribed && (
              <div className="rounded-lg border border-border bg-card/60 p-3 space-y-1">
                <p className="text-sm text-foreground font-medium">
                  {isPastDue ? "Your subscription is past due" : "No active subscription"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Start your 30-day free trial. No credit card charged until
                  trial ends. Cancel anytime before or after your trial.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canManageBilling ? (
                status?.subscribed || isPastDue ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleManageSubscription}
                    disabled={createPortal.isPending}
                    className="gap-1.5"
                  >
                    <ArrowSquareOutIcon className="h-3.5 w-3.5" />
                    {isPastDue ? "Update payment" : "Manage subscription"}
                  </Button>
                ) : (
                  <Button
                    onClick={handleSubscribe}
                    disabled={createCheckout.isPending}
                    className="gap-1.5"
                  >
                    <SparkleIcon className="h-3.5 w-3.5" />
                    Start free trial
                  </Button>
                )
              ) : (
                <p className="text-xs text-muted-foreground">
                  Ask your org admin to subscribe.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground flex items-center gap-2">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-primary" />
                You can cancel anytime from Settings &gt; Billing or Stripe
                customer portal.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Billing is per seat. WorkOS syncs your team size to Stripe
                automatically.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

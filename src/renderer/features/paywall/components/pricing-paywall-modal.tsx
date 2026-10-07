import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { useRequestUpgrade } from "../hooks/use-request-upgrade";
import { deepLinkUrl } from "@shared/deep-link";
import {
  compareBillingTiers,
  getPaidBillingTier,
  isBillingTierSufficient,
  TRIAL_DAYS,
} from "@shared/lib/billing";
import { OrgPermission, type BillingTier } from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { PAYWALL_EVENTS } from "@renderer/lib/analytics/events";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { cn } from "@renderer/lib/utils";
import type { PaywallRequest } from "../lib/paywall-bus";
import {
  getAnnualSavingsLabel,
  getPaywallHeadline,
  getPlanPriceParts,
  PAYWALL_PLANS,
} from "../lib/paywall-copy";

interface PricingPaywallModalProps {
  request: PaywallRequest;
  onClose: () => void;
}

export function PricingPaywallModal({
  request,
  onClose,
}: PricingPaywallModalProps) {
  const { data: entitlement, refetch: refetchEntitlement } =
    useBillingEntitlement();
  const { data: status } = useBillingStatus();
  const { data: permissions } = useMyPermissions();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const requestUpgrade = useRequestUpgrade();
  const [billingInterval, setBillingInterval] = useBillingIntervalPreference(
    status?.billingInterval
  );
  const [requestedTiers, setRequestedTiers] = useState<BillingTier[]>([]);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const headline = getPaywallHeadline(request);
  const currentTier =
    status?.currentTier ?? entitlement?.currentTier ?? "starter";
  const isPastDue =
    request.variant === "past_due" || status?.status === "past_due";
  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) === true ||
    permissions?.role === "admin" ||
    permissions?.role === "owner";

  useEffect(() => {
    trackEvent(PAYWALL_EVENTS.SHOWN, {
      reason: request.reason,
      requiredTier: request.requiredTier,
      source: request.source,
      currentTier,
    });
    // Track once per open; the request object identifies this paywall instance.
  }, [request]);

  useEffect(() => {
    const unsubscribe = window.collabute.billing.onSuccess(() => {
      void refetchEntitlement();
      onClose();
    });
    return unsubscribe;
  }, [onClose, refetchEntitlement]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        trackEvent(PAYWALL_EVENTS.DISMISSED, {
          reason: request.reason,
          source: request.source,
        });
        onClose();
      }
    },
    [onClose, request.reason, request.source]
  );

  const handleCheckout = useCallback(
    async (targetTier: BillingTier) => {
      setFeedback(null);
      trackEvent(PAYWALL_EVENTS.CHECKOUT_CLICKED, {
        targetTier,
        billingInterval,
        reason: request.reason,
        source: request.source,
      });

      try {
        const { url } = await createCheckout.mutateAsync({
          targetTier,
          billingInterval,
        });
        if (url) {
          await window.collabute.shell.openExternal(url);
        }
      } catch (error) {
        setFeedback({
          tone: "error",
          message: userFacingBillingError(
            error,
            "We couldn't open checkout. Try again."
          ),
        });
      }
    },
    [billingInterval, createCheckout, request.reason, request.source]
  );

  const handlePortal = useCallback(
    async (targetTier?: BillingTier) => {
      setFeedback(null);
      trackEvent(PAYWALL_EVENTS.PORTAL_CLICKED, {
        targetTier,
        reason: request.reason,
        source: request.source,
      });

      try {
        const { url } = await createPortal.mutateAsync({
          returnUrl: deepLinkUrl("billing/success"),
          targetTier,
          billingInterval,
        });
        if (url) {
          await window.collabute.shell.openExternal(url);
        }
      } catch (error) {
        setFeedback({
          tone: "error",
          message: userFacingBillingError(
            error,
            "We couldn't open billing. Try again."
          ),
        });
      }
    },
    [billingInterval, createPortal, request.reason, request.source]
  );

  const handleRequestUpgrade = useCallback(
    async (targetTier: BillingTier) => {
      setFeedback(null);
      trackEvent(PAYWALL_EVENTS.UPGRADE_REQUESTED, {
        targetTier,
        reason: request.reason,
        source: request.source,
      });

      try {
        const result = await requestUpgrade.mutateAsync({
          targetTier,
          feature: request.source ?? request.reason,
        });
        setRequestedTiers((tiers) =>
          tiers.includes(targetTier) ? tiers : [...tiers, targetTier]
        );
        setFeedback({
          tone: "success",
          message: result.alreadyRequested
            ? "You already asked today — your admins have been notified"
            : "Your admins have been notified",
        });
      } catch (error) {
        setFeedback({
          tone: "error",
          message: userFacingBillingError(
            error,
            "We couldn't send that request. Try again."
          ),
        });
      }
    },
    [request.reason, request.source, requestUpgrade]
  );

  const isBusy =
    createCheckout.isPending ||
    createPortal.isPending ||
    requestUpgrade.isPending;

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[860px]">
        <DialogHeader className="items-center pb-1 pt-2 text-center">
          <DialogTitle className="text-xl font-semibold tracking-tight">
            {headline.title}
          </DialogTitle>
          <DialogDescription className="max-w-md text-center text-sm leading-relaxed">
            {headline.description}
          </DialogDescription>
        </DialogHeader>

        {feedback ? (
          <InlineNotice tone={feedback.tone}>{feedback.message}</InlineNotice>
        ) : null}

        {isPastDue ? (
          <PastDuePanel
            canManageBilling={canManageBilling}
            isBusy={isBusy}
            onUpdatePayment={() => void handlePortal()}
          />
        ) : (
          <>
            <div className="flex justify-center py-3">
              <div className="flex items-center rounded-md border border-border/50 bg-background p-0.5">
                {(["monthly", "annual"] as const).map((interval) => {
                  const isSelected = billingInterval === interval;
                  return (
                    <button
                      key={interval}
                      type="button"
                      className={cn(
                        "flex h-7 items-center gap-1.5 rounded-[calc(var(--radius)-8px)] px-3.5 text-xs font-medium transition-all",
                        isSelected
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      onClick={() => setBillingInterval(interval)}
                    >
                      {interval === "annual" ? "Yearly" : "Monthly"}
                      {interval === "annual" && (
                        <span className="rounded-sm bg-emerald-500/10 px-1 py-0.5 text-[10px] font-semibold text-emerald-500">
                          {getAnnualSavingsLabel(
                            getPaidBillingTier(request.requiredTier)
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {PAYWALL_PLANS.map((plan) => {
                const isCurrent = plan.tier === currentTier;
                const isRequired =
                  plan.tier !== "starter" &&
                  plan.tier === request.requiredTier &&
                  !isBillingTierSufficient(currentTier, plan.tier);
                const isDowngrade =
                  compareBillingTiers(plan.tier, currentTier) < 0;
                const priceParts =
                  plan.tier === "starter"
                    ? null
                    : getPlanPriceParts(
                        getPaidBillingTier(plan.tier),
                        billingInterval
                      );
                const isRequested = requestedTiers.includes(plan.tier);

                let cta: React.ReactNode = null;
                if (plan.tier !== "starter" && !isDowngrade && !isCurrent) {
                  if (canManageBilling) {
                    const label =
                      currentTier === "starter"
                        ? `Start ${TRIAL_DAYS}-day ${plan.name} trial`
                        : `Upgrade to ${plan.name}`;
                    cta = (
                      <Button
                        className="h-9 w-full text-xs font-semibold"
                        variant={isRequired ? "default" : "outline"}
                        disabled={isBusy}
                        onClick={() =>
                          currentTier === "starter"
                            ? void handleCheckout(plan.tier)
                            : void handlePortal(plan.tier)
                        }
                      >
                        {label}
                      </Button>
                    );
                  } else {
                    cta = (
                      <Button
                        className="h-9 w-full text-xs font-semibold"
                        variant={isRequired ? "default" : "outline"}
                        disabled={isBusy || isRequested}
                        onClick={() => void handleRequestUpgrade(plan.tier)}
                      >
                        {isRequested ? "Requested ✓" : "Request upgrade"}
                      </Button>
                    );
                  }
                } else if (isCurrent && plan.tier !== "starter") {
                  cta = (
                    <Button
                      className="h-9 w-full text-xs font-semibold"
                      variant="outline"
                      disabled={isBusy || !canManageBilling}
                      onClick={() => void handlePortal()}
                    >
                      Manage plan
                    </Button>
                  );
                }

                return (
                  <div
                    key={plan.tier}
                    className={cn(
                      "flex flex-col gap-4 rounded-xl border p-4",
                      isRequired
                        ? "border-primary/60 bg-primary/[0.04] shadow-[0_0_0_1px_theme(colors.primary/20%)]"
                        : "border-border bg-muted/20"
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {plan.name}
                        </p>
                        {isCurrent && (
                          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Current plan
                          </span>
                        )}
                        {isRequired && !isCurrent && (
                          <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                            Required
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {plan.tagline}
                      </p>
                    </div>

                    <div className="flex items-baseline gap-1">
                      {priceParts ? (
                        <>
                          <span className="text-2xl font-semibold tracking-tight text-foreground">
                            {priceParts.amount}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {priceParts.cadence}
                          </span>
                          {priceParts.note && (
                            <span className="ml-1 text-[10px] text-muted-foreground/70">
                              {priceParts.note}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-2xl font-semibold tracking-tight text-foreground">
                          Free
                        </span>
                      )}
                    </div>

                    <ul className="flex-1 space-y-2">
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground"
                        >
                          <HugeiconsIcon
                            icon={CheckmarkCircle01Icon}
                            className={cn(
                              "mt-0.5 h-3.5 w-3.5 shrink-0",
                              isRequired
                                ? "text-primary"
                                : "text-muted-foreground/60"
                            )}
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    {cta}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground">
            Stripe handles billing securely.
          </p>
          {!canManageBilling ? (
            <p className="text-[11px] text-muted-foreground/80">
              Only workspace admins can manage billing.
            </p>
          ) : (
            currentTier !== "starter" &&
            !isPastDue && (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => void handlePortal()}
                disabled={createPortal.isPending}
              >
                <HugeiconsIcon
                  icon={SquareArrowUp01Icon}
                  className="h-3.5 w-3.5"
                />
                Billing portal
              </Button>
            )
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PastDuePanel({
  canManageBilling,
  isBusy,
  onUpdatePayment,
}: {
  canManageBilling: boolean;
  isBusy: boolean;
  onUpdatePayment: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-8 text-center">
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
        Premium features stay locked until the workspace payment method is
        updated. This usually takes less than a minute in the Stripe billing
        portal.
      </p>
      {canManageBilling ? (
        <Button
          className="h-9 px-6 text-xs font-semibold"
          disabled={isBusy}
          onClick={onUpdatePayment}
        >
          Update payment
        </Button>
      ) : (
        <p className="text-xs font-medium text-foreground">
          Ask your workspace admin to update the payment method.
        </p>
      )}
    </div>
  );
}

import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@renderer/components/ui/dialog";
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
import { PersonalPaywallModal } from "./personal-paywall-modal";

interface PricingPaywallModalProps {
  request: PaywallRequest;
  onClose: () => void;
}

/**
 * Per-user plans (personal_v2) get their own paywall; everything else keeps
 * the workspace paywall below. On a cold load nothing renders until the
 * entitlement answers, so per-seat copy never flashes for personal plans.
 */
export function PricingPaywallModal({
  request,
  onClose,
}: PricingPaywallModalProps) {
  const { data: entitlement, isPending } = useBillingEntitlement();
  if (!entitlement && isPending) return null;
  if (entitlement?.personal) {
    return (
      <PersonalPaywallModal
        request={request}
        personal={entitlement.personal}
        onClose={onClose}
      />
    );
  }
  return <WorkspacePaywallModal request={request} onClose={onClose} />;
}

function WorkspacePaywallModal({ request, onClose }: PricingPaywallModalProps) {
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

  const headline = getPaywallHeadline(request, { entitlement });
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
            t("We couldn't open checkout. Try again.")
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
            t("We couldn't open billing. Try again.")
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
            ? t("You already asked today — your admins have been notified")
            : t("Your admins have been notified"),
        });
      } catch (error) {
        setFeedback({
          tone: "error",
          message: userFacingBillingError(
            error,
            t("We couldn't send that request. Try again.")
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

  // The card that gets the lift: the plan this gate needs, else Pro.
  const featuredTier: BillingTier =
    request.requiredTier === "businesses" ? "businesses" : "teams";
  const savingsLabel = getAnnualSavingsLabel(
    getPaidBillingTier(request.requiredTier)
  );

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="max-h-[calc(100dvh-2rem)] rounded-[28px] border-border bg-background px-6 pb-6 pt-8 sm:max-w-[1000px] sm:px-10 [&>button]:hidden"
      >
        <div>
          <DialogClose
            className="absolute end-5 top-5 flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            aria-label={t("Close")}
          >
            <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
          </DialogClose>

          <header className="mx-auto max-w-[640px] text-center">
            {headline.eyebrow ? (
              <p className="text-eyebrow mb-4">{headline.eyebrow}</p>
            ) : null}
            <DialogTitle className="font-display text-[34px] font-normal leading-[1.06] tracking-[-0.028em] text-foreground sm:text-[40px]">
              {headline.title}
              <em className="block font-light italic">{headline.turn}</em>
            </DialogTitle>
            <DialogDescription className="mx-auto mt-4 max-w-[480px] text-[14px] leading-6 text-muted-foreground">
              {headline.description}
            </DialogDescription>
          </header>

          {feedback ? (
            <div className="mx-auto mt-6 max-w-[560px]">
              <InlineNotice tone={feedback.tone}>
                {feedback.message}
              </InlineNotice>
            </div>
          ) : null}

          {isPastDue ? (
            <PastDuePanel
              canManageBilling={canManageBilling}
              isBusy={isBusy}
              onUpdatePayment={() => void handlePortal()}
            />
          ) : (
            <>
              <div className="mt-7 flex justify-center">
                <div className="inline-flex rounded-full border border-border p-1">
                  {(["monthly", "annual"] as const).map((interval) => {
                    const isSelected = billingInterval === interval;
                    return (
                      <button
                        key={interval}
                        type="button"
                        aria-pressed={isSelected}
                        className={cn(
                          "flex h-9 items-center gap-2 rounded-full px-5 text-[13.5px] font-medium transition-colors duration-[var(--motion-fast)]",
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                        onClick={() => setBillingInterval(interval)}
                      >
                        {interval === "annual" ? t("Annual") : t("Monthly")}
                        {interval === "annual" && (
                          <span
                            className={cn(
                              "text-[12.5px] font-medium",
                              isSelected ? "text-[#6b3fa0]" : "text-lavender"
                            )}
                          >
                            {savingsLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-7 grid grid-cols-1 items-start gap-4 md:grid-cols-3">
                {PAYWALL_PLANS.map((plan) => {
                  const isCurrent = plan.tier === currentTier;
                  const isFeatured = plan.tier === featuredTier && !isCurrent;
                  const isDowngrade =
                    compareBillingTiers(plan.tier, currentTier) < 0;
                  const isRequested = requestedTiers.includes(plan.tier);
                  const priceParts =
                    plan.tier === "starter"
                      ? {
                          amount: "$0",
                          cadence: "",
                          note: t("One seat, forever"),
                        }
                      : getPlanPriceParts(
                          getPaidBillingTier(plan.tier),
                          billingInterval
                        );

                  let cta: {
                    label: string;
                    onClick?: () => void;
                    disabled?: boolean;
                  } | null = null;
                  if (isCurrent) {
                    cta =
                      plan.tier === "starter"
                        ? { label: t("Your plan"), disabled: true }
                        : {
                            label: t("Manage plan"),
                            onClick: () => void handlePortal(),
                            disabled: isBusy || !canManageBilling,
                          };
                  } else if (plan.tier !== "starter" && !isDowngrade) {
                    cta = canManageBilling
                      ? {
                          label:
                            currentTier === "starter"
                              ? t("Start {days}-day free trial", {
                                  days: TRIAL_DAYS,
                                })
                              : t("Upgrade to {plan}", { plan: plan.name }),
                          onClick: () =>
                            currentTier === "starter"
                              ? void handleCheckout(plan.tier)
                              : void handlePortal(plan.tier),
                          disabled: isBusy,
                        }
                      : {
                          label: isRequested
                            ? t("Requested ✓")
                            : t("Ask your admin"),
                          onClick: () => void handleRequestUpgrade(plan.tier),
                          disabled: isBusy || isRequested,
                        };
                  }

                  return (
                    <section
                      key={plan.tier}
                      aria-label={`${plan.name} plan`}
                      className={cn(
                        "relative flex flex-col rounded-[24px] border px-6 pb-4 pt-6 transition-transform duration-[var(--motion-normal)]",
                        isFeatured
                          ? "border-accent/35 bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_srgb,var(--accent)_16%,transparent),transparent_70%),var(--card)] shadow-[0_30px_60px_-30px_color-mix(in_srgb,var(--accent)_45%,transparent),inset_0_1px_0_rgb(255_255_255/0.06)] md:-translate-y-3"
                          : "border-border bg-card"
                      )}
                    >
                      <span
                        className="flex h-3 items-center gap-1.5"
                        aria-hidden="true"
                      >
                        {Array.from({ length: plan.seats }, (_, index) => (
                          <span
                            key={index}
                            className={cn(
                              "size-[9px] rounded-full",
                              isFeatured
                                ? "bg-lavender"
                                : "bg-muted-foreground/55"
                            )}
                          />
                        ))}
                      </span>

                      <div className="mt-5 flex min-h-6 items-center justify-between gap-2">
                        <h3 className="text-eyebrow text-foreground">
                          {plan.name}
                        </h3>
                        {isCurrent ? (
                          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                            {t("Current")}
                          </span>
                        ) : plan.tier === "teams" ? (
                          <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-lavender">
                            {t("Most teams")}
                          </span>
                        ) : plan.tier === "businesses" ? (
                          <span className="text-xs text-muted-foreground">
                            {t("{count}-seat minimum", { count: plan.seats })}
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-3 flex items-baseline gap-1.5">
                        <span className="font-display text-[46px] leading-none tracking-[-0.04em] text-foreground">
                          {priceParts.amount}
                        </span>
                        {priceParts.cadence ? (
                          <span className="font-display text-[16px] font-light italic text-muted-foreground">
                            {priceParts.cadence}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-2 text-[12.5px] text-muted-foreground">
                        {priceParts.note}
                      </p>

                      {cta ? (
                        <button
                          type="button"
                          onClick={cta.onClick}
                          disabled={cta.disabled}
                          className={cn(
                            "mt-5 inline-flex h-11 w-full items-center justify-center rounded-full text-[14px] font-medium transition-[opacity,background-color,border-color] duration-[var(--motion-fast)] disabled:cursor-not-allowed",
                            isFeatured
                              ? "bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                              : "border border-border text-foreground hover:border-foreground/25 disabled:text-muted-foreground disabled:hover:border-border"
                          )}
                        >
                          {cta.label}
                        </button>
                      ) : (
                        <div className="mt-5 h-11" />
                      )}

                      <p
                        className={cn(
                          "text-eyebrow mt-6 border-b border-border pb-2.5 text-micro",
                          isFeatured && "text-lavender"
                        )}
                      >
                        {plan.featuresHeading}
                      </p>
                      <ul>
                        {plan.features.map((feature) => (
                          <li
                            key={feature}
                            className="border-b border-border py-2 text-small leading-5 text-foreground/85 last:border-b-0"
                          >
                            {feature}
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </>
          )}

          <footer className="mt-7 flex flex-col items-center gap-2 text-center">
            <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{t("Encrypted in transit and at rest")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("No bot joins your calls")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("Stripe handles billing")}</span>
            </p>
            {!canManageBilling ? (
              <p className="text-xs text-muted-foreground/80">
                {t(
                  "Only workspace admins can change the plan. Asking sends them a note."
                )}
              </p>
            ) : currentTier !== "starter" && !isPastDue ? (
              <button
                type="button"
                onClick={() => void handlePortal()}
                disabled={createPortal.isPending}
                className="text-xs font-medium text-muted-foreground underline-offset-[3px] hover:text-foreground hover:underline"
              >
                {t("Open billing portal")}
              </button>
            ) : null}
          </footer>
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
    <div className="mx-auto mt-8 flex max-w-[560px] flex-col items-center gap-5 rounded-[24px] border border-destructive/30 bg-destructive/[0.06] px-8 py-8 text-center">
      <p className="text-small leading-6 text-muted-foreground">
        {t(
          "Premium features stay locked until the workspace payment method is updated. It usually takes less than a minute in the Stripe billing portal."
        )}
      </p>
      {canManageBilling ? (
        <button
          type="button"
          disabled={isBusy}
          onClick={onUpdatePayment}
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {t("Update payment")}
        </button>
      ) : (
        <p className="text-small font-medium text-foreground">
          {t("Ask your workspace admin to update the payment method.")}
        </p>
      )}
    </div>
  );
}

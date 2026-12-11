import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect } from "react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import {
  comparePersonalTiers,
  getPersonalTierForGate,
  PLANS,
} from "@shared/lib/billing";
import type {
  PersonalBillingEntitlement,
  PersonalBillingTier,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { PAYWALL_EVENTS } from "@renderer/lib/analytics/events";
import { formatNumber, t } from "@renderer/lib/i18n";
import type { PaywallRequest } from "../lib/paywall-bus";
import {
  getPersonalPaywallHeadline,
  secondsToMinutesLeft,
} from "../lib/personal-plans";
import { usePersonalBillingActions } from "../hooks/use-personal-billing-actions";
import { PersonalPlanCards } from "./personal-plan-cards";
import { ObveeCreditPacks } from "./obvee-credit-packs";

interface PersonalPaywallModalProps {
  request: PaywallRequest;
  personal: PersonalBillingEntitlement;
  onClose: () => void;
}

/** The paywall for per-user plans (personal_v2). */
export function PersonalPaywallModal({
  request,
  personal,
  onClose,
}: PersonalPaywallModalProps) {
  const { refetch: refetchEntitlement } = useBillingEntitlement();
  const { checkout, buyCredits, openPortal, feedback, isBusy } =
    usePersonalBillingActions();
  const isPastDue =
    request.variant === "past_due" || personal.status === "past_due";
  const reason = isPastDue ? "PAST_DUE" : request.reason;
  const rawFeaturedTier: PersonalBillingTier | null =
    request.requiredPersonalTier &&
    comparePersonalTiers(request.requiredPersonalTier, personal.tier) > 0
      ? request.requiredPersonalTier
      : getPersonalTierForGate(reason, personal.tier);
  const featuredTier: PersonalBillingTier | null =
    rawFeaturedTier && !PLANS[rawFeaturedTier].isCustom
      ? rawFeaturedTier
      : null;
  const headline = getPersonalPaywallHeadline(
    reason,
    personal,
    featuredTier ?? undefined
  );
  const showCredits =
    reason === "OBVEE_MINUTES_EXHAUSTED" && PLANS[personal.tier].canBuyCredits;
  const creditMinutes = secondsToMinutesLeft(
    request.obvee?.creditSeconds ?? personal.obvee.creditSeconds
  );

  useEffect(() => {
    trackEvent(PAYWALL_EVENTS.SHOWN, {
      reason,
      requiredTier: featuredTier ?? undefined,
      source: request.source,
      currentTier: personal.tier,
      billingModel: personal.billingModel,
    });
    // Track once per open; the request object identifies this paywall instance.
  }, [request]);

  useEffect(() => {
    return window.collabute.billing.onSuccess(() => {
      void refetchEntitlement();
      onClose();
    });
  }, [onClose, refetchEntitlement]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) return;
      trackEvent(PAYWALL_EVENTS.DISMISSED, {
        reason,
        source: request.source,
      });
      onClose();
    },
    [onClose, reason, request.source]
  );

  const handleCheckout = (
    tier: PersonalBillingTier,
    options: { trial?: boolean }
  ) => {
    trackEvent(PAYWALL_EVENTS.CHECKOUT_CLICKED, {
      targetTier: tier,
      trial: options.trial === true,
      reason,
      source: request.source,
    });
    void checkout(tier, options);
  };

  const handlePortal = (tier?: PersonalBillingTier) => {
    trackEvent(PAYWALL_EVENTS.PORTAL_CLICKED, {
      targetTier: tier,
      reason,
      source: request.source,
    });
    void openPortal(tier);
  };

  const handleBuyCredits = (packs: number) => {
    trackEvent(PAYWALL_EVENTS.CHECKOUT_CLICKED, {
      credits: packs,
      reason,
      source: request.source,
    });
    void buyCredits(packs);
  };

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[28px] border-border bg-background px-6 pb-6 pt-8 sm:max-w-[1040px] sm:px-10 [&>button]:hidden"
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
            <DialogDescription className="mx-auto mt-4 max-w-[520px] text-[14px] leading-6 text-muted-foreground">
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
            <div className="mx-auto mt-8 flex max-w-[560px] flex-col items-center gap-5 rounded-[24px] border border-destructive/30 bg-destructive/[0.06] px-8 py-8 text-center">
              <p className="text-small leading-6 text-muted-foreground">
                {t(
                  "It usually takes less than a minute in the Stripe billing portal."
                )}
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handlePortal()}
                className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {t("Update payment")}
              </button>
            </div>
          ) : (
            <>
              {showCredits ? (
                <div className="mx-auto mt-7 flex max-w-[560px] flex-col items-center gap-3 rounded-[24px] border border-border bg-card px-6 py-5 text-center">
                  <p className="text-small font-medium text-foreground">
                    {t("Buy Obvee minutes")}
                  </p>
                  <ObveeCreditPacks
                    isBusy={isBusy}
                    onBuy={handleBuyCredits}
                    className="justify-center"
                  />
                  <p className="text-xs text-muted-foreground">
                    {creditMinutes > 0
                      ? t(
                          "{minutes} credit minutes left. Credits are used after your monthly minutes and never expire.",
                          { minutes: formatNumber(creditMinutes) }
                        )
                      : t(
                          "Credits are used after your monthly minutes and never expire."
                        )}
                  </p>
                </div>
              ) : null}

              <PersonalPlanCards
                className="mt-7"
                personal={personal}
                featuredTier={featuredTier}
                isBusy={isBusy}
                onCheckout={handleCheckout}
                onPortal={handlePortal}
              />
            </>
          )}

          <footer className="mt-7 flex flex-col items-center gap-2 text-center">
            <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{t("Flow dictation is free on every plan")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("Cancel any time")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("Stripe handles billing")}</span>
            </p>
            {personal.tier !== "free" && !isPastDue ? (
              <button
                type="button"
                onClick={() => handlePortal()}
                disabled={isBusy}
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

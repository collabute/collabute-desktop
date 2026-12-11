import {
  ENTERPRISE_CONTACT_URL,
  PERSONAL_TIERS,
  PLANS,
} from "@shared/lib/billing";
import type {
  PersonalBillingEntitlement,
  PersonalBillingTier,
} from "@shared/types";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import {
  formatTrialOffer,
  formatUsd,
  getPersonalPlanAction,
  getPersonalPlanFeatures,
  getPersonalPlanName,
} from "../lib/personal-plans";

interface PersonalPlanCardsProps {
  personal: PersonalBillingEntitlement;
  /** The card that gets the lift, e.g. the plan a gate needs. */
  featuredTier?: PersonalBillingTier | null;
  isBusy: boolean;
  onCheckout: (tier: PersonalBillingTier, options: { trial?: boolean }) => void;
  onPortal: (tier?: PersonalBillingTier) => void;
  onContactEnterprise?: () => void;
  className?: string;
}

/** Free, Pro and Enterprise side by side. Flat monthly prices, no seats. */
export function PersonalPlanCards({
  personal,
  featuredTier,
  isBusy,
  onCheckout,
  onPortal,
  onContactEnterprise,
  className,
}: PersonalPlanCardsProps) {
  const trialOffer = formatTrialOffer(personal.trial);
  const handleContactEnterprise = () => {
    if (onContactEnterprise) {
      onContactEnterprise();
      return;
    }
    void window.collabute.shell.openExternal(ENTERPRISE_CONTACT_URL);
  };

  return (
    <div className={cn("@container", className)}>
      <div className="grid grid-cols-1 items-stretch gap-3 @[640px]:grid-cols-3">
        {PERSONAL_TIERS.map((tier) => {
        const plan = PLANS[tier];
        const name = getPersonalPlanName(tier);
        const action = getPersonalPlanAction(personal, tier);
        const isCurrent = action.kind === "current";
        const isFeatured = tier === featuredTier && !isCurrent;

        let primary: {
          label: string;
          onClick?: () => void;
          disabled?: boolean;
        } | null = null;
        let secondary: { label: string; onClick: () => void } | null = null;

        switch (action.kind) {
          case "current":
            primary =
              tier === "free"
                ? { label: t("Your plan"), disabled: true }
                : {
                    label: t("Manage plan"),
                    onClick: () => onPortal(),
                    disabled: isBusy,
                  };
            break;
          case "trial":
            primary = {
              label: t("Try for {offer}", { offer: trialOffer }),
              onClick: () => onCheckout(tier, { trial: true }),
              disabled: isBusy,
            };
            secondary = {
              label: t("Or subscribe now"),
              onClick: () => onCheckout(tier, {}),
            };
            break;
          case "subscribe":
            primary = {
              label: t("Choose {plan}", { plan: name }),
              onClick: () => onCheckout(tier, {}),
              disabled: isBusy,
            };
            break;
          case "change":
            primary = {
              label:
                action.direction === "upgrade"
                  ? t("Upgrade to {plan}", { plan: name })
                  : t("Switch to {plan}", { plan: name }),
              onClick: () => onPortal(tier),
              disabled: isBusy,
            };
            break;
          case "contact":
            primary = {
              label: t("Contact us"),
              onClick: handleContactEnterprise,
              disabled: isBusy,
            };
            break;
          default:
            primary = null;
        }

        return (
          <section
            key={tier}
            aria-label={t("{plan} plan", { plan: name })}
            className={cn(
              "relative flex h-full flex-col rounded-[20px] border px-5 pb-4 pt-5",
              isFeatured
                ? "border-accent/35 bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_srgb,var(--accent)_16%,transparent),transparent_70%),var(--card)] shadow-[0_24px_48px_-28px_color-mix(in_srgb,var(--accent)_45%,transparent)]"
                : "border-border bg-card"
            )}
          >
            <div className="flex min-h-6 items-center justify-between gap-2">
              <h3 className="text-eyebrow text-foreground">{name}</h3>
              {isCurrent ? (
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {personal.trial.active ? t("Trial") : t("Current")}
                </span>
              ) : null}
            </div>

            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="font-display text-[38px] leading-none tracking-[-0.04em] text-foreground">
                {plan.monthlyPriceUsd === null
                  ? t("Custom")
                  : formatUsd(plan.monthlyPriceUsd)}
              </span>
              {plan.monthlyPriceUsd !== null && plan.monthlyPriceUsd > 0 ? (
                <span className="font-display text-[15px] font-light italic text-muted-foreground">
                  {t("/month")}
                </span>
              ) : null}
            </p>

            {primary ? (
              <button
                type="button"
                onClick={primary.onClick}
                disabled={primary.disabled}
                className={cn(
                  "mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-full px-3 py-2 text-center text-[13.5px] font-medium leading-tight transition-[opacity,background-color,border-color] duration-[var(--motion-fast)] disabled:cursor-not-allowed",
                  isFeatured || action.kind === "trial"
                    ? "bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    : "border border-border text-foreground hover:border-foreground/25 disabled:text-muted-foreground disabled:hover:border-border"
                )}
              >
                {primary.label}
              </button>
            ) : (
              <div className="mt-4 h-10" />
            )}
            {secondary ? (
              <button
                type="button"
                onClick={secondary.onClick}
                disabled={isBusy}
                className="mt-2 text-xs font-medium text-muted-foreground underline-offset-[3px] hover:text-foreground hover:underline disabled:opacity-50"
              >
                {secondary.label}
              </button>
            ) : null}

            <ul className="mt-4 border-t border-border">
              {getPersonalPlanFeatures(tier).map((feature) => (
                <li
                  key={feature.text}
                  className={cn(
                    "border-b border-border py-2 text-small leading-5 last:border-b-0",
                    feature.missing
                      ? "text-muted-foreground/70"
                      : "text-foreground/85"
                  )}
                >
                  {feature.text}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      </div>
    </div>
  );
}

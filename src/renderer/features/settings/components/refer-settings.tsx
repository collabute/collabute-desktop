import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  Copy01Icon,
  Link02Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import {
  useReferralInfo,
  useReferralHistory,
  useCreditBalance,
} from "@renderer/features/settings/hooks/use-referral-queries";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { REFERRAL_EVENTS } from "@renderer/lib/analytics/events";
import type { ReferralHistoryItem } from "@shared/types";
import { SettingsRow, SettingsSection } from "./settings-ui";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusBadgeProps(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "ONBOARDED":
      return {
        label: t("Signed up"),
        className: "bg-lavender/15 text-lavender",
      };
    case "CONVERTED":
      return {
        label: t("Paying"),
        className: "bg-[var(--tone-mint)]/15 text-[var(--tone-mint)]",
      };
    case "EXPIRED":
      return {
        label: t("Expired"),
        className: "bg-foreground/[0.06] text-muted-foreground",
      };
    default:
      return {
        label: t("Pending"),
        className: "bg-foreground/[0.06] text-muted-foreground",
      };
  }
}

function ReferralAvatar({
  name,
  email,
}: {
  name: string | null;
  email: string | null;
}) {
  const display = name ?? email ?? "?";
  const initials = display
    .split(/[\s@]/)
    .filter(Boolean)
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] text-meta font-medium text-foreground">
      {initials}
    </div>
  );
}

function SkeletonLine({ className }: { className?: string }) {
  return (
    <div className={cn("h-4 animate-pulse rounded bg-muted", className)} />
  );
}

function ReferralLinkSection() {
  const { data, isLoading } = useReferralInfo();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const handleCopy = useCallback(async () => {
    if (!data?.referralUrl) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(data.referralUrl);
      setCopied(true);
      trackEvent(REFERRAL_EVENTS.LINK_COPIED, {});
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("[ReferralSettings] Failed to copy referral link:", error);
      setCopyError(
        t("Couldn’t copy the link. Select it and copy it yourself.")
      );
    }
  }, [data?.referralUrl]);

  return (
    <SettingsSection
      label={t("Your link")}
      description={t(
        "When someone signs up with it and starts using Collabute, you both get $10 in credits."
      )}
    >
      <SettingsRow
        title={
          isLoading ? (
            <SkeletonLine className="h-5 w-64" />
          ) : (
            <span className="flex min-w-0 items-center gap-3">
              <HugeiconsIcon
                icon={Link02Icon}
                className="size-4 shrink-0 text-lavender"
              />
              <span className="truncate font-mono text-small select-all">
                {data?.referralUrl ?? "—"}
              </span>
            </span>
          )
        }
        control={
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            disabled={!data?.referralUrl}
            className="gap-1.5 rounded-full"
          >
            <HugeiconsIcon
              icon={copied ? CheckmarkCircle01Icon : Copy01Icon}
              className={cn("size-3.5", copied && "text-[var(--tone-mint)]")}
            />
            {copied ? t("Copied") : t("Copy")}
          </Button>
        }
      >
        {copyError ? (
          <InlineNotice tone="error" className="mt-3">
            {copyError}
          </InlineNotice>
        ) : null}
      </SettingsRow>
    </SettingsSection>
  );
}

function CreditsSection() {
  const { data: balance, isLoading: isBalanceLoading } = useCreditBalance();
  const { data: info, isLoading: isInfoLoading } = useReferralInfo();

  useEffect(() => {
    if (balance) {
      trackEvent(REFERRAL_EVENTS.CREDITS_VIEWED, {});
    }
  }, [balance]);

  const stats = [
    { label: t("Referrals"), value: info?.stats.totalReferrals ?? 0 },
    { label: t("Signed up"), value: info?.stats.completedOnboarding ?? 0 },
    {
      label: t("Earned"),
      value: formatCents(info?.stats.totalCreditsEarnedCents ?? 0),
    },
  ];

  return (
    <SettingsSection label={t("Credits")}>
      <div className="px-5 py-5">
        {isBalanceLoading ? (
          <div className="space-y-2">
            <SkeletonLine className="h-9 w-28" />
            <SkeletonLine className="h-3 w-40" />
          </div>
        ) : (
          <>
            <div className="font-display text-[40px] leading-none tracking-[-0.02em] text-foreground">
              {balance?.balanceFormatted ?? "$0.00"}
            </div>
            <div className="mt-2 text-small text-muted-foreground">
              {t("{amount} earned in total", {
                amount: balance?.lifetimeEarnedFormatted ?? "$0.00",
              })}
            </div>
          </>
        )}
      </div>
      <div className="grid grid-cols-3 divide-x divide-border">
        {stats.map((stat) => (
          <div key={stat.label} className="px-5 py-4">
            {isInfoLoading ? (
              <SkeletonLine className="h-6 w-10" />
            ) : (
              <div className="font-display text-[24px] leading-none text-foreground">
                {stat.value}
              </div>
            )}
            <div className="mt-1.5 text-meta text-muted-foreground">
              {stat.label}
            </div>
          </div>
        ))}
      </div>
    </SettingsSection>
  );
}

function ReferralHistorySection() {
  const { data, isLoading } = useReferralHistory();

  useEffect(() => {
    if (data) {
      trackEvent(REFERRAL_EVENTS.HISTORY_VIEWED, {});
    }
  }, [data]);

  const items: ReferralHistoryItem[] = Array.isArray(data) ? data : [];

  return (
    <SettingsSection label={t("People you referred")}>
      {isLoading ? (
        Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-4">
            <div className="size-9 shrink-0 animate-pulse rounded-full bg-muted" />
            <div className="flex flex-1 flex-col gap-1.5">
              <SkeletonLine className="w-32" />
              <SkeletonLine className="h-3 w-24" />
            </div>
          </div>
        ))
      ) : items.length === 0 ? (
        <SettingsRow
          title={t("No one yet")}
          description={t(
            "Share your link. People who sign up with it show here."
          )}
        />
      ) : (
        items.map((item) => {
          const badge = statusBadgeProps(item.status);
          return (
            <SettingsRow
              key={item.id}
              title={
                <span className="flex items-center gap-3">
                  <ReferralAvatar
                    name={item.referredUserName}
                    email={item.referredUserEmail}
                  />
                  <span className="min-w-0">
                    <span className="block truncate">
                      {item.referredUserName ??
                        item.referredUserEmail ??
                        "Unknown"}
                    </span>
                    <span className="block text-small text-muted-foreground">
                      {formatDate(item.createdAt)}
                      {item.referredOrganizationName
                        ? ` · ${item.referredOrganizationName}`
                        : ""}
                    </span>
                  </span>
                </span>
              }
              control={
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-meta",
                    badge.className
                  )}
                >
                  {badge.label}
                </span>
              }
            />
          );
        })
      )}
    </SettingsSection>
  );
}

export function ReferSettings() {
  useEffect(() => {
    trackEvent(REFERRAL_EVENTS.TAB_VIEWED, {});
  }, []);

  return (
    <div className="space-y-10">
      <ReferralLinkSection />
      <CreditsSection />
      <ReferralHistorySection />
    </div>
  );
}

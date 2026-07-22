import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  Copy01Icon,
  Link01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Badge } from "@renderer/components/ui/badge";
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

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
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
        label: "Signed up",
        className: "bg-primary/15 text-primary border-0",
      };
    case "CONVERTED":
      return {
        label: "Paying",
        className: "bg-success/15 text-success border-0",
      };
    case "EXPIRED":
      return {
        label: "Expired",
        className: "bg-muted text-muted-foreground border-0",
      };
    default:
      return {
        label: "Pending",
        className: "bg-muted text-muted-foreground border-0",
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
    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-foreground shrink-0">
      {initials}
    </div>
  );
}

function SkeletonLine({ className }: { className?: string }) {
  return (
    <div className={cn("h-4 bg-muted rounded animate-pulse", className)} />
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
        "Couldn't copy the referral link. Select it and copy manually."
      );
    }
  }, [data?.referralUrl]);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-label">Your referral link</h3>
      <p className="text-xs text-muted-foreground">
        Share your link. When someone signs up and starts using Collabute, you
        both earn $10 in credits.
      </p>
      {isLoading ? (
        <SkeletonLine className="h-12 w-full" />
      ) : (
        <Card className="border-border py-0">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <HugeiconsIcon
                  icon={Link01Icon}
                  className="h-4 w-4 text-primary"
                />
              </div>
              <span className="text-sm font-medium text-foreground truncate select-all">
                {data?.referralUrl ?? "—"}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              disabled={!data?.referralUrl}
              className="gap-1.5 shrink-0"
            >
              {copied ? (
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  className="h-3.5 w-3.5 text-success"
                />
              ) : (
                <HugeiconsIcon icon={Copy01Icon} className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
          </CardContent>
        </Card>
      )}
      {copyError ? <InlineNotice tone="error">{copyError}</InlineNotice> : null}
    </section>
  );
}

function CreditBalanceSection() {
  const { data, isLoading } = useCreditBalance();

  useEffect(() => {
    if (data) {
      trackEvent(REFERRAL_EVENTS.CREDITS_VIEWED, {});
    }
  }, [data]);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-label">Credits</h3>
      <Card className="border-border py-0">
        <CardContent className="p-4">
          {isLoading ? (
            <div className="flex flex-col gap-2">
              <SkeletonLine className="h-7 w-24" />
              <SkeletonLine className="h-3 w-40" />
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <span className="text-2xl font-semibold text-foreground">
                {data?.balanceFormatted ?? "$0.00"}
              </span>
              <span className="text-xs text-muted-foreground">
                Lifetime earned: {data?.lifetimeEarnedFormatted ?? "$0.00"}
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function ReferralStatsRow() {
  const { data, isLoading } = useReferralInfo();

  const stats = [
    { label: "Total referrals", value: data?.stats.totalReferrals ?? 0 },
    { label: "Completed", value: data?.stats.completedOnboarding ?? 0 },
    {
      label: "Credits earned",
      value: formatCents(data?.stats.totalCreditsEarnedCents ?? 0),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <Card className="border-border py-0">
        <CardContent className="p-4">
          {isLoading ? (
            <div className="flex gap-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <SkeletonLine className="h-5 w-10" />
                  <SkeletonLine className="h-3 w-20" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex gap-6">
              {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    {stat.value}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {stat.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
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
    <section className="flex flex-col gap-3">
      <h3 className="text-label">Referral history</h3>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
              <div className="w-8 h-8 rounded-full bg-muted animate-pulse shrink-0" />
              <div className="flex-1 flex flex-col gap-1.5">
                <SkeletonLine className="h-4 w-32" />
                <SkeletonLine className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No referrals yet. Share your link to start earning credits.
        </p>
      ) : (
        <div className="space-y-1">
          {items.map((item) => {
            const badge = statusBadgeProps(item.status);
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60"
              >
                <ReferralAvatar
                  name={item.referredUserName}
                  email={item.referredUserEmail}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {item.referredUserName ??
                      item.referredUserEmail ??
                      "Unknown"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(item.createdAt)}
                    {item.referredOrganizationName &&
                      ` · ${item.referredOrganizationName}`}
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className={cn("gap-1", badge.className)}
                >
                  {badge.label}
                </Badge>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ReferSettings() {
  useEffect(() => {
    trackEvent(REFERRAL_EVENTS.TAB_VIEWED, {});
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <ReferralLinkSection />
      <CreditBalanceSection />
      <ReferralStatsRow />
      <ReferralHistorySection />
    </div>
  );
}

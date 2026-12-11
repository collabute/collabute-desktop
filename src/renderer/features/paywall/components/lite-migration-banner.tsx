import { useEffect, useState } from "react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import { t } from "@renderer/lib/i18n";
import type {
  BillingEntitlement,
  PersonalBillingEntitlement,
} from "@shared/types";
import { formatMonthlyPrice } from "../lib/personal-plans";

export const LITE_MIGRATION_DISMISSED_KEY =
  "collabute:lite-migration-banner-dismissed-at";

export function getLiteMigrationDismissedKey(userId?: string | null): string {
  return userId
    ? `${LITE_MIGRATION_DISMISSED_KEY}:${userId}`
    : LITE_MIGRATION_DISMISSED_KEY;
}

export function readDismissedLiteMigrationAt(
  userId?: string | null,
  storage: Pick<Storage, "getItem"> | null | undefined =
    typeof window !== "undefined" ? window.localStorage : null
): string | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(getLiteMigrationDismissedKey(userId));
    return value ? value : null;
  } catch {
    return null;
  }
}

export function writeDismissedLiteMigrationAt(
  timestamp: string,
  userId?: string | null,
  storage: Pick<Storage, "setItem"> | null | undefined =
    typeof window !== "undefined" ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(getLiteMigrationDismissedKey(userId), timestamp);
  } catch {
    // Ignore storage write failures (e.g. restricted environments).
  }
}

export function shouldShowLiteMigrationBanner(
  personal: PersonalBillingEntitlement | null | undefined,
  dismissedAt: string | null
): boolean {
  if (!personal) return false;
  if (personal.tier !== "free") return false;
  const migratedAt = personal.liteMigratedAt;
  if (!migratedAt) return false;
  return dismissedAt !== migratedAt;
}

interface LiteMigrationBannerProps {
  userId?: string | null;
  entitlement?: BillingEntitlement | null;
  hidden?: boolean;
  onResubscribe: () => void;
}

/**
 * App-wide dismissible notice for users migrated from the retired Lite plan
 * to Free. Dismissals are scoped by user ID and keyed to `liteMigratedAt`.
 */
export function LiteMigrationBanner({
  userId,
  entitlement,
  hidden = false,
  onResubscribe,
}: LiteMigrationBannerProps) {
  const { data: queryEntitlement } = useBillingEntitlement();
  const [dismissedAt, setDismissedAt] = useState<string | null>(() =>
    readDismissedLiteMigrationAt(userId)
  );

  useEffect(() => {
    setDismissedAt(readDismissedLiteMigrationAt(userId));
  }, [userId]);

  const personal = queryEntitlement?.personal ?? entitlement?.personal ?? null;
  if (hidden || !shouldShowLiteMigrationBanner(personal, dismissedAt)) {
    return null;
  }

  const migratedAt = personal!.liteMigratedAt!;

  const handleDismiss = () => {
    writeDismissedLiteMigrationAt(migratedAt, userId);
    setDismissedAt(migratedAt);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-border bg-background px-3 py-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-[radial-gradient(120%_100%_at_0%_0%,color-mix(in_srgb,var(--accent)_12%,transparent),transparent_70%),var(--card)] px-3.5 py-2 text-xs">
        <p className="min-w-0 flex-1 leading-relaxed text-foreground">
          {t(
            "Your Lite plan was retired and your account moved to Free (Flow stays free and unlimited). Resubscribe to Pro ({price}) for unlimited meetings and Obvee.",
            { price: formatMonthlyPrice("pro") }
          )}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            onClick={onResubscribe}
            className="rounded-full px-3"
          >
            {t("Resubscribe to Pro")}
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t("Dismiss")}
            title={t("Dismiss")}
            className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

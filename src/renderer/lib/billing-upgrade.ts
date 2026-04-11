import {
  isBillingEntitlementUnavailable,
  isBillingTierSufficient,
} from "../../shared/lib/billing";
import type { BillingEntitlement, BillingTier } from "../../shared/types";

type BillingEntitlementRefetchResult = {
  data?: BillingEntitlement;
};

type RefetchBillingEntitlement = () => Promise<BillingEntitlementRefetchResult>;

const DEFAULT_ATTEMPTS = 8;
const DEFAULT_DELAY_MS = 1500;

function sleep(delayMs: number) {
  return new Promise<void>((resolve) => {
    globalThis.setTimeout(resolve, delayMs);
  });
}

async function pollBillingEntitlement(
  refetchEntitlement: RefetchBillingEntitlement,
  predicate: (entitlement: BillingEntitlement) => boolean,
  attempts = DEFAULT_ATTEMPTS,
  delayMs = DEFAULT_DELAY_MS
): Promise<BillingEntitlement | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const latestEntitlement = (await refetchEntitlement()).data;
    if (latestEntitlement && predicate(latestEntitlement)) {
      return latestEntitlement;
    }

    if (attempt < attempts - 1) {
      await sleep(delayMs);
    }
  }

  return null;
}

export function waitForBillingTier(
  refetchEntitlement: RefetchBillingEntitlement,
  requiredTier: BillingTier
) {
  return pollBillingEntitlement(refetchEntitlement, (entitlement) =>
    isBillingTierSufficient(entitlement.currentTier, requiredTier)
  );
}

export function waitForBillingUpgradeClear(
  refetchEntitlement: RefetchBillingEntitlement
) {
  return pollBillingEntitlement(
    refetchEntitlement,
    (entitlement) =>
      !isBillingEntitlementUnavailable(entitlement) &&
      entitlement.requiresPlanUpgrade === false
  );
}

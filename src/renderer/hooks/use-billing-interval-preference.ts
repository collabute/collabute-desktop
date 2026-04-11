import { useCallback, useEffect, useState } from "react";
import type { BillingInterval } from "../../shared/types";

const STORAGE_KEY = "collabute.billing_interval_preference";

function readStoredBillingInterval(
  fallback: BillingInterval = "monthly"
): BillingInterval {
  if (typeof window === "undefined") {
    return fallback;
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "annual" || stored === "monthly" ? stored : fallback;
}

function hasStoredBillingInterval(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "annual" || stored === "monthly";
}

function writeStoredBillingInterval(interval: BillingInterval) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, interval);
}

export function getPreferredBillingInterval(
  fallback: BillingInterval = "monthly"
): BillingInterval {
  return readStoredBillingInterval(fallback);
}

export function useBillingIntervalPreference(
  currentInterval?: BillingInterval
) {
  const [billingInterval, setBillingIntervalState] = useState<BillingInterval>(
    () => readStoredBillingInterval(currentInterval ?? "monthly")
  );

  useEffect(() => {
    if (!currentInterval || hasStoredBillingInterval()) {
      return;
    }

    setBillingIntervalState(currentInterval);
    writeStoredBillingInterval(currentInterval);
  }, [currentInterval]);

  const setBillingInterval = useCallback((nextInterval: BillingInterval) => {
    setBillingIntervalState(nextInterval);
    writeStoredBillingInterval(nextInterval);
  }, []);

  return [billingInterval, setBillingInterval] as const;
}

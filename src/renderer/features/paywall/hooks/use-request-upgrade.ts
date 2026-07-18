import { useMutation } from "@tanstack/react-query";
import type { BillingTier } from "@shared/types";

export function useRequestUpgrade() {
  return useMutation({
    mutationFn: (options: { targetTier: BillingTier; feature?: string }) =>
      window.collabute.billing.requestUpgrade(options),
  });
}

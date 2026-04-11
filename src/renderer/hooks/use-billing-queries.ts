import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  BillingStatus,
  BillingEntitlement,
  BillingInterval,
  BillingTier,
} from "../../shared/types";

const FIVE_MINUTES = 5 * 60 * 1000;

export const billingKeys = {
  all: ["billing"] as const,
  status: () => [...billingKeys.all, "status"] as const,
  entitlement: () => [...billingKeys.all, "entitlement"] as const,
};

export function useBillingStatus() {
  return useQuery({
    queryKey: billingKeys.status(),
    queryFn: (): Promise<BillingStatus> => window.collabute.billing.getStatus(),
    staleTime: FIVE_MINUTES,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: "always", // Fresh data when opening Billing tab (e.g. after webhook/checkout)
  });
}

export function useBillingEntitlement() {
  return useQuery({
    queryKey: billingKeys.entitlement(),
    queryFn: (): Promise<BillingEntitlement> =>
      window.collabute.billing.getEntitlement(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useCreateCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (options?: {
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }) =>
      window.collabute.billing.createCheckout(options),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useCreatePortal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (options?: {
      returnUrl?: string;
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }) =>
      window.collabute.billing.createPortal(options),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

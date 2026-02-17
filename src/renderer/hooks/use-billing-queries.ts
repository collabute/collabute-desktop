import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { BillingStatus } from "../../shared/types";

const FIVE_MINUTES = 5 * 60 * 1000;

export const billingKeys = {
  all: ["billing"] as const,
  status: () => [...billingKeys.all, "status"] as const,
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

export function useCreateCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.billing.createCheckout(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
    },
  });
}

export function useCreatePortal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (options?: { returnUrl?: string }) =>
      window.collabute.billing.createPortal(options),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
    },
  });
}

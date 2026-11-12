import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const TEN_MINUTES = 10 * 60 * 1000;

export const referralKeys = {
  all: ["referral"] as const,
  info: () => [...referralKeys.all, "info"] as const,
  history: () => [...referralKeys.all, "history"] as const,
  creditBalance: () => [...referralKeys.all, "credit-balance"] as const,
  creditTransactions: () =>
    [...referralKeys.all, "credit-transactions"] as const,
  gift: () => [...referralKeys.all, "gift"] as const,
};

/** Unseen referral gifts, and progress toward 2,000 words for a referred person. */
export function useReferralGift() {
  return useQuery({
    queryKey: referralKeys.gift(),
    queryFn: () => window.collabute.referral.getGift(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useMarkReferralGiftSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => window.collabute.referral.markGiftSeen(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: referralKeys.gift() }),
  });
}

export function useReferralInfo() {
  return useQuery({
    queryKey: referralKeys.info(),
    queryFn: () => window.collabute.referral.getInfo(),
    staleTime: TEN_MINUTES,
    gcTime: 30 * 60 * 1000,
  });
}

export function useReferralHistory() {
  return useQuery({
    queryKey: referralKeys.history(),
    queryFn: () => window.collabute.referral.getHistory(),
    staleTime: TEN_MINUTES,
    gcTime: 30 * 60 * 1000,
  });
}

export function useCreditBalance() {
  return useQuery({
    queryKey: referralKeys.creditBalance(),
    queryFn: () => window.collabute.referral.getCreditBalance(),
    staleTime: TEN_MINUTES,
    gcTime: 30 * 60 * 1000,
  });
}

export function useCreditTransactions() {
  return useQuery({
    queryKey: referralKeys.creditTransactions(),
    queryFn: () => window.collabute.referral.getCreditTransactions(),
    staleTime: TEN_MINUTES,
    gcTime: 30 * 60 * 1000,
  });
}

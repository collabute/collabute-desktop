import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { t } from "@renderer/lib/i18n";
import { billingKeys } from "./use-billing-queries";

const THIRTY_MINUTES = 30 * 60 * 1000;

export const teamKeys = {
  all: ["team"] as const,
  members: () => [...teamKeys.all, "members"] as const,
  invitations: () => [...teamKeys.all, "invitations"] as const,
};

export function useTeamMembers(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: teamKeys.members(),
    queryFn: () => window.collabute.team.listMembers(),
    enabled: options?.enabled ?? true,
    staleTime: THIRTY_MINUTES,
    gcTime: 60 * 60 * 1000, // 1 hour — team rarely changes
  });
}

export function useTeamInvitations(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: teamKeys.invitations(),
    queryFn: () => window.collabute.team.listInvitations(),
    enabled: options?.enabled ?? true,
    staleTime: THIRTY_MINUTES,
    gcTime: 60 * 60 * 1000,
  });
}

export function useSendInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (email: string) => window.collabute.team.sendInvitation(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.invitations() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invitationId: string) => {
      const result = await window.collabute.team.revokeInvitation(invitationId);
      if (!result.success) {
        throw new Error(result.error ?? t("Failed to remove invitation"));
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.invitations() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useApproveInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      window.collabute.team.approveInvitation(invitationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.invitations() });
      queryClient.invalidateQueries({ queryKey: teamKeys.members() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useRejectInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      window.collabute.team.rejectInvitation(invitationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.invitations() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useUpdateMemberRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: string }) =>
      window.collabute.team.updateMemberRole(memberId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.members() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

export function useRemoveMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (memberId: string) =>
      window.collabute.team.removeMember(memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamKeys.members() });
      queryClient.invalidateQueries({ queryKey: teamKeys.invitations() });
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
      queryClient.invalidateQueries({ queryKey: billingKeys.entitlement() });
    },
  });
}

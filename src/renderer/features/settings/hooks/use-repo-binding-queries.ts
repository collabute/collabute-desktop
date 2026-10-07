import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpsertRepoBindingInput } from "@shared/types";
import { implementationKeys } from "@renderer/features/implementations/hooks/use-implementation-queries";

export const repoBindingKeys = {
  all: ["repo-bindings"] as const,
  list: () => [...repoBindingKeys.all, "list"] as const,
};

export function useRepoBindings(enabled = true) {
  return useQuery({
    queryKey: repoBindingKeys.list(),
    queryFn: () => window.collabute.repoBindings.list(),
    enabled,
    staleTime: 30 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useCreateRepoBinding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertRepoBindingInput) =>
      window.collabute.repoBindings.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: repoBindingKeys.all });
      queryClient.invalidateQueries({ queryKey: implementationKeys.all });
    },
  });
}

export function useUpdateRepoBinding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; body: UpsertRepoBindingInput }) =>
      window.collabute.repoBindings.update(input.id, input.body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: repoBindingKeys.all });
      queryClient.invalidateQueries({ queryKey: implementationKeys.all });
    },
  });
}

export function useDeleteRepoBinding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => window.collabute.repoBindings.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: repoBindingKeys.all });
      queryClient.invalidateQueries({ queryKey: implementationKeys.all });
    },
  });
}

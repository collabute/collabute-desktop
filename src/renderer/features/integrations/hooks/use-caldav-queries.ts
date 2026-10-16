import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CaldavAccount,
  CaldavAccountResult,
  CaldavCalendarChange,
  CaldavConnectInput,
  CaldavDisconnectResult,
  CaldavError,
} from "@shared/types";
import { calendarKeys } from "@renderer/hooks/query-keys";
import { integrationsStatusKeys } from "./use-integrations-status";

export const caldavKeys = {
  all: ["caldav"] as const,
  accounts: () => [...caldavKeys.all, "accounts"] as const,
};

/** Thrown by the queries below so react-query keeps the typed error code. */
export class CaldavRequestError extends Error {
  readonly code: CaldavError["code"];

  constructor(error: CaldavError) {
    super(error.message);
    this.name = "CaldavRequestError";
    this.code = error.code;
  }
}

export function useCaldavAccounts(enabled = true) {
  return useQuery({
    queryKey: caldavKeys.accounts(),
    queryFn: async (): Promise<CaldavAccount[]> => {
      const result = await window.collabute.caldav.listAccounts();
      if (!result.success) throw new CaldavRequestError(result.error);
      return result.accounts;
    },
    enabled,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
}

function useCaldavInvalidation() {
  const queryClient = useQueryClient();
  return (account?: CaldavAccount) => {
    if (account) {
      queryClient.setQueryData<CaldavAccount[]>(
        caldavKeys.accounts(),
        (current) => {
          if (!current) return [account];
          const exists = current.some((entry) => entry.id === account.id);
          return exists
            ? current.map((entry) => (entry.id === account.id ? account : entry))
            : [...current, account];
        }
      );
    }
    void queryClient.invalidateQueries({ queryKey: caldavKeys.all });
    void queryClient.invalidateQueries({
      queryKey: integrationsStatusKeys.snapshot(),
    });
    void queryClient.invalidateQueries({ queryKey: calendarKeys.all });
  };
}

/**
 * Mutations that carry a password never pause offline (a paused mutation is
 * what the persisted query cache would write to disk) and leave the mutation
 * cache as soon as they settle, so the password lives only for the request.
 */
const PASSWORD_MUTATION_OPTIONS = {
  networkMode: "always",
  gcTime: 0,
  retry: false,
} as const;

/**
 * Results come back typed instead of thrown so the dialogs can map
 * `error.code` to inline copy under the right field.
 */
export function useConnectCaldav() {
  const invalidate = useCaldavInvalidation();
  return useMutation({
    ...PASSWORD_MUTATION_OPTIONS,
    mutationFn: (input: CaldavConnectInput): Promise<CaldavAccountResult> =>
      window.collabute.caldav.connect(input),
    onSuccess: (result) => {
      if (result.success) invalidate(result.account);
    },
  });
}

export function useReauthCaldav() {
  const invalidate = useCaldavInvalidation();
  return useMutation({
    ...PASSWORD_MUTATION_OPTIONS,
    mutationFn: (input: {
      accountId: string;
      password: string;
    }): Promise<CaldavAccountResult> =>
      window.collabute.caldav.reauth(input.accountId, input.password),
    onSuccess: (result) => {
      if (result.success) invalidate(result.account);
    },
  });
}

export function useUpdateCaldavCalendars() {
  const invalidate = useCaldavInvalidation();
  return useMutation({
    mutationFn: (input: {
      accountId: string;
      changes: CaldavCalendarChange[];
    }): Promise<CaldavAccountResult> =>
      window.collabute.caldav.updateCalendars(input.accountId, input.changes),
    onSuccess: (result) => {
      if (result.success) invalidate(result.account);
    },
  });
}

export function useDisconnectCaldav() {
  const queryClient = useQueryClient();
  const invalidate = useCaldavInvalidation();
  return useMutation({
    mutationFn: (accountId: string): Promise<CaldavDisconnectResult> =>
      window.collabute.caldav.disconnect(accountId),
    onSuccess: (result, accountId) => {
      if (!result.success) return;
      queryClient.setQueryData<CaldavAccount[]>(
        caldavKeys.accounts(),
        (current) => current?.filter((account) => account.id !== accountId)
      );
      invalidate();
    },
  });
}

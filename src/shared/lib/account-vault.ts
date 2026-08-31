import type { AuthTokens, AuthUser, StoredAccountSnapshot } from "../types";

export const MAX_STORED_ACCOUNTS = 5;

export interface StoredAccountRecord {
  tokens: AuthTokens;
  user: AuthUser;
}

export interface AccountVaultState {
  accounts: Record<string, StoredAccountRecord>;
  activeAccountId: string | null;
}

export function emptyAccountVault(): AccountVaultState {
  return { accounts: {}, activeAccountId: null };
}

export function toAccountSnapshot(user: AuthUser): StoredAccountSnapshot {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
  };
}

export function listAccountSnapshots(
  vault: AccountVaultState
): StoredAccountSnapshot[] {
  return Object.values(vault.accounts)
    .map((record) => toAccountSnapshot(record.user))
    .sort((left, right) => left.email.localeCompare(right.email));
}

export function getActiveAccount(
  vault: AccountVaultState
): StoredAccountRecord | null {
  if (!vault.activeAccountId) {
    return null;
  }
  return vault.accounts[vault.activeAccountId] ?? null;
}

export function parseAccountVault(value: unknown): AccountVaultState | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as {
    accounts?: unknown;
    activeAccountId?: unknown;
  };
  if (!candidate.accounts || typeof candidate.accounts !== "object") {
    return null;
  }

  const accounts: Record<string, StoredAccountRecord> = {};
  for (const [id, record] of Object.entries(
    candidate.accounts as Record<string, unknown>
  )) {
    if (!record || typeof record !== "object") {
      continue;
    }
    const entry = record as { tokens?: unknown; user?: unknown };
    const tokens = entry.tokens as AuthTokens | undefined;
    const user = entry.user as AuthUser | undefined;
    if (
      !tokens?.accessToken ||
      !user?.id ||
      user.id !== id ||
      typeof user.email !== "string"
    ) {
      continue;
    }
    accounts[id] = { tokens, user };
  }

  const activeAccountId =
    typeof candidate.activeAccountId === "string" &&
    accounts[candidate.activeAccountId]
      ? candidate.activeAccountId
      : Object.keys(accounts)[0] ?? null;

  return { accounts, activeAccountId };
}

export function migrateLegacySession(input: {
  vault: AccountVaultState | null;
  tokens: AuthTokens | null;
  user: AuthUser | null;
}): AccountVaultState {
  if (input.vault && Object.keys(input.vault.accounts).length > 0) {
    return input.vault;
  }

  if (input.tokens?.accessToken && input.user?.id) {
    return {
      accounts: {
        [input.user.id]: { tokens: input.tokens, user: input.user },
      },
      activeAccountId: input.user.id,
    };
  }

  return emptyAccountVault();
}

export function upsertStoredAccount(
  vault: AccountVaultState,
  user: AuthUser,
  tokens: AuthTokens,
  options: { activate: boolean }
): { vault: AccountVaultState; error?: "account_limit" } {
  const exists = Boolean(vault.accounts[user.id]);
  if (!exists && Object.keys(vault.accounts).length >= MAX_STORED_ACCOUNTS) {
    return { vault, error: "account_limit" };
  }

  const accounts = {
    ...vault.accounts,
    [user.id]: { tokens, user },
  };
  const activeAccountId = options.activate
    ? user.id
    : vault.activeAccountId && accounts[vault.activeAccountId]
      ? vault.activeAccountId
      : user.id;

  return { vault: { accounts, activeAccountId } };
}

export function updateActiveTokens(
  vault: AccountVaultState,
  tokens: AuthTokens
): AccountVaultState {
  const active = getActiveAccount(vault);
  if (!active || !vault.activeAccountId) {
    return vault;
  }

  return {
    ...vault,
    accounts: {
      ...vault.accounts,
      [vault.activeAccountId]: { ...active, tokens },
    },
  };
}

export function updateActiveUser(
  vault: AccountVaultState,
  user: AuthUser
): AccountVaultState {
  const active = getActiveAccount(vault);
  if (!active || !vault.activeAccountId) {
    return vault;
  }

  const nextId = user.id || vault.activeAccountId;
  const accounts = { ...vault.accounts };
  if (nextId !== vault.activeAccountId) {
    delete accounts[vault.activeAccountId];
  }
  accounts[nextId] = { tokens: active.tokens, user };

  return { accounts, activeAccountId: nextId };
}

export function activateStoredAccount(
  vault: AccountVaultState,
  userId: string
): AccountVaultState | null {
  if (!vault.accounts[userId]) {
    return null;
  }
  return { ...vault, activeAccountId: userId };
}

export function removeStoredAccount(
  vault: AccountVaultState,
  userId: string
): AccountVaultState {
  if (!vault.accounts[userId]) {
    return vault;
  }

  const accounts = { ...vault.accounts };
  delete accounts[userId];
  const remainingIds = Object.keys(accounts);
  const activeAccountId =
    vault.activeAccountId === userId
      ? (remainingIds[0] ?? null)
      : vault.activeAccountId && accounts[vault.activeAccountId]
        ? vault.activeAccountId
        : (remainingIds[0] ?? null);

  return { accounts, activeAccountId };
}

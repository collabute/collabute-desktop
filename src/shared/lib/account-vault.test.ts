import { describe, expect, it } from "bun:test";
import type { AuthTokens, AuthUser } from "../types";
import {
  MAX_STORED_ACCOUNTS,
  activateStoredAccount,
  emptyAccountVault,
  listAccountSnapshots,
  migrateLegacySession,
  removeStoredAccount,
  upsertStoredAccount,
} from "./account-vault";

function tokens(label: string): AuthTokens {
  return {
    accessToken: `${label}-access`,
    refreshToken: `${label}-refresh`,
    expiresIn: 300,
    expiresAt: Date.now() + 300_000,
  };
}

function user(id: string, email = `${id}@example.com`): AuthUser {
  return {
    id,
    email,
    name: id,
    organizationId: `org-${id}`,
    organizationName: `${id} org`,
  };
}

describe("account vault", () => {
  it("migrates a legacy single session into the vault", () => {
    const vault = migrateLegacySession({
      vault: null,
      tokens: tokens("a"),
      user: user("user-a"),
    });

    expect(vault.activeAccountId).toBe("user-a");
    expect(vault.accounts["user-a"]?.user.email).toBe("user-a@example.com");
  });

  it("keeps an existing vault instead of re-migrating legacy keys", () => {
    const existing = upsertStoredAccount(
      emptyAccountVault(),
      user("user-b"),
      tokens("b"),
      { activate: true }
    ).vault;

    const vault = migrateLegacySession({
      vault: existing,
      tokens: tokens("a"),
      user: user("user-a"),
    });

    expect(Object.keys(vault.accounts)).toEqual(["user-b"]);
  });

  it("replaces a duplicate user id instead of growing the vault", () => {
    const first = upsertStoredAccount(
      emptyAccountVault(),
      user("user-a"),
      tokens("a1"),
      { activate: true }
    ).vault;
    const second = upsertStoredAccount(first, user("user-a", "new@example.com"), tokens("a2"), {
      activate: true,
    });

    expect(second.error).toBeUndefined();
    expect(Object.keys(second.vault.accounts)).toHaveLength(1);
    expect(second.vault.accounts["user-a"]?.tokens.accessToken).toBe("a2-access");
    expect(second.vault.accounts["user-a"]?.user.email).toBe("new@example.com");
  });

  it("rejects a sixth distinct account", () => {
    let vault = emptyAccountVault();
    for (let index = 0; index < MAX_STORED_ACCOUNTS; index += 1) {
      vault = upsertStoredAccount(vault, user(`user-${index}`), tokens(`t${index}`), {
        activate: true,
      }).vault;
    }

    const result = upsertStoredAccount(vault, user("user-extra"), tokens("extra"), {
      activate: true,
    });
    expect(result.error).toBe("account_limit");
    expect(Object.keys(result.vault.accounts)).toHaveLength(MAX_STORED_ACCOUNTS);
  });

  it("activates another remaining account after removing the active one", () => {
    const withA = upsertStoredAccount(
      emptyAccountVault(),
      user("user-a"),
      tokens("a"),
      { activate: true }
    ).vault;
    const withB = upsertStoredAccount(withA, user("user-b"), tokens("b"), {
      activate: true,
    }).vault;

    const next = removeStoredAccount(withB, "user-b");
    expect(next.activeAccountId).toBe("user-a");
    expect(listAccountSnapshots(next).map((account) => account.id)).toEqual([
      "user-a",
    ]);
  });

  it("refuses to activate an unknown account", () => {
    const vault = upsertStoredAccount(
      emptyAccountVault(),
      user("user-a"),
      tokens("a"),
      { activate: true }
    ).vault;
    expect(activateStoredAccount(vault, "missing")).toBeNull();
  });
});

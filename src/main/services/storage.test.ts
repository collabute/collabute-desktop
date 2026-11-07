import { beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AuthTokens, AuthUser } from "../../shared/types";

let userDataDir = "";
let decryptCalls = 0;
let encryptionAvailable = true;

// bun's module mocks are process-wide, so this one stubs every electron
// export the main process imports; other test files that import those
// modules after this file still resolve their named imports.
mock.module("electron", () => ({
  BrowserWindow: { getAllWindows: () => [] },
  Menu: {},
  Notification: class {},
  Tray: class {},
  WebContentsView: class {},
  clipboard: {},
  desktopCapturer: {},
  dialog: {},
  ipcMain: { handle: () => {}, on: () => {} },
  nativeImage: {},
  net: {},
  session: {},
  shell: { openExternal: async () => {} },
  systemPreferences: {},
  app: {
    getPath: () => userDataDir,
    isPackaged: false,
  },
  safeStorage: {
    isEncryptionAvailable: () => encryptionAvailable,
    encryptString: (value: string) => Buffer.from(`v10${value}`, "utf-8"),
    decryptString: (buffer: Buffer) => {
      decryptCalls += 1;
      const text = buffer.toString("utf-8");
      if (!text.startsWith("v10")) {
        throw new Error("bad ciphertext");
      }
      return text.slice(3);
    },
  },
}));

const { StorageService } = await import("./storage");

function user(id: string, email = `${id}@example.com`): AuthUser {
  return {
    id,
    email,
    name: id,
    organizationId: "org",
    organizationName: "Org",
    permissions: ["read"],
  };
}

function tokens(accessToken: string): AuthTokens {
  return { accessToken, refreshToken: `${accessToken}-r`, expiresIn: 3600 };
}

describe("StorageService vault cache", () => {
  beforeEach(() => {
    if (userDataDir) {
      rmSync(userDataDir, { recursive: true, force: true });
    }
    userDataDir = mkdtempSync(join(tmpdir(), "collabute-storage-test-"));
    decryptCalls = 0;
    encryptionAvailable = true;
  });

  test("does not cache an empty vault while safeStorage is unavailable", () => {
    new StorageService().upsertAccount(user("u1"), tokens("a1"), {
      activate: true,
    });

    encryptionAvailable = false;
    const storage = new StorageService();
    expect(storage.getTokens()).toBeNull();

    encryptionAvailable = true;
    expect(storage.getTokens()?.accessToken).toBe("a1");
  });

  test("repeated reads decrypt the vault only once", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    decryptCalls = 0;

    for (let i = 0; i < 10; i += 1) {
      expect(storage.getTokens()?.accessToken).toBe("a1");
      expect(storage.getUser()?.id).toBe("u1");
    }
    // One decrypt to parse + one to confirm the entry is readable.
    expect(decryptCalls).toBeLessThanOrEqual(2);
  });

  test("reads after writes see the new value", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    expect(storage.getTokens()?.accessToken).toBe("a1");

    storage.setTokens(tokens("a2"));
    expect(storage.getTokens()?.accessToken).toBe("a2");

    storage.setUser({ ...user("u1"), name: "Renamed" });
    expect(storage.getUser()?.name).toBe("Renamed");
  });

  test("account switch and removal are reflected immediately", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    storage.upsertAccount(user("u2"), tokens("a2"), { activate: false });
    expect(storage.getActiveAccountId()).toBe("u1");

    expect(storage.switchAccount("u2")).toBe(true);
    expect(storage.getActiveAccountId()).toBe("u2");
    expect(storage.getTokens()?.accessToken).toBe("a2");
    expect(storage.getUser()?.id).toBe("u2");

    storage.removeAccount("u2");
    expect(storage.getActiveAccountId()).toBe("u1");
    expect(storage.getTokens()?.accessToken).toBe("a1");
  });

  test("logout paths clear the cached session", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    expect(storage.isAuthenticated()).toBe(true);

    storage.clearAll();
    expect(storage.getTokens()).toBeNull();
    expect(storage.getUser()).toBeNull();
    expect(storage.isAuthenticated()).toBe(false);
    expect(storage.listAccounts()).toEqual([]);

    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    expect(storage.getTokens()?.accessToken).toBe("a1");
    storage.clearTokens();
    expect(storage.getTokens()).toBeNull();

    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });
    expect(storage.getUser()?.id).toBe("u1");
    storage.clear();
    expect(storage.getTokens()).toBeNull();
    expect(storage.getUser()).toBeNull();
  });

  test("callers cannot mutate the cached vault", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });

    const readTokens = storage.getTokens();
    const readUser = storage.getUser();
    if (!readTokens || !readUser) throw new Error("expected session");
    readTokens.accessToken = "mutated";
    readUser.email = "mutated@example.com";
    readUser.permissions?.push("admin");

    expect(storage.getTokens()?.accessToken).toBe("a1");
    expect(storage.getUser()?.email).toBe("u1@example.com");
    expect(storage.getUser()?.permissions).toEqual(["read"]);
  });

  test("file format is unchanged and a fresh instance reads it", () => {
    const storage = new StorageService();
    storage.upsertAccount(user("u1"), tokens("a1"), { activate: true });

    const raw = JSON.parse(
      readFileSync(join(userDataDir, "secure-storage.json"), "utf-8")
    ) as Record<string, string>;
    expect(Object.keys(raw)).toEqual(["auth_account_vault"]);
    const decoded = Buffer.from(raw.auth_account_vault, "base64").toString(
      "utf-8"
    );
    expect(decoded.startsWith("v10")).toBe(true);
    expect(JSON.parse(decoded.slice(3)).activeAccountId).toBe("u1");

    const reopened = new StorageService();
    expect(reopened.getTokens()?.accessToken).toBe("a1");
  });

  test("legacy token/user keys are migrated and then cached", () => {
    const storage = new StorageService();
    storage.setSecure("auth_tokens", JSON.stringify(tokens("legacy")));
    storage.setSecure("auth_user", JSON.stringify(user("u9")));

    expect(storage.getTokens()?.accessToken).toBe("legacy");
    expect(storage.getActiveAccountId()).toBe("u9");
    const raw = JSON.parse(
      readFileSync(join(userDataDir, "secure-storage.json"), "utf-8")
    ) as Record<string, string>;
    expect(raw.auth_tokens).toBeUndefined();
    expect(raw.auth_user).toBeUndefined();
  });
});

import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import type { AuthTokens, AuthUser } from "../../shared/types";
import { MAX_STORED_ACCOUNTS } from "../../shared/lib/account-vault";

const openExternalMock = mock(async () => undefined);

// Bun shares module mocks across test files in one run, so every electron
// mock lists the same exports (artifact-preview imports `session`).
mock.module("electron", () => ({
  app: { isPackaged: false },
  BrowserWindow: { getAllWindows: () => [] },
  session: {},
  shell: { openExternal: openExternalMock },
}));

const { AuthService } = await import("./auth");

function createJwtPayload(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "none" })).toString(
    "base64url"
  );
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

function createJwt(expiresAtMs: number): string {
  return createJwtPayload({ exp: Math.floor(expiresAtMs / 1000) });
}

class FakeStorageService {
  tokens: AuthTokens | null;
  user: AuthUser | null = null;
  readonly installationId: string | null;
  private accounts = new Map<string, { tokens: AuthTokens; user: AuthUser }>();
  private activeAccountId: string | null = null;

  constructor(
    tokens: AuthTokens | null,
    installationId: string | null = "d".repeat(43),
    user: AuthUser | null = null
  ) {
    this.tokens = tokens;
    this.user = user;
    this.installationId = installationId;
    if (tokens && user) {
      this.accounts.set(user.id, { tokens, user });
      this.activeAccountId = user.id;
    }
  }

  getResolvedApiUrl(): string {
    return "http://localhost:8080";
  }

  getTokens(): AuthTokens | null {
    return this.tokens;
  }

  setTokens(tokens: AuthTokens): void {
    this.tokens = tokens;
    if (this.activeAccountId && this.user) {
      this.accounts.set(this.activeAccountId, { tokens, user: this.user });
    }
  }

  setUser(user: AuthUser): void {
    this.user = user;
    if (this.tokens) {
      this.accounts.set(user.id, { tokens: this.tokens, user });
      this.activeAccountId = user.id;
    }
  }

  getUser(): AuthUser | null {
    return this.user;
  }

  setApiBaseUrl(): void {}
  setWsBaseUrl(): void {}
  getOrCreateDesktopInstallationId(): string | null {
    return this.installationId;
  }
  clearAll(): void {
    this.tokens = null;
    this.user = null;
    this.accounts.clear();
    this.activeAccountId = null;
  }

  clearUser(): void {
    this.user = null;
  }

  isAuthenticated(): boolean {
    return this.tokens !== null && this.tokens.accessToken.length > 0;
  }

  listAccounts() {
    return [...this.accounts.values()].map(({ user }) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      organizationId: user.organizationId,
      organizationName: user.organizationName,
    }));
  }

  getActiveAccountId(): string | null {
    return this.activeAccountId;
  }

  upsertAccount(
    user: AuthUser,
    tokens: AuthTokens,
    options: { activate: boolean }
  ): { error?: "account_limit" } {
    if (!this.accounts.has(user.id) && this.accounts.size >= MAX_STORED_ACCOUNTS) {
      return { error: "account_limit" };
    }
    this.accounts.set(user.id, { tokens, user });
    if (options.activate || !this.activeAccountId) {
      this.activeAccountId = user.id;
      this.tokens = tokens;
      this.user = user;
    }
    return {};
  }

  switchAccount(userId: string): boolean {
    const record = this.accounts.get(userId);
    if (!record) {
      return false;
    }
    this.activeAccountId = userId;
    this.tokens = record.tokens;
    this.user = record.user;
    return true;
  }

  removeAccount(userId: string): AuthUser | null {
    this.accounts.delete(userId);
    if (this.activeAccountId === userId) {
      const next = this.accounts.values().next().value as
        | { tokens: AuthTokens; user: AuthUser }
        | undefined;
      if (next) {
        this.activeAccountId = next.user.id;
        this.tokens = next.tokens;
        this.user = next.user;
        return next.user;
      }
      this.activeAccountId = null;
      this.tokens = null;
      this.user = null;
      return null;
    }
    const active = this.activeAccountId
      ? this.accounts.get(this.activeAccountId)
      : undefined;
    return active?.user ?? null;
  }
}

describe("AuthService fresh access tokens", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    openExternalMock.mockClear();
    globalThis.fetch = mock(async () => {
      const token = createJwt(Date.now() + 10 * 60 * 1000);
      return new Response(
        JSON.stringify({
          token,
          refreshToken: "new-refresh-token",
          user: { id: "user-1", email: "user@example.com", name: "User One" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("force-refreshes even when the cached token is not close to expiry", async () => {
    const accessToken = createJwt(Date.now() + 30 * 60 * 1000);
    const storage = new FakeStorageService({
      accessToken,
      refreshToken: "old-refresh-token",
      expiresIn: 30 * 60,
      expiresAt: Date.now() + 30 * 60 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    const token = await auth.getFreshAccessToken({ forceRefresh: true });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:8080/api/auth/token/refresh",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: `Bearer ${accessToken}`,
        }),
        body: JSON.stringify({ refreshToken: "old-refresh-token" }),
      })
    );
    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("new-refresh-token");
  });

  it("refreshes a token inside the default two-minute margin", async () => {
    const storage = new FakeStorageService({
      accessToken: createJwt(Date.now() + 75 * 1000),
      refreshToken: "old-refresh-token",
      expiresIn: 5 * 60,
      expiresAt: Date.now() + 75 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    const token = await auth.getFreshAccessToken();

    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("new-refresh-token");
  });

  it("uses a token as is when it outlasts the caller's shorter margin", async () => {
    const accessToken = createJwt(Date.now() + 75 * 1000);
    const storage = new FakeStorageService({
      accessToken,
      refreshToken: "old-refresh-token",
      expiresIn: 5 * 60,
      expiresAt: Date.now() + 75 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    const token = await auth.getFreshAccessToken({ minValidityMs: 45_000 });

    expect(token).toBe(accessToken);
    expect(storage.tokens?.refreshToken).toBe("old-refresh-token");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("still refreshes a token that falls short of the caller's margin", async () => {
    const storage = new FakeStorageService({
      accessToken: createJwt(Date.now() + 40 * 1000),
      refreshToken: "old-refresh-token",
      expiresIn: 5 * 60,
      expiresAt: Date.now() + 40 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    const token = await auth.getFreshAccessToken({ minValidityMs: 45_000 });

    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("new-refresh-token");
  });

  it("sends a one-way installation hash, never the raw installation secret, when login starts", async () => {
    const storage = new FakeStorageService(null);
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    await auth.login();

    const openedUrl = new URL(openExternalMock.mock.calls[0]?.[0] as string);
    expect(openedUrl.searchParams.get("installation_id_sha256")).toBe(
      createHash("sha256").update(storage.installationId).digest("hex")
    );
    expect(openedUrl.toString()).not.toContain(storage.installationId);
    expect(openedUrl.searchParams.get("installation_id")).toBeNull();
  });

  it("continues ordinary sign-in without an installation ID when secure attestation storage is unavailable", async () => {
    const storage = new FakeStorageService(null, null);
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    await auth.login();

    const openedUrl = new URL(openExternalMock.mock.calls[0]?.[0] as string);
    expect(openedUrl.searchParams.get("installation_id_sha256")).toBeNull();
    expect(openedUrl.searchParams.get("installation_id")).toBeNull();
  });

  it("marks capture as requiring reauthentication when gateway cannot continue provenance", async () => {
    const accessToken = createJwt(Date.now() + 30 * 60 * 1000);
    const storage = new FakeStorageService({
      accessToken,
      refreshToken: "old-refresh-token",
      expiresIn: 30 * 60,
      expiresAt: Date.now() + 30 * 60 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    const readiness = mock(() => undefined);
    auth.on("captureReadinessChanged", readiness);
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            token: createJwt(Date.now() + 10 * 60 * 1000),
            refreshToken: "new-refresh-token",
            captureTrusted: false,
            captureReauthRequired: true,
            captureReauthReason: "CURRENT_SESSION_REQUIRED",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
    ) as typeof fetch;

    await auth.getFreshAccessToken({ forceRefresh: true });

    expect(auth.getCaptureAuthReadiness()).toEqual({
      status: "reauthentication-required",
      reason: "CURRENT_SESSION_REQUIRED",
    });
    expect(readiness).toHaveBeenCalledWith({
      status: "reauthentication-required",
      reason: "CURRENT_SESSION_REQUIRED",
    });
  });

  it("logs out locally without opening WorkOS when gateway logout succeeds", async () => {
    globalThis.fetch = mock(async () => {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const storage = new FakeStorageService({
      accessToken: createJwtPayload({
        exp: Math.floor((Date.now() + 30 * 60 * 1000) / 1000),
        sid: "session_123",
      }),
      refreshToken: "refresh-token",
      expiresIn: 30 * 60,
      expiresAt: Date.now() + 30 * 60 * 1000,
    });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    const accessToken = storage.tokens?.accessToken;

    await auth.logout();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:8080/api/auth/logout",
      expect.objectContaining({
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })
    );
    expect(storage.tokens).toBeNull();
    expect(openExternalMock).not.toHaveBeenCalled();
  });
});

describe("AuthService session persistence", () => {
  const originalFetch = globalThis.fetch;
  const user = { id: "user-1", email: "user@example.com", name: "User One" };

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function mockAuthFetch(options?: { refreshTokenFromStorage?: string }) {
    return mock(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/token/refresh")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          refreshToken?: string;
        };
        expect(body.refreshToken).toBe(
          options?.refreshTokenFromStorage ?? "stored-refresh-token"
        );
        return new Response(
          JSON.stringify({
            token: createJwt(Date.now() + 10 * 60 * 1000),
            refreshToken: "rotated-refresh-token",
            user,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/api/auth/session")) {
        return new Response(JSON.stringify({ user }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(null, { status: 404 });
    }) as typeof fetch;
  }

  function expiredTokens(refreshToken = "stored-refresh-token"): AuthTokens {
    return {
      accessToken: createJwt(Date.now() - 60 * 1000),
      refreshToken,
      expiresIn: 0,
      expiresAt: Date.now() - 60 * 1000,
    };
  }

  it("refreshes an expired access token on launch before validating the session", async () => {
    const storage = new FakeStorageService(expiredTokens());
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    const fetchMock = mockAuthFetch();
    globalThis.fetch = fetchMock;

    await auth.initialize();

    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls[0]).toBe("http://localhost:8080/api/auth/token/refresh");
    expect(storage.tokens?.refreshToken).toBe("rotated-refresh-token");
    expect(auth.isAuthenticated()).toBe(true);
    auth.destroy();
  });

  it("refreshes from the stored token after the machine wakes", async () => {
    const storage = new FakeStorageService(expiredTokens());
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    globalThis.fetch = mockAuthFetch();

    auth.handleSystemSuspend();
    await auth.handleSystemResume();

    expect(storage.tokens?.refreshToken).toBe("rotated-refresh-token");
    auth.destroy();
  });

  it("ignores a stale caller refresh token and uses the token on disk", async () => {
    const storage = new FakeStorageService(
      expiredTokens("stale-caller-refresh-token")
    );
    storage.tokens = {
      ...storage.tokens!,
      refreshToken: "stored-refresh-token",
    };
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    globalThis.fetch = mockAuthFetch({
      refreshTokenFromStorage: "stored-refresh-token",
    });

    const token = await auth.getFreshAccessToken({ forceRefresh: true });

    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("rotated-refresh-token");
    auth.destroy();
  });
});

describe("AuthService refresh resilience", () => {
  const originalFetch = globalThis.fetch;
  const user = { id: "user-1", email: "user@example.com", name: "User One" };

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function validTokens(): AuthTokens {
    return {
      accessToken: createJwt(Date.now() + 30 * 60 * 1000),
      refreshToken: "stored-refresh-token",
      expiresIn: 30 * 60,
      expiresAt: Date.now() + 30 * 60 * 1000,
    };
  }

  function successResponse(): Response {
    return new Response(
      JSON.stringify({
        token: createJwt(Date.now() + 10 * 60 * 1000),
        refreshToken: "rotated-refresh-token",
        user,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  function createAuth(storage: FakeStorageService) {
    return new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0],
      { refreshRetryDelaysMs: [1, 1], refreshFetchTimeoutMs: 1000 }
    );
  }

  it("retries a gateway 5xx with the same refresh token instead of deferring past the grace window", async () => {
    const storage = new FakeStorageService(validTokens(), "d".repeat(43), user);
    const auth = createAuth(storage);
    const logout = mock(() => undefined);
    auth.on("logout", logout);
    const bodies: string[] = [];
    globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).endsWith("/api/auth/token/refresh")) {
        return new Response(null, { status: 404 });
      }
      bodies.push(String(init?.body));
      return bodies.length === 1
        ? new Response("upstream", { status: 502 })
        : successResponse();
    }) as typeof fetch;

    const token = await auth.getFreshAccessToken({ forceRefresh: true });

    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toBe(bodies[1]);
    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("rotated-refresh-token");
    expect(logout).not.toHaveBeenCalled();
    auth.destroy();
  });

  it("retries a network error and keeps the stored tokens when every attempt fails", async () => {
    const storage = new FakeStorageService(validTokens(), "d".repeat(43), user);
    const auth = createAuth(storage);
    const logout = mock(() => undefined);
    auth.on("logout", logout);
    let calls = 0;
    globalThis.fetch = mock(async () => {
      calls += 1;
      throw new TypeError("fetch failed");
    }) as typeof fetch;

    const token = await auth.getFreshAccessToken({ forceRefresh: true });

    expect(calls).toBe(3);
    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("stored-refresh-token");
    expect(logout).not.toHaveBeenCalled();
    auth.destroy();
  });

  it("does not retry a 401 — the refresh token is terminally invalid", async () => {
    const storage = new FakeStorageService(validTokens(), "d".repeat(43), user);
    const auth = createAuth(storage);
    const logout = mock(() => undefined);
    auth.on("logout", logout);
    let calls = 0;
    globalThis.fetch = mock(async () => {
      calls += 1;
      return new Response("nope", { status: 401 });
    }) as typeof fetch;

    await auth.getFreshAccessToken({ forceRefresh: true });

    expect(calls).toBe(1);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(storage.tokens).toBeNull();
  });

  it("does not start a new refresh once the service is being torn down", async () => {
    const storage = new FakeStorageService(validTokens(), "d".repeat(43), user);
    const auth = createAuth(storage);
    globalThis.fetch = mock(async () => successResponse()) as typeof fetch;

    auth.destroy();
    const token = await auth.getFreshAccessToken({ forceRefresh: true });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("stored-refresh-token");
  });

  it("lets shutdown wait for an in-flight refresh to be persisted", async () => {
    const storage = new FakeStorageService(validTokens(), "d".repeat(43), user);
    const auth = createAuth(storage);
    let release: (() => void) | null = null;
    globalThis.fetch = mock(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(successResponse());
        })
    ) as typeof fetch;

    const pending = auth.getFreshAccessToken({ forceRefresh: true });
    expect(auth.hasPendingRefresh()).toBe(true);

    const waited = auth.waitForPendingRefresh(5000);
    release!();
    await waited;
    await pending;

    expect(auth.hasPendingRefresh()).toBe(false);
    expect(storage.tokens?.refreshToken).toBe("rotated-refresh-token");
    auth.destroy();
  });
});

describe("AuthService multi-account", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    openExternalMock.mockClear();
  });

  it("requests prompt=login when adding another account", async () => {
    const storage = new FakeStorageService(null);
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    await auth.addAccount();

    const openedUrl = new URL(openExternalMock.mock.calls[0]?.[0] as string);
    expect(openedUrl.searchParams.get("prompt")).toBe("login");
  });

  it("does not send prompt=login for ordinary sign-in", async () => {
    const storage = new FakeStorageService(null);
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    await auth.login();

    const openedUrl = new URL(openExternalMock.mock.calls[0]?.[0] as string);
    expect(openedUrl.searchParams.get("prompt")).toBeNull();
  });

  it("switches the active account without calling logout", async () => {
    const userA = {
      id: "user-a",
      email: "a@example.com",
      name: "A",
      organizationId: "org-a",
      organizationName: "Org A",
    };
    const userB = {
      id: "user-b",
      email: "b@example.com",
      name: "B",
      organizationId: "org-b",
      organizationName: "Org B",
    };
    const storage = new FakeStorageService(
      {
        accessToken: "token-a",
        refreshToken: "refresh-a",
        expiresIn: 300,
      },
      "d".repeat(43),
      userA
    );
    storage.upsertAccount(userB, {
      accessToken: "token-b",
      refreshToken: "refresh-b",
      expiresIn: 300,
    }, { activate: false });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    const switched: string[] = [];
    auth.on("accountSwitched", ({ user }) => {
      switched.push(user.id);
    });
    globalThis.fetch = mock(async () => new Response(null, { status: 200 })) as typeof fetch;

    const result = auth.switchAccount("user-b");

    expect(result).toEqual({ success: true });
    expect(storage.getActiveAccountId()).toBe("user-b");
    expect(storage.getTokens()?.accessToken).toBe("token-b");
    expect(switched).toEqual(["user-b"]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    auth.destroy();
  });

  it("signs out the current account and activates another saved account", async () => {
    const userA = {
      id: "user-a",
      email: "a@example.com",
      name: "A",
      organizationId: "org-a",
      organizationName: "Org A",
    };
    const userB = {
      id: "user-b",
      email: "b@example.com",
      name: "B",
      organizationId: "org-b",
      organizationName: "Org B",
    };
    const storage = new FakeStorageService(
      {
        accessToken: "token-a",
        refreshToken: "refresh-a",
        expiresIn: 300,
      },
      "d".repeat(43),
      userA
    );
    storage.upsertAccount(userB, {
      accessToken: "token-b",
      refreshToken: "refresh-b",
      expiresIn: 300,
    }, { activate: false });
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    globalThis.fetch = mock(async () => new Response(null, { status: 200 })) as typeof fetch;
    const logouts: number[] = [];
    const switched: string[] = [];
    auth.on("logout", () => logouts.push(1));
    auth.on("accountSwitched", ({ user }) => switched.push(user.id));

    await auth.logout();

    expect(storage.getActiveAccountId()).toBe("user-b");
    expect(switched).toEqual(["user-b"]);
    expect(logouts).toEqual([]);
    auth.destroy();
  });

  it("revokes the new WorkOS session when the account cap is hit", async () => {
    const storage = new FakeStorageService(
      {
        accessToken: "token-a",
        refreshToken: "refresh-a",
        expiresIn: 300,
      },
      "d".repeat(43),
      {
        id: "user-0",
        email: "0@example.com",
        name: "User 0",
        organizationId: "org-0",
        organizationName: "Org 0",
      }
    );
    for (let index = 1; index < MAX_STORED_ACCOUNTS; index += 1) {
      storage.upsertAccount(
        {
          id: `user-${index}`,
          email: `${index}@example.com`,
          name: `User ${index}`,
          organizationId: `org-${index}`,
          organizationName: `Org ${index}`,
        },
        {
          accessToken: `token-${index}`,
          refreshToken: `refresh-${index}`,
          expiresIn: 300,
        },
        { activate: false }
      );
    }
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );
    await auth.addAccount();
    const openedUrl = new URL(openExternalMock.mock.calls[0]?.[0] as string);
    const state = openedUrl.searchParams.get("state");
    const logoutUrls: string[] = [];
    globalThis.fetch = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/desktop/exchange")) {
        return Response.json({
          token: createJwt(Date.now() + 60_000),
          refreshToken: "refresh-extra",
          user: {
            id: "user-extra",
            email: "extra@example.com",
            name: "Extra",
            organizationId: "org-extra",
            organizationName: "Org Extra",
          },
        });
      }
      logoutUrls.push(url);
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    await auth.handleAuthCallback(
      `collabute://auth/callback?exchange_code=code&state=${state}`
    );

    expect(storage.getActiveAccountId()).toBe("user-0");
    expect(storage.listAccounts()).toHaveLength(MAX_STORED_ACCOUNTS);
    expect(logoutUrls.some((url) => url.endsWith("/api/auth/logout"))).toBe(
      true
    );
    auth.destroy();
  });
});


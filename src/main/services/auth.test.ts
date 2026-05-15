import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import type { AuthTokens, AuthUser } from "../../shared/types";

const openExternalMock = mock(async () => undefined);

mock.module("electron", () => ({
  app: { isPackaged: false },
  BrowserWindow: { getAllWindows: () => [] },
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

  constructor(tokens: AuthTokens | null) {
    this.tokens = tokens;
  }

  getResolvedApiUrl(): string {
    return "http://localhost:8080";
  }

  getTokens(): AuthTokens | null {
    return this.tokens;
  }

  setTokens(tokens: AuthTokens): void {
    this.tokens = tokens;
  }

  setUser(user: AuthUser): void {
    this.user = user;
  }

  setApiBaseUrl(): void {}
  setWsBaseUrl(): void {}
  clearAll(): void {
    this.tokens = null;
    this.user = null;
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
    const storage = new FakeStorageService({
      accessToken: createJwt(Date.now() + 30 * 60 * 1000),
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
        body: JSON.stringify({ refreshToken: "old-refresh-token" }),
      })
    );
    expect(token).toBe(storage.tokens?.accessToken);
    expect(storage.tokens?.refreshToken).toBe("new-refresh-token");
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

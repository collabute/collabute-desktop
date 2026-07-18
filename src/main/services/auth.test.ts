import { createHash } from "node:crypto";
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
  readonly installationId: string | null;

  constructor(
    tokens: AuthTokens | null,
    installationId: string | null = "d".repeat(43)
  ) {
    this.tokens = tokens;
    this.installationId = installationId;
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
    expect(
      auth.getCaptureEligibility({ requiresTrustedCaptureOwnership: true })
    ).toEqual({
      eligible: false,
      code: "CAPTURE_REAUTH_REQUIRED",
      message: "Sign in again to continue with meeting capture.",
      reason: "CURRENT_SESSION_REQUIRED",
    });
    expect(
      auth.getCaptureEligibility({ requiresTrustedCaptureOwnership: false })
    ).toEqual({ eligible: true });
  });

  it("fails closed for trusted capture while attestation readiness is unknown", () => {
    const storage = new FakeStorageService(null);
    const auth = new AuthService(
      storage as unknown as ConstructorParameters<typeof AuthService>[0]
    );

    expect(
      auth.getCaptureEligibility({ requiresTrustedCaptureOwnership: true })
    ).toEqual({
      eligible: false,
      code: "CAPTURE_AUTH_UNTRUSTED",
      message: "Sign in again to verify this desktop for meeting capture.",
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

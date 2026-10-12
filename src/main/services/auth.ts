import { BrowserWindow } from "electron";
import { createHash, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  AuthUser,
  AuthTokens,
  LoginMode,
  StoredAccountSnapshot,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import type { StorageService } from "./storage";
import { shouldSyncDeviceTimezone } from "../lib/should-sync-device-timezone";
import { timerRegistry } from "../utils/timer-registry";
import { safeOpenExternal } from "../utils/safe-open-external";
import { tMain } from "../i18n";

const DEFAULT_PROTOCOL_SCHEME = "collabute";
const DEFAULT_AUTH_CLIENT = "desktop";

function getProtocolScheme(): string {
  return process.env.COLLABUTE_PROTOCOL_SCHEME ?? DEFAULT_PROTOCOL_SCHEME;
}

function getAuthLoginPath(): string {
  const client = process.env.COLLABUTE_AUTH_CLIENT ?? DEFAULT_AUTH_CLIENT;
  return client === "desktop-dev"
    ? "/api/auth/desktop-dev/login"
    : "/api/auth/desktop/login";
}

/** Parse JWT payload to extract expiry time */
function parseJwtExpiry(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    return payload.exp ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Check if token is expired (with 30s buffer) */
function isTokenExpired(expiresAt: number | undefined): boolean {
  if (!expiresAt) return false;
  return Date.now() >= expiresAt - 30000;
}

type AuthEvents = {
  authenticated: [{ user: AuthUser; googleConnected?: boolean }];
  accountSwitched: [{ user: AuthUser }];
  logout: [];
  authError: [{ error: string; message: string }];
  sessionRefreshed: [{ tokens: AuthTokens; user?: AuthUser }];
  userUpdated: [{ user: AuthUser }];
  captureReadinessChanged: [CaptureAuthReadiness];
};

interface SessionResponse {
  user: AuthUser;
}

interface AuthConfig {
  apiUrl: string;
}

type FreshAccessTokenOptions = {
  forceRefresh?: boolean;
};

type AuthServiceOptions = {
  /**
   * Delays between refresh retries after a transient failure. WorkOS retires
   * a refresh token on first use but replays the same rotated tokens for 30s,
   * so every retry must start inside that window or the replay becomes a
   * terminal `invalid_grant` and the user is signed out.
   */
  refreshRetryDelaysMs?: number[];
  refreshFetchTimeoutMs?: number;
};

const DEFAULT_REFRESH_RETRY_DELAYS_MS = [1000, 2000];
const DEFAULT_REFRESH_FETCH_TIMEOUT_MS = 8000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type CaptureAuthReadiness =
  | { status: "unknown" }
  | { status: "trusted" }
  | { status: "reauthentication-required"; reason: string };

export type CaptureEligibility =
  | { eligible: true }
  | {
      eligible: false;
      code: "CAPTURE_REAUTH_REQUIRED" | "CAPTURE_AUTH_UNTRUSTED";
      message: string;
      reason?: string;
    };

export class AuthService extends EventEmitter<AuthEvents> {
  private config: AuthConfig;
  private storageService: StorageService;
  private refreshTimer: NodeJS.Timeout | null = null;
  private refreshTimerType: "interval" | "timeout" | null = null;
  private isRefreshing = false;
  private refreshPromise: Promise<boolean> | null = null;
  // Cache validateSession results to prevent excessive calls
  // 60 second cache - validateSession is expensive (network call to gateway)
  // Only needs to run on startup and navigation changes, not frequently
  private lastValidationTime: number = 0;
  private lastValidationResult: boolean | null = null;
  private validationCacheMs: number = 60000; // Cache for 60 seconds
  // Require multiple consecutive retryable refresh failures before kicking the
  // user back to sign-in. Definitive invalid-token responses still clear the
  // session immediately.
  private consecutiveAuthFailures = 0;
  private readonly MAX_CONSECUTIVE_AUTH_FAILURES = 3;
  private pendingAuthState: string | null = null;
  private pendingCodeVerifier: string | null = null;
  private pendingLoginMode: LoginMode = "replace";
  private captureAuthReadiness: CaptureAuthReadiness = { status: "unknown" };
  private readonly refreshRetryDelaysMs: number[];
  private readonly refreshFetchTimeoutMs: number;
  // Set on destroy(). A refresh started while the app is quitting rotates the
  // refresh token server-side but the process may exit before the response is
  // persisted, leaving a spent token on disk that fails on next launch.
  private destroyed = false;

  constructor(
    storageService: StorageService,
    options: AuthServiceOptions = {}
  ) {
    super();
    this.storageService = storageService;
    this.config = {
      apiUrl: storageService.getResolvedApiUrl(),
    };
    this.refreshRetryDelaysMs =
      options.refreshRetryDelaysMs ?? DEFAULT_REFRESH_RETRY_DELAYS_MS;
    this.refreshFetchTimeoutMs =
      options.refreshFetchTimeoutMs ?? DEFAULT_REFRESH_FETCH_TIMEOUT_MS;
  }

  /** Persist API/WS base URLs so next launch (e.g. from Dock) uses them when env is not set. */
  private persistBaseUrls(): void {
    this.storageService.setApiBaseUrl(this.config.apiUrl);
    if (process.env.COLLABUTE_WS_URL) {
      this.storageService.setWsBaseUrl(process.env.COLLABUTE_WS_URL);
    }
  }

  async login(options: { mode?: LoginMode } = {}): Promise<void> {
    if (this.pendingAuthState) {
      this.handleAuthError(
        "login_in_progress",
        "Finish the current sign-in before adding another account."
      );
      return;
    }

    const mode = options.mode ?? "replace";
    this.pendingLoginMode = mode;
    this.pendingAuthState = randomBytes(32).toString("base64url");
    this.pendingCodeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256")
      .update(this.pendingCodeVerifier)
      .digest("base64url");
    const loginUrl = new URL(`${this.config.apiUrl}${getAuthLoginPath()}`);
    // The gateway accepts only the one-way hash. The raw installation secret
    // never leaves encrypted desktop storage and is never logged.
    const installationIdSha256 = this.getDesktopInstallationIdSha256();
    if (installationIdSha256) {
      loginUrl.searchParams.set("installation_id_sha256", installationIdSha256);
    }
    loginUrl.searchParams.set("state", this.pendingAuthState);
    loginUrl.searchParams.set("code_challenge", codeChallenge);
    loginUrl.searchParams.set("code_challenge_method", "S256");
    if (mode === "add") {
      loginUrl.searchParams.set("prompt", "login");
    }
    await safeOpenExternal(loginUrl.toString());
  }

  async addAccount(): Promise<void> {
    await this.login({ mode: "add" });
  }

  async handleAuthCallback(url: string): Promise<void> {
    try {
      const parsed = new URL(url);

      const protocolScheme = getProtocolScheme();

      if (
        parsed.protocol !== `${protocolScheme}:` ||
        parsed.host !== "auth" ||
        parsed.pathname !== "/callback"
      ) {
        return;
      }

      const params = parsed.searchParams;
      const error = params.get("error");
      const errorMessage = params.get("message");

      if (error) {
        this.handleAuthError(error, errorMessage ?? "Authentication failed");
        return;
      }

      const exchangeCode = params.get("exchange_code");
      const googleConnected = params.get("google_connected") === "true";
      const state = params.get("state");

      if (
        !this.pendingAuthState ||
        !this.pendingCodeVerifier ||
        state !== this.pendingAuthState
      ) {
        this.handleAuthError("invalid_state", "Authentication state mismatch");
        return;
      }
      const codeVerifier = this.pendingCodeVerifier;
      this.pendingAuthState = null;
      this.pendingCodeVerifier = null;
      this.pendingLoginMode = "replace";

      if (!exchangeCode) {
        this.handleAuthError(
          "no_exchange_code",
          "No exchange code received from authentication"
        );
        return;
      }

      const exchanged = await this.exchangeDesktopCode(
        exchangeCode,
        codeVerifier
      );
      if (!exchanged) {
        return;
      }

      const {
        token,
        refreshToken,
        user,
        captureTrusted,
        captureSetupUnavailable,
        captureSetupRetry,
      } = exchanged;
      const expiresAt = parseJwtExpiry(token);
      const tokens: AuthTokens = {
        accessToken: token,
        refreshToken: refreshToken ?? undefined,
        expiresIn: expiresAt
          ? Math.floor((expiresAt - Date.now()) / 1000)
          : 7 * 24 * 60 * 60,
        expiresAt: expiresAt ?? undefined,
      };
      const previousUserId = this.storageService.getActiveAccountId();
      const wasAuthenticated = this.storageService.isAuthenticated();
      const stored = this.storageService.upsertAccount(user, tokens, {
        activate: true,
      });
      if (stored.error === "account_limit") {
        await this.revokeAccessToken(token);
        this.handleAuthError(
          "account_limit",
          "You can add up to 5 accounts on this device."
        );
        return;
      }
      this.updateCaptureReadinessFromExchange({
        captureTrusted,
        captureSetupUnavailable,
        captureSetupRetry,
      });

      if (!refreshToken) {
        console.warn(
          "[Auth] No refresh_token from WorkOS - session will expire when access token (5 min) expires. Check WorkOS Dashboard session config."
        );
      }

      void this.syncUserTimezone(token);
      this.persistBaseUrls();
      this.startRefreshTimer();
      this.markAuthSuccess();
      const switched =
        wasAuthenticated &&
        previousUserId !== null &&
        previousUserId !== user.id;
      if (switched) {
        this.emit("accountSwitched", { user });
        this.broadcastAccountSwitched(user);
      } else {
        this.emit("authenticated", { user, googleConnected });
        this.broadcastAuthSuccess(user, googleConnected);
      }
      console.log(
        "[Auth] Logged in:",
        user.email,
        "| hasRefreshToken:",
        !!refreshToken,
        "| expiresIn:",
        tokens.expiresIn,
        "seconds"
      );
    } catch (parseError) {
      console.error("[Auth] Failed to parse callback:", parseError);
      this.handleAuthError(
        "parse_error",
        "Failed to parse authentication callback"
      );
    }
  }

  private async exchangeDesktopCode(
    exchangeCode: string,
    codeVerifier: string
  ): Promise<{
    token: string;
    refreshToken?: string;
    user: AuthUser;
    captureTrusted?: boolean;
    captureSetupUnavailable?: boolean;
    captureSetupRetry?: boolean;
  } | null> {
    try {
      const response = await fetch(
        `${this.config.apiUrl}/api/auth/desktop/exchange`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            exchange_code: exchangeCode,
            code_verifier: codeVerifier,
          }),
        }
      );

      if (!response.ok) {
        this.handleAuthError(
          "exchange_failed",
          "Failed to complete authentication"
        );
        return null;
      }

      const data = (await response.json()) as {
        token?: string;
        refreshToken?: string;
        user?: AuthUser;
        captureTrusted?: boolean;
        captureSetupUnavailable?: boolean;
        captureSetupRetry?: boolean;
      };

      if (!data.token || !data.user) {
        this.handleAuthError(
          "exchange_invalid",
          "Authentication response was incomplete"
        );
        return null;
      }

      return {
        token: data.token,
        refreshToken: data.refreshToken,
        user: data.user,
        captureTrusted: data.captureTrusted,
        captureSetupUnavailable: data.captureSetupUnavailable,
        captureSetupRetry: data.captureSetupRetry,
      };
    } catch (error) {
      console.error("[Auth] Desktop exchange failed:", error);
      this.handleAuthError(
        "exchange_failed",
        "Failed to complete authentication"
      );
      return null;
    }
  }

  private handleAuthError(error: string, message: string): void {
    console.error("[Auth] Error:", error, message);
    this.broadcastAuthError(error, message);
    this.emit("authError", { error, message });
  }

  async validateSession(): Promise<boolean> {
    // Cache only successful validations - retry on failure (e.g. network back)
    const now = Date.now();
    if (
      this.lastValidationResult === true &&
      now - this.lastValidationTime < this.validationCacheMs
    ) {
      return true;
    }

    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      console.warn("[Auth] validateSession: no access token in storage");
      // No tokens - clear any stale user data and return false
      this.storageService.clearUser();
      this.lastValidationTime = now;
      this.lastValidationResult = false;
      return false;
    }

    const tokenExpiresAt = tokens.expiresAt
      ? new Date(tokens.expiresAt).toISOString()
      : "unknown";
    const hasRefresh = !!tokens.refreshToken;
    console.log(
      "[Auth] validateSession: expiresAt=%s hasRefreshToken=%s",
      tokenExpiresAt,
      hasRefresh
    );

    try {
      const apiUrl = this.storageService.getResolvedApiUrl();
      const response = await fetch(`${apiUrl}/api/auth/session`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        console.warn(
          "[Auth] validateSession: HTTP %d | hasRefreshToken=%s",
          response.status,
          hasRefresh
        );
        // Only clear tokens on 401 - session is definitively invalid
        // 5xx, 4xx (except 401), network issues = keep tokens, retry later
        if (response.status === 401) {
          // Try refresh token before giving up (access token may have expired)
          if (tokens.refreshToken) {
            console.log("[Auth] Attempting refresh with refresh_token...");
            const refreshed = await this.refreshWithToken(tokens.refreshToken);
            if (refreshed) {
              console.log("[Auth] Refresh succeeded, session restored");
              const newTokens = this.storageService.getTokens();
              const user = this.storageService.getUser();
              if (user && newTokens) {
                this.emit("authenticated", { user });
                this.startRefreshTimer();
                this.broadcastAuthSuccess(user);
              }
              this.lastValidationTime = now;
              this.lastValidationResult = true;
              return true;
            }
            // refreshWithToken already handled logout on 401. If it returned
            // false for another reason (5xx, network), keep the session alive
            // — handleSessionExpired was not called inside, and we should not
            // call it here either. refreshWithToken decides whether the
            // failure is retryable or definitively invalid.
            console.warn(
              "[Auth] Refresh did not return new tokens; deferring rather than forcing sign-in."
            );
          } else {
            console.error(
              "[Auth] No refresh_token available - cannot recover from expired access token"
            );
            this.handleSessionExpired("validate_401_no_refresh_token", true);
          }
        } else {
          this.stopRefreshTimer();
          console.warn(
            "[Auth] Session validation failed (HTTP %d), keeping tokens for retry",
            response.status
          );
        }
        this.lastValidationTime = Date.now();
        this.lastValidationResult = false;
        return false;
      }

      const data = (await response.json()) as SessionResponse;

      // Verify we got valid user data
      if (!data.user || !data.user.id) {
        console.error(
          "[Auth] Invalid user data received from session endpoint"
        );
        this.handleSessionExpired("validate_invalid_user_data", true);
        return false;
      }

      // Session is valid - update user data
      // NOTE: Do NOT broadcast AUTH_LOGIN here - that should only happen on actual login
      // (from handleAuthCallback). Broadcasting here causes an infinite loop:
      // validateSession -> broadcast AUTH_LOGIN -> onLogin sets user ->
      // useEffect re-runs -> initialize() -> validateSession again
      this.storageService.setUser(data.user);
      void this.syncUserTimezone(tokens.accessToken);
      this.persistBaseUrls();
      this.emit("authenticated", { user: data.user });
      this.startRefreshTimer();
      this.lastValidationTime = now;
      this.lastValidationResult = true;
      this.markAuthSuccess();
      return true;
    } catch (error) {
      console.error(
        "[Auth] Session validation failed (network/transient):",
        error
      );
      // Network/transient errors - keep tokens, user may be offline or gateway down
      this.stopRefreshTimer();
      this.lastValidationTime = now;
      this.lastValidationResult = false;
      return false;
    }
  }

  async refreshSession(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;
    if (this.isRefreshing) return false;

    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      return false;
    }

    // Gateway session/refresh only validates - it does NOT return a new token.
    // With 5-min access token, we must use refresh_token to get new tokens proactively.
    const tokenExpiredOrExpiringSoon =
      isTokenExpired(tokens.expiresAt) ||
      (tokens.expiresAt != null &&
        tokens.expiresAt - Date.now() < 2 * 60 * 1000); // within 2 min

    if (tokens.refreshToken && tokenExpiredOrExpiringSoon) {
      return this.refreshWithToken(tokens.refreshToken);
    }

    if (isTokenExpired(tokens.expiresAt)) {
      this.handleSessionExpired("refresh_expired_no_refresh_token", true);
      return false;
    }

    // No refresh_token or token still valid: validate via session/refresh (doesn't return new token)
    this.isRefreshing = true;
    const apiUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(`${apiUrl}/api/auth/session`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401 && tokens.refreshToken) {
          this.isRefreshing = false;
          return this.refreshWithToken(tokens.refreshToken);
        }
        if (response.status === 401) {
          this.handleSessionExpired(
            "refresh_session_401_no_refresh_token",
            true
          );
        }
        return false;
      }

      const data = (await response.json()) as SessionResponse;
      if (data.user) {
        const existingUser = this.storageService.getUser();
        const updatedUser = { ...existingUser, ...data.user };
        this.storageService.setUser(updatedUser);
        this.emit("userUpdated", { user: updatedUser });
        this.broadcastAuthUserUpdated(updatedUser);
      }
      void this.syncUserTimezone(tokens.accessToken);
      this.persistBaseUrls();
      this.markAuthSuccess();
      return true;
    } catch (error) {
      console.error("[Auth] Session refresh failed:", error);
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  private refreshWithToken(refreshToken: string): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = this.performRefreshWithToken(refreshToken).finally(
      () => {
        this.refreshPromise = null;
      }
    );

    return this.refreshPromise;
  }

  private async performRefreshWithToken(
    refreshToken: string
  ): Promise<boolean> {
    this.isRefreshing = true;
    const apiUrl = this.storageService.getResolvedApiUrl();
    // Always send the token currently on disk. A caller may have captured a
    // pre-rotation value; replaying that after WorkOS's 30s grace revokes the
    // whole session family and forces sign-in.
    const latestRefreshToken =
      this.storageService.getTokens()?.refreshToken ?? refreshToken;
    const currentAccessToken =
      this.storageService.getTokens()?.accessToken ?? "";

    try {
      // Retry transient failures with the SAME refresh token, quickly. If the
      // first attempt actually reached WorkOS (response lost, gateway 5xx after
      // the exchange, request timeout), the token is already spent; replaying
      // it inside the grace window returns the rotated tokens, replaying it
      // later is terminal. Deferring the retry by 90s guaranteed a sign-out.
      let response: Response | null = null;
      for (let attempt = 0; ; attempt += 1) {
        try {
          response = await fetch(`${apiUrl}/api/auth/token/refresh`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              // Gateway needs the current verified session to prove continuity
              // before it extends trusted capture provenance.
              Authorization: `Bearer ${currentAccessToken}`,
            },
            body: JSON.stringify({ refreshToken: latestRefreshToken }),
            signal: AbortSignal.timeout(this.refreshFetchTimeoutMs),
          });
        } catch (error) {
          response = null;
          console.error(
            `[Auth] Token refresh failed (network, attempt ${attempt + 1}):`,
            error
          );
        }

        if (response?.ok || response?.status === 401) break;
        if (response) {
          console.warn(
            `[Auth] /api/auth/token/refresh transient failure HTTP ${response.status} (attempt ${attempt + 1})`
          );
        }

        const delay = this.refreshRetryDelaysMs[attempt];
        if (delay === undefined || this.destroyed) break;
        await sleep(delay);
      }

      if (!response) {
        // Network error on every attempt - keep tokens, caller can retry
        return false;
      }

      if (!response.ok) {
        // 401 = refresh token invalid/expired (WorkOS says no)
        // 5xx / other 4xx = transient; do NOT force sign-in on one blip.
        if (response.status === 401) {
          console.warn(
            "[Auth] /api/auth/token/refresh returned 401 — refresh token rejected"
          );
          this.handleSessionExpired("refresh_with_token_401", true);
        } else {
          console.warn(
            `[Auth] /api/auth/token/refresh still failing after retries (HTTP ${response.status}); keeping tokens for retry`
          );
        }
        return false;
      }

      const data = (await response.json()) as {
        token: string;
        refreshToken?: string;
        user?: AuthUser;
        captureTrusted?: boolean;
        captureReauthRequired?: boolean;
        captureReauthReason?: string | null;
      };

      const expiresAt = parseJwtExpiry(data.token);
      const newTokens: AuthTokens = {
        accessToken: data.token,
        refreshToken: data.refreshToken ?? latestRefreshToken,
        expiresIn: expiresAt
          ? Math.floor((expiresAt - Date.now()) / 1000)
          : 7 * 24 * 60 * 60,
        expiresAt: expiresAt ?? undefined,
      };
      this.storageService.setTokens(newTokens);
      this.updateCaptureReadinessFromRefresh({
        captureTrusted: data.captureTrusted,
        captureReauthRequired: data.captureReauthRequired,
        captureReauthReason: data.captureReauthReason,
      });

      let updatedUser: AuthUser | undefined;
      if (data.user) {
        const existingUser = this.storageService.getUser();
        updatedUser = { ...existingUser, ...data.user };
        this.storageService.setUser(updatedUser);
        this.emit("userUpdated", { user: updatedUser });
        this.broadcastAuthUserUpdated(updatedUser);
      }
      void this.syncUserTimezone(data.token);

      this.persistBaseUrls();
      this.emit("sessionRefreshed", { tokens: newTokens, user: updatedUser });
      this.markAuthSuccess();
      console.log(
        "[Auth] Token refreshed successfully — next expiry in %ds",
        expiresAt
          ? Math.max(0, Math.round((expiresAt - Date.now()) / 1000))
          : -1
      );
      return true;
    } catch (error) {
      console.error("[Auth] Token refresh failed (network):", error);
      // Network error - keep tokens, caller can retry
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  async logout(): Promise<void> {
    // Clear validation cache
    this.lastValidationTime = 0;
    this.lastValidationResult = null;
    this.consecutiveAuthFailures = 0;
    const tokens = this.storageService.getTokens();

    this.stopRefreshTimer();

    if (tokens?.accessToken) {
      await this.revokeAccessToken(tokens.accessToken);
    }

    const currentUserId = this.storageService.getActiveAccountId();
    if (currentUserId) {
      this.storageService.removeAccount(currentUserId);
    } else {
      this.storageService.clearAll();
    }
    this.setCaptureAuthReadiness({ status: "unknown" });
    const nextUser = this.storageService.getUser();
    if (nextUser) {
      this.activateSwitchedAccount(nextUser);
      console.log("[Auth] Signed out account; switched to", nextUser.email);
      return;
    }

    this.emit("logout");
    this.broadcastLogout();
    console.log("[Auth] Logged out");
  }

  isAuthenticated(): boolean {
    return this.storageService.isAuthenticated();
  }

  getCurrentUser(): AuthUser | null {
    return this.storageService.getUser();
  }

  listAccounts(): StoredAccountSnapshot[] {
    return this.storageService.listAccounts();
  }

  switchAccount(userId: string): {
    success: boolean;
    error?: "unknown_account";
  } {
    if (this.storageService.getActiveAccountId() === userId) {
      return { success: true };
    }

    if (!this.storageService.switchAccount(userId)) {
      return { success: false, error: "unknown_account" };
    }

    const user = this.storageService.getUser();
    if (!user) {
      return { success: false, error: "unknown_account" };
    }

    this.activateSwitchedAccount(user);
    return { success: true };
  }

  /**
   * Capture callers can gate trusted-only actions without assuming a normal
   * authenticated desktop session has already been provenance-attested.
   */
  getCaptureAuthReadiness(): CaptureAuthReadiness {
    return this.captureAuthReadiness;
  }

  /**
   * Standard desktop audio recording remains available while attestation is
   * unavailable. Any path that would acquire trusted capture ownership (such
   * as a meeting bot) must opt in here and fail closed unless provenance was
   * established for this desktop session.
   */
  getCaptureEligibility(options: {
    requiresTrustedCaptureOwnership: boolean;
  }): CaptureEligibility {
    if (!options.requiresTrustedCaptureOwnership) {
      return { eligible: true };
    }

    if (this.captureAuthReadiness.status === "trusted") {
      return { eligible: true };
    }

    if (this.captureAuthReadiness.status === "reauthentication-required") {
      return {
        eligible: false,
        code: "CAPTURE_REAUTH_REQUIRED",
        message: tMain("Sign in again to continue with meeting capture."),
        reason: this.captureAuthReadiness.reason,
      };
    }

    return {
      eligible: false,
      code: "CAPTURE_AUTH_UNTRUSTED",
      message: tMain(
        "Sign in again to verify this desktop for meeting capture."
      ),
    };
  }

  updateUser(user: AuthUser): void {
    this.storageService.setUser(user);
  }

  private getDeviceTimezone(): string | null {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      return null;
    }
  }

  private async syncUserTimezone(accessToken: string): Promise<void> {
    const timezone = this.getDeviceTimezone();
    const existingUser = this.storageService.getUser();
    if (!shouldSyncDeviceTimezone(existingUser?.timezone, timezone)) return;

    try {
      const apiUrl = this.storageService.getResolvedApiUrl();
      const response = await fetch(`${apiUrl}/api/auth/timezone`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ timezone }),
      });

      if (!response.ok) {
        console.warn("[Auth] Failed to sync user timezone:", response.status);
        return;
      }

      if (existingUser) {
        this.storageService.setUser({ ...existingUser, timezone });
      }
    } catch (error) {
      console.warn("[Auth] Failed to sync user timezone:", error);
    }
  }

  getTokens(): AuthTokens | null {
    return this.storageService.getTokens();
  }

  async getFreshAccessToken(
    options: FreshAccessTokenOptions = {}
  ): Promise<string | null> {
    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      return null;
    }

    const expiresSoon =
      tokens.expiresAt != null && tokens.expiresAt - Date.now() < 2 * 60 * 1000;
    const refreshToken = this.storageService.getTokens()?.refreshToken;
    if (
      refreshToken &&
      (options.forceRefresh || expiresSoon) &&
      !this.destroyed
    ) {
      await this.refreshWithToken(refreshToken);
    }

    const freshTokens = this.storageService.getTokens();
    if (!freshTokens?.accessToken || isTokenExpired(freshTokens.expiresAt)) {
      return null;
    }

    return freshTokens.accessToken;
  }

  async initialize(): Promise<void> {
    console.log("[Auth] initialize: entered");
    if (this.isAuthenticated()) {
      const tokens = this.storageService.getTokens();
      if (tokens?.refreshToken && isTokenExpired(tokens.expiresAt)) {
        console.log(
          "[Auth] initialize: access token expired, refreshing first"
        );
        const refreshed = await this.refreshWithToken(tokens.refreshToken);
        if (refreshed) {
          this.startRefreshTimer();
        }
      }
      console.log("[Auth] initialize: validating existing session");
      await this.validateSession();
    }
    console.log("[Auth] initialize: completed");
  }

  handleSystemSuspend(): void {
    console.log("[Auth] System suspend — pausing refresh timer");
    this.stopRefreshTimer();
  }

  async handleSystemResume(): Promise<void> {
    const tokens = this.storageService.getTokens();
    if (!tokens?.refreshToken) {
      return;
    }

    console.log("[Auth] System resume — refreshing from stored refresh token");
    await this.refreshWithToken(tokens.refreshToken);
    // Wi-Fi is often still down right after wake. Re-arm the timer even when
    // the refresh failed so the 90s retry path keeps the session alive
    // instead of leaving it to the next API call to notice.
    if (this.storageService.getTokens()?.accessToken) {
      this.startRefreshTimer();
    }
  }

  private handleSessionExpired(reason: string, definitive = false): void {
    this.consecutiveAuthFailures += 1;
    console.warn(
      `[Auth] Session expiry signal (${reason}). Failure ${this.consecutiveAuthFailures}/${this.MAX_CONSECUTIVE_AUTH_FAILURES}.`
    );

    // Below the threshold, keep tokens and retry on a backoff. A single bad
    // response (WorkOS hiccup, 5xx, rate limit, clock skew) is not enough to
    // nuke the session and force the user back through sign-in.
    if (
      !definitive &&
      this.consecutiveAuthFailures < this.MAX_CONSECUTIVE_AUTH_FAILURES
    ) {
      this.stopRefreshTimer();
      const retryDelayMs = Math.min(
        30_000 * this.consecutiveAuthFailures,
        120_000
      );
      console.log(
        `[Auth] Holding session, retry refresh in ${retryDelayMs / 1000}s`
      );
      this.refreshTimer = timerRegistry.setTimeout(() => {
        this.refreshSession().catch((error) => {
          console.error("[Auth] Backoff refresh failed:", error);
        });
      }, retryDelayMs);
      this.refreshTimerType = "timeout";
      return;
    }

    console.error(
      definitive
        ? `[Auth] Session expired after definitive auth failure. Final reason: ${reason}. Forcing sign-in.`
        : `[Auth] Session expired after ${this.consecutiveAuthFailures} consecutive failures. Final reason: ${reason}. Forcing sign-in.`
    );
    this.consecutiveAuthFailures = 0;
    this.lastValidationTime = 0;
    this.lastValidationResult = null;
    const expiredUserId = this.storageService.getActiveAccountId();
    if (expiredUserId) {
      this.storageService.removeAccount(expiredUserId);
    } else {
      this.storageService.clearAll();
    }
    this.setCaptureAuthReadiness({ status: "unknown" });
    this.stopRefreshTimer();
    const nextUser = this.storageService.getUser();
    if (nextUser) {
      this.handleAuthError(
        "session_expired",
        "That account session expired. Switched to another saved account."
      );
      this.activateSwitchedAccount(nextUser);
      return;
    }

    this.handleAuthError(
      "session_expired",
      "Your session has expired. Please log in again."
    );
    this.emit("logout");
    this.broadcastLogout();
  }

  private markAuthSuccess(): void {
    if (this.consecutiveAuthFailures > 0) {
      console.log(
        `[Auth] Auth recovered after ${this.consecutiveAuthFailures} failure(s); resetting counter.`
      );
    }
    this.consecutiveAuthFailures = 0;
  }

  private getDesktopInstallationIdSha256(): string | null {
    const installationId =
      this.storageService.getOrCreateDesktopInstallationId();
    if (!installationId) return null;
    return createHash("sha256").update(installationId).digest("hex");
  }

  private updateCaptureReadinessFromExchange(input: {
    captureTrusted?: boolean;
    captureSetupUnavailable?: boolean;
    captureSetupRetry?: boolean;
  }): void {
    if (input.captureTrusted) {
      this.setCaptureAuthReadiness({ status: "trusted" });
      return;
    }

    if (input.captureSetupUnavailable || input.captureSetupRetry) {
      this.setCaptureAuthReadiness({
        status: "reauthentication-required",
        reason: "PROVENANCE_SETUP_UNAVAILABLE",
      });
      return;
    }

    this.setCaptureAuthReadiness({ status: "unknown" });
  }

  private updateCaptureReadinessFromRefresh(input: {
    captureTrusted?: boolean;
    captureReauthRequired?: boolean;
    captureReauthReason?: string | null;
  }): void {
    if (input.captureTrusted) {
      this.setCaptureAuthReadiness({ status: "trusted" });
      return;
    }

    if (input.captureReauthRequired) {
      this.setCaptureAuthReadiness({
        status: "reauthentication-required",
        reason: input.captureReauthReason ?? "PROVENANCE_REAUTH_REQUIRED",
      });
    }
  }

  private setCaptureAuthReadiness(next: CaptureAuthReadiness): void {
    const current = this.captureAuthReadiness;
    if (
      current.status === next.status &&
      (current.status !== "reauthentication-required" ||
        next.status !== "reauthentication-required" ||
        current.reason === next.reason)
    ) {
      return;
    }

    this.captureAuthReadiness = next;
    this.emit("captureReadinessChanged", next);
  }

  private startRefreshTimer(): void {
    this.stopRefreshTimer();
    if (this.destroyed) return;

    const tokens = this.storageService.getTokens();
    if (!tokens?.expiresAt) {
      console.log("[Auth] No expiresAt - scheduling refresh every 6h");
      const refreshInterval = 6 * 60 * 60 * 1000;
      this.refreshTimer = timerRegistry.setInterval(() => {
        this.refreshSession().catch(console.error);
      }, refreshInterval);
      this.refreshTimerType = "interval";
      return;
    }

    const timeUntilExpiry = tokens.expiresAt - Date.now() - 60000;
    console.log(
      "[Auth] Token expires in %ds, scheduling refresh in %ds",
      Math.round((tokens.expiresAt - Date.now()) / 1000),
      Math.max(0, Math.round(timeUntilExpiry / 1000))
    );

    const scheduleNextRefresh = (success: boolean): void => {
      if (success) {
        this.startRefreshTimer();
      } else {
        // Retry in 90s on failure (network etc) - don't lose the timer forever
        this.refreshTimer = timerRegistry.setTimeout(
          () =>
            this.refreshSession()
              .then(scheduleNextRefresh)
              .catch(console.error),
          90000
        );
        this.refreshTimerType = "timeout";
      }
    };

    if (timeUntilExpiry <= 0) {
      this.refreshSession().then(scheduleNextRefresh).catch(console.error);
      return;
    }

    this.refreshTimer = timerRegistry.setTimeout(() => {
      this.refreshSession().then(scheduleNextRefresh).catch(console.error);
    }, timeUntilExpiry);
    this.refreshTimerType = "timeout";
  }

  private stopRefreshTimer(): void {
    if (this.refreshTimer && this.refreshTimerType) {
      if (this.refreshTimerType === "interval") {
        timerRegistry.clearInterval(this.refreshTimer);
      } else {
        timerRegistry.clearTimeout(this.refreshTimer);
      }
      this.refreshTimer = null;
      this.refreshTimerType = null;
    }
  }

  private async revokeAccessToken(accessToken: string): Promise<void> {
    try {
      const response = await fetch(`${this.config.apiUrl}/api/auth/logout`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        console.warn(`[Auth] Logout endpoint returned HTTP ${response.status}`);
      }
    } catch (error) {
      console.warn(
        "[Auth] Logout endpoint failed; clearing local session",
        error
      );
    }
  }

  private activateSwitchedAccount(user: AuthUser): void {
    this.lastValidationTime = 0;
    this.lastValidationResult = null;
    this.consecutiveAuthFailures = 0;
    this.setCaptureAuthReadiness({ status: "unknown" });
    this.startRefreshTimer();
    this.emit("accountSwitched", { user });
    this.broadcastAccountSwitched(user);
  }

  private broadcastAuthSuccess(
    user: AuthUser,
    googleConnected?: boolean
  ): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_LOGIN, {
        user,
        googleConnected,
      });
    });
  }

  private broadcastAuthUserUpdated(user: AuthUser): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_USER_UPDATED, { user });
    });
  }

  private broadcastAccountSwitched(user: AuthUser): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_ACCOUNT_SWITCHED, { user });
    });
  }

  private broadcastAuthError(error: string, message: string): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_ERROR, { error, message });
    });
  }

  private broadcastLogout(): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_LOGOUT);
    });
  }

  hasPendingRefresh(): boolean {
    return this.refreshPromise !== null;
  }

  /**
   * Resolve once any in-flight token refresh has persisted (or the timeout
   * elapses). Quitting mid-refresh leaves an already-rotated refresh token on
   * disk, which is rejected on the next launch.
   */
  async waitForPendingRefresh(timeoutMs: number): Promise<void> {
    const pending = this.refreshPromise;
    if (!pending) return;
    await Promise.race([pending.catch(() => undefined), sleep(timeoutMs)]);
  }

  destroy(): void {
    this.destroyed = true;
    this.stopRefreshTimer();
    this.removeAllListeners();
  }
}

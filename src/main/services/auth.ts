import { shell, BrowserWindow } from "electron";
import { EventEmitter } from "node:events";
import type { AuthUser, AuthTokens } from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import type { StorageService } from "./storage";
import { timerRegistry } from "../utils/timer-registry";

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
  authenticated: [
    { user: AuthUser; tokens: AuthTokens; googleConnected?: boolean },
  ];
  logout: [];
  authError: [{ error: string; message: string }];
  sessionRefreshed: [{ tokens: AuthTokens }];
};

interface SessionResponse {
  user: AuthUser;
}

interface RefreshResponse {
  user: AuthUser;
  token?: string;
}

interface AuthConfig {
  apiUrl: string;
}

export class AuthService extends EventEmitter<AuthEvents> {
  private config: AuthConfig;
  private storageService: StorageService;
  private refreshTimer: NodeJS.Timeout | null = null;
  private refreshTimerType: "interval" | "timeout" | null = null;
  private isRefreshing = false;
  // Cache validateSession results to prevent excessive calls
  // 60 second cache - validateSession is expensive (network call to gateway)
  // Only needs to run on startup and navigation changes, not frequently
  private lastValidationTime: number = 0;
  private lastValidationResult: boolean | null = null;
  private validationCacheMs: number = 60000; // Cache for 60 seconds

  constructor(storageService: StorageService) {
    super();
    this.storageService = storageService;
    this.config = {
      apiUrl: storageService.getResolvedApiUrl(),
    };
  }

  /** Persist API/WS base URLs so next launch (e.g. from Dock) uses them when env is not set. */
  private persistBaseUrls(): void {
    this.storageService.setApiBaseUrl(this.config.apiUrl);
    if (process.env.COLLABUTE_WS_URL) {
      this.storageService.setWsBaseUrl(process.env.COLLABUTE_WS_URL);
    }
  }

  async login(): Promise<void> {
    const loginUrl = `${this.config.apiUrl}/api/auth/desktop/login`;
    await shell.openExternal(loginUrl);
  }

  handleAuthCallback(url: string): void {
    try {
      const parsed = new URL(url);

      if (
        parsed.protocol !== "collabute:" ||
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

      const token = params.get("token");
      const refreshToken = params.get("refresh_token");
      const userInfo = params.get("user");
      const googleConnected = params.get("google_connected") === "true";

      if (!token) {
        this.handleAuthError(
          "no_token",
          "No token received from authentication"
        );
        return;
      }

      let user: AuthUser | null = null;
      if (userInfo) {
        try {
          const decoded = Buffer.from(userInfo, "base64url").toString("utf-8");
          user = JSON.parse(decoded) as AuthUser;
        } catch {
          // Will fetch user from API instead
        }
      }

      const expiresAt = parseJwtExpiry(token);
      const tokens: AuthTokens = {
        accessToken: token,
        refreshToken: refreshToken ?? undefined,
        expiresIn: expiresAt
          ? Math.floor((expiresAt - Date.now()) / 1000)
          : 7 * 24 * 60 * 60,
        expiresAt: expiresAt ?? undefined,
      };
      this.storageService.setTokens(tokens);

      if (user) {
        this.storageService.setUser(user);
        this.persistBaseUrls();
        this.emit("authenticated", { user, tokens, googleConnected });
        this.broadcastAuthSuccess(user, tokens, googleConnected);
        this.startRefreshTimer();
        console.log("[Auth] Logged in:", user.email);
      } else {
        this.validateSession().catch(console.error);
      }
    } catch (parseError) {
      console.error("[Auth] Failed to parse callback:", parseError);
      this.handleAuthError(
        "parse_error",
        "Failed to parse authentication callback"
      );
    }
  }

  private handleAuthError(error: string, message: string): void {
    console.error("[Auth] Error:", error, message);
    this.broadcastAuthError(error, message);
    this.emit("authError", { error, message });
  }

  async validateSession(): Promise<boolean> {
    // Debounce/cache validation calls to prevent excessive IPC spam
    const now = Date.now();
    if (
      this.lastValidationResult !== null &&
      now - this.lastValidationTime < this.validationCacheMs
    ) {
      return this.lastValidationResult;
    }

    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      // No tokens - clear any stale user data and return false
      this.storageService.clearUser();
      this.lastValidationTime = now;
      this.lastValidationResult = false;
      return false;
    }

    try {
      const response = await fetch(`${this.config.apiUrl}/api/auth/session`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        // Session invalid - clear all auth data
        if (response.status === 401) {
          this.handleSessionExpired();
        } else {
          // Other errors also mean session is invalid
          this.storageService.clearAll();
          this.stopRefreshTimer();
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
        this.handleSessionExpired();
        return false;
      }

      // Session is valid - update user data
      // NOTE: Do NOT broadcast AUTH_LOGIN here - that should only happen on actual login
      // (from handleAuthCallback). Broadcasting here causes an infinite loop:
      // validateSession -> broadcast AUTH_LOGIN -> onLogin sets user ->
      // useEffect re-runs -> initialize() -> validateSession again
      this.storageService.setUser(data.user);
      this.persistBaseUrls();
      this.emit("authenticated", { user: data.user, tokens });
      this.startRefreshTimer();
      this.lastValidationTime = now;
      this.lastValidationResult = true;
      return true;
    } catch (error) {
      console.error("[Auth] Session validation failed:", error);
      // Network or other errors - clear auth state for security
      this.storageService.clearAll();
      this.stopRefreshTimer();
      this.lastValidationTime = now;
      this.lastValidationResult = false;
      return false;
    }
  }

  async refreshSession(): Promise<boolean> {
    if (this.isRefreshing) return false;

    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      return false;
    }

    if (isTokenExpired(tokens.expiresAt)) {
      if (tokens.refreshToken) {
        return this.refreshWithToken(tokens.refreshToken);
      }
      this.handleSessionExpired();
      return false;
    }

    this.isRefreshing = true;

    try {
      const response = await fetch(
        `${this.config.apiUrl}/api/auth/session/refresh`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          if (tokens.refreshToken) {
            this.isRefreshing = false;
            return this.refreshWithToken(tokens.refreshToken);
          }
          this.handleSessionExpired();
        }
        return false;
      }

      const data = (await response.json()) as RefreshResponse;

      if (data.token) {
        const expiresAt = parseJwtExpiry(data.token);
        const newTokens: AuthTokens = {
          accessToken: data.token,
          refreshToken: tokens.refreshToken,
          expiresIn: expiresAt
            ? Math.floor((expiresAt - Date.now()) / 1000)
            : tokens.expiresIn,
          expiresAt: expiresAt ?? undefined,
        };
        this.storageService.setTokens(newTokens);
        this.emit("sessionRefreshed", { tokens: newTokens });
      }

      this.storageService.setUser(data.user);
      this.persistBaseUrls();
      return true;
    } catch (error) {
      console.error("[Auth] Session refresh failed:", error);
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  private async refreshWithToken(refreshToken: string): Promise<boolean> {
    this.isRefreshing = true;

    try {
      const response = await fetch(
        `${this.config.apiUrl}/api/auth/token/refresh`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ refreshToken }),
        }
      );

      if (!response.ok) {
        this.handleSessionExpired();
        return false;
      }

      const data = (await response.json()) as {
        token: string;
        refreshToken?: string;
        user?: AuthUser;
      };

      const expiresAt = parseJwtExpiry(data.token);
      const newTokens: AuthTokens = {
        accessToken: data.token,
        refreshToken: data.refreshToken ?? refreshToken,
        expiresIn: expiresAt
          ? Math.floor((expiresAt - Date.now()) / 1000)
          : 7 * 24 * 60 * 60,
        expiresAt: expiresAt ?? undefined,
      };
      this.storageService.setTokens(newTokens);

      if (data.user) {
        this.storageService.setUser(data.user);
      }

      this.persistBaseUrls();
      this.emit("sessionRefreshed", { tokens: newTokens });
      console.log("[Auth] Token refreshed successfully");
      return true;
    } catch (error) {
      console.error("[Auth] Token refresh failed:", error);
      this.handleSessionExpired();
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  async logout(): Promise<void> {
    // Clear validation cache
    this.lastValidationTime = 0;
    this.lastValidationResult = null;
    const tokens = this.storageService.getTokens();

    this.stopRefreshTimer();

    if (tokens?.accessToken) {
      fetch(`${this.config.apiUrl}/api/auth/logout`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      }).catch(() => {});
    }

    this.storageService.clearAll();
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

  updateUser(user: AuthUser): void {
    this.storageService.setUser(user);
  }

  getTokens(): AuthTokens | null {
    return this.storageService.getTokens();
  }

  async initialize(): Promise<void> {
    if (this.isAuthenticated()) {
      await this.validateSession();
    }
  }

  private handleSessionExpired(): void {
    // Clear validation cache
    this.lastValidationTime = 0;
    this.lastValidationResult = null;
    this.storageService.clearAll();
    this.stopRefreshTimer();
    this.handleAuthError(
      "session_expired",
      "Your session has expired. Please log in again."
    );
    this.broadcastLogout();
  }

  private startRefreshTimer(): void {
    this.stopRefreshTimer();

    const tokens = this.storageService.getTokens();
    if (!tokens?.expiresAt) {
      const refreshInterval = 6 * 60 * 60 * 1000;
      this.refreshTimer = timerRegistry.setInterval(() => {
        this.refreshSession().catch(console.error);
      }, refreshInterval);
      this.refreshTimerType = "interval";
      return;
    }

    const timeUntilExpiry = tokens.expiresAt - Date.now() - 60000;

    if (timeUntilExpiry <= 0) {
      this.refreshSession().catch(console.error);
      return;
    }

    this.refreshTimer = timerRegistry.setTimeout(() => {
      this.refreshSession()
        .then((success) => {
          if (success) {
            this.startRefreshTimer();
          }
        })
        .catch(console.error);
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

  private broadcastAuthSuccess(
    user: AuthUser,
    tokens: AuthTokens,
    googleConnected?: boolean
  ): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUTH_LOGIN, {
        user,
        tokens,
        googleConnected,
      });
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

  destroy(): void {
    this.stopRefreshTimer();
    this.removeAllListeners();
  }
}

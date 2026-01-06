import { shell, BrowserWindow } from "electron";
import { EventEmitter } from "node:events";
import type { AuthUser, AuthTokens } from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import type { StorageService } from "./storage";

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
  private isRefreshing = false;

  constructor(storageService: StorageService) {
    super();
    this.storageService = storageService;
    this.config = {
      apiUrl: process.env.COLLABUTE_API_URL ?? "http://localhost:8080",
    };
  }

  /**
   * Start login flow - opens browser to WorkOS AuthKit
   */
  async login(): Promise<void> {
    const loginUrl = `${this.config.apiUrl}/api/auth/desktop/login`;
    console.log("[AuthService] Opening login URL:", loginUrl);
    await shell.openExternal(loginUrl);
  }

  /**
   * Handle the deep link callback from authentication
   * URL format: collabute://auth/callback?token=...&user=...
   * or: collabute://auth/callback?error=...&message=...
   */
  handleAuthCallback(url: string): void {
    console.log("[AuthService] Handling auth callback URL:", url);

    try {
      const parsed = new URL(url);
      console.log("[AuthService] Parsed URL:", {
        protocol: parsed.protocol,
        host: parsed.host,
        pathname: parsed.pathname,
        search: parsed.search,
      });

      if (parsed.protocol !== "collabute:") {
        console.log("[AuthService] Invalid protocol, ignoring");
        return;
      }
      if (parsed.host !== "auth") {
        console.log("[AuthService] Invalid host, ignoring");
        return;
      }
      if (parsed.pathname !== "/callback") {
        console.log("[AuthService] Invalid pathname, ignoring");
        return;
      }

      const params = parsed.searchParams;
      const error = params.get("error");
      const errorMessage = params.get("message");

      if (error) {
        console.log("[AuthService] Auth error received:", error, errorMessage);
        this.handleAuthError(error, errorMessage ?? "Authentication failed");
        return;
      }

      const token = params.get("token");
      const userInfo = params.get("user");
      const googleConnected = params.get("google_connected") === "true";

      console.log("[AuthService] Token received:", token ? "yes" : "no");
      console.log("[AuthService] User info received:", userInfo ? "yes" : "no");

      if (!token) {
        this.handleAuthError(
          "no_token",
          "No token received from authentication",
        );
        return;
      }

      // Decode user info if provided
      let user: AuthUser | null = null;
      if (userInfo) {
        try {
          // Handle both base64 and base64url encoding
          const decoded = Buffer.from(userInfo, "base64url").toString("utf-8");
          console.log("[AuthService] Decoded user info:", decoded);
          user = JSON.parse(decoded) as AuthUser;
        } catch (decodeError) {
          console.error(
            "[AuthService] Failed to decode user info:",
            decodeError,
          );
          // Will fetch user from API instead
        }
      }

      // Store token
      const tokens: AuthTokens = {
        accessToken: token,
        expiresIn: 7 * 24 * 60 * 60, // 7 days default
      };
      this.storageService.setTokens(tokens);
      console.log("[AuthService] Token stored successfully");

      if (user) {
        this.storageService.setUser(user);
        this.emit("authenticated", { user, tokens, googleConnected });
        this.broadcastAuthSuccess(user, tokens, googleConnected);
        this.startRefreshTimer();
        console.log(
          "[AuthService] Auth complete with user:",
          user.email,
          "Google:",
          googleConnected,
        );
      } else {
        // Fetch user from API
        console.log("[AuthService] Fetching user from API...");
        this.validateSession().catch(console.error);
      }
    } catch (parseError) {
      console.error(
        "[AuthService] Failed to parse auth callback URL:",
        parseError,
      );
      console.error("[AuthService] Original URL:", url);
      this.handleAuthError(
        "parse_error",
        "Failed to parse authentication callback",
      );
    }
  }

  /**
   * Handle auth errors safely (doesn't throw if no listeners)
   */
  private handleAuthError(error: string, message: string): void {
    console.error("[AuthService] Auth error:", error, message);
    this.broadcastAuthError(error, message);
    // Use 'authError' instead of 'error' to avoid Node.js special handling
    this.emit("authError", { error, message });
  }

  /**
   * Validate current session with backend
   */
  async validateSession(): Promise<boolean> {
    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
      console.log("[AuthService] validateSession: No token available");
      return false;
    }

    try {
      console.log(
        "[AuthService] validateSession: Calling",
        `${this.config.apiUrl}/api/auth/session`,
      );
      const response = await fetch(`${this.config.apiUrl}/api/auth/session`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      console.log(
        "[AuthService] validateSession: Response status",
        response.status,
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.log("[AuthService] validateSession: Error response", errorText);
        if (response.status === 401) {
          console.log(
            "[AuthService] validateSession: Session expired, clearing tokens",
          );
          this.handleSessionExpired();
        }
        return false;
      }

      const data = (await response.json()) as SessionResponse;
      console.log(
        "[AuthService] validateSession: Response data",
        JSON.stringify(data),
      );
      this.storageService.setUser(data.user);
      this.emit("authenticated", { user: data.user, tokens });
      this.broadcastAuthSuccess(data.user, tokens);
      this.startRefreshTimer();
      console.log("[AuthService] Session validated for:", data.user.email);
      return true;
    } catch (error) {
      console.error("[AuthService] Session validation failed:", error);
      return false;
    }
  }

  /**
   * Refresh the session token before it expires
   */
  async refreshSession(): Promise<boolean> {
    if (this.isRefreshing) return false;

    const tokens = this.storageService.getTokens();
    if (!tokens?.accessToken) {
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
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          this.handleSessionExpired();
        }
        return false;
      }

      const data = (await response.json()) as RefreshResponse;

      if (data.token) {
        const newTokens: AuthTokens = {
          accessToken: data.token,
          expiresIn: tokens.expiresIn,
        };
        this.storageService.setTokens(newTokens);
        this.emit("sessionRefreshed", { tokens: newTokens });
      }

      this.storageService.setUser(data.user);
      return true;
    } catch (error) {
      console.error("[AuthService] Session refresh failed:", error);
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  /**
   * Logout the current user
   */
  async logout(): Promise<void> {
    const tokens = this.storageService.getTokens();

    this.stopRefreshTimer();

    // Notify backend (optional, fire and forget)
    if (tokens?.accessToken) {
      fetch(`${this.config.apiUrl}/api/auth/logout`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      }).catch(() => {
        // Ignore logout API errors
      });
    }

    this.storageService.clearAll();
    this.emit("logout");
    this.broadcastLogout();
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return this.storageService.isAuthenticated();
  }

  /**
   * Get current user
   */
  getCurrentUser(): AuthUser | null {
    return this.storageService.getUser();
  }

  /**
   * Get current tokens
   */
  getTokens(): AuthTokens | null {
    return this.storageService.getTokens();
  }

  /**
   * Initialize auth state on app start
   */
  async initialize(): Promise<void> {
    console.log("[AuthService] Initializing...");
    const tokens = this.storageService.getTokens();
    const user = this.storageService.getUser();

    console.log("[AuthService] Stored tokens:", tokens ? "yes" : "no");
    console.log("[AuthService] Stored user:", user?.email ?? "none");

    if (this.isAuthenticated()) {
      console.log("[AuthService] Token found, validating session...");
      const valid = await this.validateSession();
      console.log("[AuthService] Session valid:", valid);
    } else {
      console.log("[AuthService] No valid token found");
    }
  }

  private handleSessionExpired(): void {
    this.storageService.clearAll();
    this.stopRefreshTimer();
    this.handleAuthError(
      "session_expired",
      "Your session has expired. Please log in again.",
    );
    this.broadcastLogout();
  }

  private startRefreshTimer(): void {
    this.stopRefreshTimer();

    // Refresh token 1 hour before expiry (or every 6 hours if long-lived)
    const refreshInterval = 6 * 60 * 60 * 1000; // 6 hours

    this.refreshTimer = setInterval(() => {
      this.refreshSession().catch(console.error);
    }, refreshInterval);
  }

  private stopRefreshTimer(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private broadcastAuthSuccess(
    user: AuthUser,
    tokens: AuthTokens,
    googleConnected?: boolean,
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

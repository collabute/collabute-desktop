import { safeStorage, app } from "electron";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { AuthTokens, AuthUser } from "../../shared/types";

const STORAGE_FILE = "secure-storage.json";
const TOKEN_KEY = "auth_tokens";
const USER_KEY = "auth_user";
const API_BASE_URL_KEY = "api_base_url";
const WS_BASE_URL_KEY = "ws_base_url";
// This remains local to the desktop installation. Callers must derive a
// one-way hash before it crosses a process or network boundary.
const DESKTOP_INSTALLATION_ID_KEY = "desktop_installation_id";

const DEFAULT_API_URL = "http://localhost:8080";
const DEFAULT_WS_URL = "http://localhost:8080";

interface StorageData {
  [key: string]: string;
}

export class StorageService {
  private storagePath: string;
  private cache: StorageData = {};

  constructor() {
    const userDataPath = app.getPath("userData");
    this.storagePath = join(userDataPath, STORAGE_FILE);
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (existsSync(this.storagePath)) {
        const data = readFileSync(this.storagePath, "utf-8");
        this.cache = JSON.parse(data);
      }
    } catch {
      this.cache = {};
    }
  }

  private saveToDisk(): void {
    try {
      const dir = app.getPath("userData");
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(this.storagePath, JSON.stringify(this.cache, null, 2));
    } catch (error) {
      console.error("Failed to save storage:", error);
    }
  }

  private encrypt(value: string): string {
    if (!safeStorage.isEncryptionAvailable()) {
      return Buffer.from(value).toString("base64");
    }
    const encrypted = safeStorage.encryptString(value);
    return encrypted.toString("base64");
  }

  private decrypt(encrypted: string): string {
    const buffer = Buffer.from(encrypted, "base64");
    if (!safeStorage.isEncryptionAvailable()) {
      return buffer.toString("utf-8");
    }
    return safeStorage.decryptString(buffer);
  }

  setSecure(key: string, value: string): void {
    this.cache[key] = this.encrypt(value);
    this.saveToDisk();
  }

  getSecure(key: string): string | null {
    const encrypted = this.cache[key];
    if (!encrypted) {
      return null;
    }
    try {
      return this.decrypt(encrypted);
    } catch {
      return null;
    }
  }

  remove(key: string): void {
    delete this.cache[key];
    this.saveToDisk();
  }

  clear(): void {
    this.cache = {};
    this.saveToDisk();
  }

  setTokens(tokens: AuthTokens): void {
    this.setSecure(TOKEN_KEY, JSON.stringify(tokens));
  }

  getTokens(): AuthTokens | null {
    const data = this.getSecure(TOKEN_KEY);
    if (!data) {
      return null;
    }
    try {
      return JSON.parse(data) as AuthTokens;
    } catch {
      return null;
    }
  }

  clearTokens(): void {
    this.remove(TOKEN_KEY);
  }

  setUser(user: AuthUser): void {
    this.setSecure(USER_KEY, JSON.stringify(user));
  }

  getUser(): AuthUser | null {
    const data = this.getSecure(USER_KEY);
    if (!data) {
      return null;
    }
    try {
      return JSON.parse(data) as AuthUser;
    } catch {
      return null;
    }
  }

  clearUser(): void {
    this.remove(USER_KEY);
  }

  clearAll(): void {
    this.clearTokens();
    this.clearUser();
  }

  /**
   * Check if tokens exist in storage.
   * NOTE: This only checks token existence, NOT validity.
   * Always call validateSession() to verify tokens are still valid with WorkOS.
   */
  isAuthenticated(): boolean {
    const tokens = this.getTokens();
    return tokens !== null && tokens.accessToken.length > 0;
  }

  // Resolved base URLs: env (baked or shell) → stored → default. Used so Dock/Applications
  // launch works when env is not set (stored from previous successful auth).
  getResolvedApiUrl(): string {
    if (process.env.COLLABUTE_API_URL) {
      return process.env.COLLABUTE_API_URL;
    }

    // In local development, prefer local gateway unless explicitly overridden.
    // This prevents stale persisted cloud URLs from causing hard-to-debug timeouts.
    if (!app.isPackaged || process.env.NODE_ENV === "development") {
      return DEFAULT_API_URL;
    }

    return this.getSecure(API_BASE_URL_KEY) ?? DEFAULT_API_URL;
  }

  getResolvedWsUrl(): string {
    if (process.env.COLLABUTE_WS_URL) {
      return process.env.COLLABUTE_WS_URL;
    }

    // Mirror API URL behavior in development for consistent local routing.
    if (!app.isPackaged || process.env.NODE_ENV === "development") {
      return DEFAULT_WS_URL;
    }

    return this.getSecure(WS_BASE_URL_KEY) ?? DEFAULT_WS_URL;
  }

  getStoredApiUrl(): string | null {
    return this.getSecure(API_BASE_URL_KEY);
  }

  getStoredWsUrl(): string | null {
    return this.getSecure(WS_BASE_URL_KEY);
  }

  setApiBaseUrl(url: string): void {
    this.setSecure(API_BASE_URL_KEY, url);
  }

  setWsBaseUrl(url: string): void {
    this.setSecure(WS_BASE_URL_KEY, url);
  }

  /**
   * Returns the stable, opaque installation secret used to bind desktop
   * capture provenance. This secret is only eligible for use when Electron's
   * OS-backed encryption is available. Unlike general preference storage, an
   * attestation secret must never fall back to reversible base64 on hosts
   * without a keychain.
   */
  getOrCreateDesktopInstallationId(): string | null {
    if (!safeStorage.isEncryptionAvailable()) {
      // Remove a value written by an older client rather than retaining an
      // installation secret that we cannot protect at rest. Normal desktop
      // authentication remains available; only provenance-bound capture is
      // unavailable until OS-backed encryption can be used.
      if (this.cache[DESKTOP_INSTALLATION_ID_KEY]) {
        this.remove(DESKTOP_INSTALLATION_ID_KEY);
      }
      return null;
    }

    const existing = this.getSecure(DESKTOP_INSTALLATION_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{43}$/.test(existing)) {
      return existing;
    }

    const installationId = randomBytes(32).toString("base64url");
    // This is an app-local random secret, not a hardware identifier or a
    // fingerprint, and it survives logout.
    this.setSecure(DESKTOP_INSTALLATION_ID_KEY, installationId);
    return installationId;
  }
}

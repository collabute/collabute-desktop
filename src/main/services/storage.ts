import { safeStorage, app } from "electron";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { AuthTokens, AuthUser } from "../../shared/types";

const STORAGE_FILE = "secure-storage.json";
const TOKEN_KEY = "auth_tokens";
const USER_KEY = "auth_user";
const API_BASE_URL_KEY = "api_base_url";
const WS_BASE_URL_KEY = "ws_base_url";

const DEFAULT_API_URL = "http://localhost:8080";
const DEFAULT_WS_URL = "http://localhost:3001";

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

}

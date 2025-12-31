# Authentication Architecture

This document describes the authentication system used in the Collabute Desktop application.

## Overview

Collabute Desktop implements OAuth 2.0-style authentication using **WorkOS AuthKit** as the identity provider. The authentication flow uses a custom deep link protocol (`collabute://`) to receive authentication callbacks from the browser.

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Desktop App    │     │    Browser      │     │  Backend API    │
│  (Electron)     │     │                 │     │  (Gateway)      │
└────────┬────────┘     └────────┬────────┘     └────────┬────────┘
         │                       │                       │
         │  1. Open login URL    │                       │
         │──────────────────────>│                       │
         │                       │  2. Redirect to WorkOS│
         │                       │──────────────────────>│
         │                       │                       │
         │                       │  3. User authenticates│
         │                       │<─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│
         │                       │                       │
         │  4. Deep link callback│                       │
         │<──────────────────────│                       │
         │  collabute://auth/callback?token=...          │
         │                       │                       │
         │  5. Validate session  │                       │
         │──────────────────────────────────────────────>│
         │                       │                       │
         │  6. Session confirmed │                       │
         │<──────────────────────────────────────────────│
         │                       │                       │
```

## Token Types and Storage

### AuthTokens Interface

```typescript
interface AuthTokens {
  accessToken: string; // JWT or opaque token for API calls
  expiresIn: number; // Expiration time in seconds (default: 604800 = 7 days)
}
```

### AuthUser Interface

```typescript
interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  organizationId: string | null;
}
```

### Storage Details

| Property       | Value                                      |
| -------------- | ------------------------------------------ |
| **Location**   | `<userData>/secure-storage.json`           |
| **Encryption** | Electron's `safeStorage` API (OS keychain) |
| **Fallback**   | Base64 encoding if encryption unavailable  |
| **Token Key**  | `auth_tokens`                              |
| **User Key**   | `auth_user`                                |

The `StorageService` class handles all secure storage operations:

```typescript
// Setting tokens (encrypted automatically)
storageService.setTokens({ accessToken: "...", expiresIn: 604800 });

// Getting tokens (decrypted automatically)
const tokens = storageService.getTokens();

// Clearing all auth data
storageService.clearAll();
```

## Login Flow

### Step-by-Step Sequence

1. **User initiates login** - Clicks "Sign in with WorkOS" in the renderer
2. **Renderer calls IPC** - `window.collabute.auth.login()` triggers `auth:login-start`
3. **Main process opens browser** - Navigates to `{apiUrl}/api/auth/desktop/login`
4. **User authenticates** - Completes WorkOS AuthKit flow in browser
5. **Backend redirects** - Sends deep link: `collabute://auth/callback?token=...&user=...`
6. **Electron handles deep link** - Via `app.on('open-url', ...)` (macOS) or `second-instance` event (Windows/Linux)
7. **AuthService processes callback** - Extracts token, decodes user info
8. **Credentials stored** - Token encrypted and saved to disk
9. **UI updated** - Login event broadcast to all renderer windows

### Deep Link Format

**Success:**

```
collabute://auth/callback?token=<accessToken>&user=<base64url-encoded-user-json>
```

**Error:**

```
collabute://auth/callback?error=<error_code>&message=<error_message>
```

### Deep Link Registration

The app registers as the handler for `collabute://` protocol on startup:

```typescript
// Development mode
app.setAsDefaultProtocolClient("collabute", process.execPath, [
  path.resolve(process.argv[1]),
]);

// Production mode
app.setAsDefaultProtocolClient("collabute");
```

## API Authentication

### HTTP Requests

All API clients use **Bearer token authentication** via the `Authorization` header:

```typescript
private get headers(): HeadersInit {
  return {
    Authorization: `Bearer ${this.config.token}`,
    'Content-Type': 'application/json',
  };
}
```

### API Endpoints

| Client             | Endpoints                                                            | File                                          |
| ------------------ | -------------------------------------------------------------------- | --------------------------------------------- |
| `MeetingApiClient` | `/api/meetings/*`                                                    | `src/main/services/api/meeting-api-client.ts` |
| `QAClient`         | `/api/meetings/{id}/qa/*`                                            | `src/main/services/api/qa-client.ts`          |
| `AuthService`      | `/api/auth/session`, `/api/auth/session/refresh`, `/api/auth/logout` | `src/main/services/auth.ts`                   |

### WebSocket Authentication

Socket.IO connections pass the token in the `auth` option:

```typescript
this.socket = io(wsUrl, {
  transports: ["websocket", "polling"],
  auth: { token: config.token },
  reconnection: true,
  reconnectionAttempts: 5,
});
```

## Session Management

### Initialization

On app startup, `AuthService.initialize()`:

1. Checks if tokens exist in storage
2. Validates session with `GET /api/auth/session`
3. If valid, emits `authenticated` event and starts refresh timer
4. If 401 response, clears tokens and emits `session_expired` error

```typescript
async initialize(): Promise<void> {
  const tokens = this.storageService.getTokens();
  if (this.isAuthenticated()) {
    await this.validateSession();
  }
}
```

### Token Refresh

- **Interval**: Every 6 hours
- **Endpoint**: `GET /api/auth/session/refresh`
- **Behavior**: If a new token is returned, it replaces the stored token

```typescript
private startRefreshTimer(): void {
  const refreshInterval = 6 * 60 * 60 * 1000; // 6 hours
  this.refreshTimer = setInterval(() => {
    this.refreshSession();
  }, refreshInterval);
}
```

### Session Expiry

When a 401 response is received:

1. All tokens are cleared from storage
2. Refresh timer is stopped
3. `session_expired` error is emitted
4. Logout is broadcast to all windows

## Logout Flow

1. **Renderer calls** `window.collabute.auth.logout()`
2. **Main process**:
   - Stops the refresh timer
   - Sends fire-and-forget `GET /api/auth/logout` to backend
   - Clears all tokens from secure storage
   - Emits `logout` event
   - Broadcasts logout to all windows

```typescript
async logout(): Promise<void> {
  const tokens = this.storageService.getTokens();
  this.stopRefreshTimer();

  // Notify backend (fire and forget)
  if (tokens?.accessToken) {
    fetch(`${this.config.apiUrl}/api/auth/logout`, {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    }).catch(() => {});
  }

  this.storageService.clearAll();
  this.emit('logout');
  this.broadcastLogout();
}
```

## IPC Channels

### Request Channels (Renderer → Main)

| Channel                 | Handler                         | Description               |
| ----------------------- | ------------------------------- | ------------------------- |
| `auth:login-start`      | `authService.login()`           | Opens browser for login   |
| `auth:logout`           | `authService.logout()`          | Logs out user             |
| `auth:get-token`        | `authService.getTokens()`       | Returns current tokens    |
| `auth:get-user`         | `authService.getCurrentUser()`  | Returns current user      |
| `auth:is-authenticated` | `authService.isAuthenticated()` | Returns auth status       |
| `auth:validate-session` | `authService.validateSession()` | Forces session validation |
| `auth:refresh-session`  | `authService.refreshSession()`  | Forces token refresh      |

### Event Channels (Main → Renderer)

| Channel       | Payload                                  | Description         |
| ------------- | ---------------------------------------- | ------------------- |
| `auth:login`  | `{ user: AuthUser, tokens: AuthTokens }` | Successful login    |
| `auth:logout` | -                                        | User logged out     |
| `auth:error`  | `{ error: string, message: string }`     | Auth error occurred |

## Renderer API

The preload script exposes `window.collabute.auth`:

```typescript
interface AuthAPI {
  // Actions
  login(): Promise<{ success: boolean }>;
  logout(): Promise<{ success: boolean }>;

  // Queries
  getToken(): Promise<AuthTokens | null>;
  getUser(): Promise<AuthUser | null>;
  isAuthenticated(): Promise<boolean>;
  validateSession(): Promise<boolean>;
  refreshSession(): Promise<boolean>;

  // Event subscriptions
  onLogin(
    callback: (data: { user: AuthUser; tokens: AuthTokens }) => void,
  ): UnsubscribeFn;
  onLogout(callback: () => void): UnsubscribeFn;
  onError(
    callback: (error: { error: string; message: string }) => void,
  ): UnsubscribeFn;
}
```

### Usage Example

```typescript
// Check auth state on mount
useEffect(() => {
  async function checkAuth() {
    const [user, authenticated] = await Promise.all([
      window.collabute.auth.getUser(),
      window.collabute.auth.isAuthenticated(),
    ]);
    setUser(user);
    setIsAuthenticated(authenticated);
  }
  checkAuth();

  // Subscribe to auth events
  const unsubLogin = window.collabute.auth.onLogin(({ user }) => {
    setUser(user);
    setIsAuthenticated(true);
  });

  const unsubLogout = window.collabute.auth.onLogout(() => {
    setUser(null);
    setIsAuthenticated(false);
  });

  return () => {
    unsubLogin();
    unsubLogout();
  };
}, []);
```

## Security Considerations

| Measure                  | Implementation                                                        |
| ------------------------ | --------------------------------------------------------------------- |
| **Secure Storage**       | Tokens encrypted via Electron `safeStorage` (OS keychain integration) |
| **Context Isolation**    | Renderer runs with `contextIsolation: true`                           |
| **Sandbox Mode**         | Renderer runs with `sandbox: true`                                    |
| **No Node Integration**  | `nodeIntegration: false` prevents direct Node.js access               |
| **Deep Link Validation** | Protocol, host, and path are all verified before processing           |
| **Bearer Token**         | Standard OAuth 2.0 Bearer token authentication                        |
| **HTTPS**                | All API calls should use HTTPS in production                          |

## File Reference

| File                                                 | Purpose                            |
| ---------------------------------------------------- | ---------------------------------- |
| `src/main/services/auth.ts`                          | Core AuthService class             |
| `src/main/services/storage.ts`                       | Secure token storage               |
| `src/main/ipc/handlers.ts`                           | IPC handler registration           |
| `src/main/index.ts`                                  | Deep link protocol handling        |
| `src/preload/index.ts`                               | Renderer-exposed auth API          |
| `src/shared/types/index.ts`                          | AuthTokens, AuthUser, IPC_CHANNELS |
| `src/shared/types/preload.ts`                        | CollabuteAPI interface             |
| `src/main/services/api/meeting-api-client.ts`        | HTTP Bearer token example          |
| `src/main/services/websocket/audio-stream-client.ts` | WebSocket auth example             |
| `src/renderer/App.tsx`                               | Renderer auth state management     |

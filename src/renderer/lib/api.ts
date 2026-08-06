/**
 * Shared API utility for centralized fetch with auth
 */

import { trackError, trackPerformance } from "@renderer/lib/analytics/tracker";

export class NetworkOfflineError extends Error {
  constructor() {
    super("Offline");
    this.name = "NetworkOfflineError";
  }
}

export const getApiUrl = (): string => {
  const configured = import.meta.env.VITE_API_URL;
  if (configured) return configured;

  // In local development an unset VITE_API_URL legitimately means "talk to the
  // dev server on localhost". In a packaged build it means the base URL was
  // never baked in, and silently probing 127.0.0.1 can never succeed - which
  // previously trapped users behind a full-screen "No internet connection"
  // overlay that blamed their network. Fail loudly instead so the
  // misconfiguration surfaces in logs/error tracking rather than as a lockout.
  if (import.meta.env.DEV) return "http://127.0.0.1:8080";

  throw new Error(
    "VITE_API_URL is not defined in this build. The API base URL must be provided at build time."
  );
};

const getAuthToken = async (): Promise<string | null> => {
  return null;
};

interface FetchOptions extends RequestInit {
  requireAuth?: boolean;
}

/**
 * Centralized fetch wrapper with automatic auth token injection
 */
export async function apiFetch(
  endpoint: string,
  options: FetchOptions = {}
): Promise<Response> {
  const { requireAuth = true, headers = {}, ...fetchOptions } = options;
  const url = `${getApiUrl()}${endpoint}`;

  if (!navigator.onLine) {
    const error = new NetworkOfflineError();
    trackError(error, {
      component: "api",
      action: "fetch",
      endpoint,
      errorType: "offline",
    });
    throw error;
  }

  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  };

  if (requireAuth) {
    const token = await getAuthToken();
    if (!token) {
      const error = new Error("Not authenticated");
      trackError(error, {
        component: "api",
        action: "fetch",
        endpoint,
        errorType: "auth_required",
      });
      throw error;
    }
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const startTime = Date.now();
  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers: requestHeaders,
    });

    const latency = Date.now() - startTime;

    // Track performance
    trackPerformance("api_latency", latency, {
      endpoint,
      method: fetchOptions.method || "GET",
      status: response.status,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      const error = new Error(
        `API request failed: ${response.status} ${errorText}`
      );
      trackError(error, {
        component: "api",
        action: "fetch",
        endpoint,
        errorType: "api_error",
        statusCode: response.status,
        errorMessage: errorText,
      });
      throw error;
    }

    return response;
  } catch (error) {
    const latency = Date.now() - startTime;
    trackPerformance("api_latency", latency, {
      endpoint,
      method: fetchOptions.method || "GET",
      status: "error",
    });

    if (error instanceof NetworkOfflineError) {
      trackError(error, {
        component: "api",
        action: "fetch",
        endpoint,
        errorType: "offline",
      });
    } else if (error instanceof Error) {
      if (
        error.message.includes("Failed to fetch") ||
        error.message.includes("network")
      ) {
        trackError(error, {
          component: "api",
          action: "fetch",
          endpoint,
          errorType: "network_error",
        });
      } else {
        trackError(error, {
          component: "api",
          action: "fetch",
          endpoint,
          errorType: "unknown_error",
        });
      }
    }
    throw error;
  }
}

/**
 * Fetch JSON data with auth
 */
export async function apiGet<T>(endpoint: string): Promise<T> {
  const response = await apiFetch(endpoint, { method: "GET" });
  return response.json();
}

/**
 * POST JSON data with auth
 */
export async function apiPost<T>(endpoint: string, data: unknown): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "POST",
    body: JSON.stringify(data),
  });
  return response.json();
}

/**
 * PATCH JSON data with auth
 */
export async function apiPatch<T>(endpoint: string, data: unknown): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  return response.json();
}

/**
 * DELETE with auth
 */
export async function apiDelete<T>(endpoint: string): Promise<T> {
  const response = await apiFetch(endpoint, { method: "DELETE" });
  return response.json();
}

/**
 * Upload files with FormData
 */
export async function apiUpload<T>(
  endpoint: string,
  formData: FormData
): Promise<T> {
  const url = `${getApiUrl()}${endpoint}`;
  const token = await getAuthToken();

  if (!navigator.onLine) {
    const error = new NetworkOfflineError();
    trackError(error, {
      component: "api",
      action: "upload",
      endpoint,
      errorType: "offline",
    });
    throw error;
  }

  if (!token) {
    const error = new Error("Not authenticated");
    trackError(error, {
      component: "api",
      action: "upload",
      endpoint,
      errorType: "auth_required",
    });
    throw error;
  }

  const startTime = Date.now();
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        // Don't set Content-Type - browser will set it with boundary for FormData
      },
      body: formData,
    });

    const latency = Date.now() - startTime;
    trackPerformance("api_latency", latency, {
      endpoint,
      method: "POST",
      status: response.status,
      type: "upload",
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      const error = new Error(`Upload failed: ${response.status} ${errorText}`);
      trackError(error, {
        component: "api",
        action: "upload",
        endpoint,
        errorType: "api_error",
        statusCode: response.status,
        errorMessage: errorText,
      });
      throw error;
    }

    return response.json();
  } catch (error) {
    const latency = Date.now() - startTime;
    trackPerformance("api_latency", latency, {
      endpoint,
      method: "POST",
      status: "error",
      type: "upload",
    });

    if (error instanceof Error) {
      if (
        error.message.includes("Failed to fetch") ||
        error.message.includes("network")
      ) {
        trackError(error, {
          component: "api",
          action: "upload",
          endpoint,
          errorType: "network_error",
        });
      }
    }
    throw error;
  }
}

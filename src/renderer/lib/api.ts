/**
 * Shared API utility for centralized fetch with auth
 */

const getApiUrl = (): string => {
  return import.meta.env.VITE_API_URL ?? "http://localhost:8080";
};

const getAuthToken = async (): Promise<string | null> => {
  const tokens = await window.collabute.auth.getToken();
  return tokens?.accessToken ?? null;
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

  const requestHeaders: HeadersInit = {
    "Content-Type": "application/json",
    ...headers,
  };

  if (requireAuth) {
    const token = await getAuthToken();
    if (!token) {
      throw new Error("Not authenticated");
    }
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers: requestHeaders,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`API request failed: ${response.status} ${errorText}`);
  }

  return response;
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
export async function apiPost<T>(
  endpoint: string,
  data: unknown
): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "POST",
    body: JSON.stringify(data),
  });
  return response.json();
}

/**
 * PATCH JSON data with auth
 */
export async function apiPatch<T>(
  endpoint: string,
  data: unknown
): Promise<T> {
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

  if (!token) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      // Don't set Content-Type - browser will set it with boundary for FormData
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Upload failed: ${response.status} ${errorText}`);
  }

  return response.json();
}

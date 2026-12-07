import {
  readGatewayErrorInfo,
  type GatewayErrorInfo,
} from "../../../shared/lib/gateway-error";
import type {
  Meeting,
  MeetingSource,
  CreateMeetingRequest,
  StartMeetingResponse,
  EndMeetingResponse,
  AddParticipantRequest,
  Participant,
  LiveMomentsRequest,
  LiveMomentsResponse,
} from "../../../shared/types";

interface QuickStartRequest {
  title?: string;
  source?: MeetingSource;
  calendarEventId?: string;
  meetingUrl?: string | null;
  calendarAttendees?: string[];
  calendarAttendeeDetails?: Array<{
    email: string;
    displayName?: string | null;
    isSelf?: boolean;
  }>;
  calendarCounterpartEmail?: string | null;
  twoAttendeeSpeakerAttribution?: boolean;
}

interface ApiClientConfig {
  baseUrl: string;
  token: string;
}

interface ApiError {
  error?: string;
  message: string;
  retryAfter?: number;
  details?: Record<string, string[]>;
}

export interface BrowserSpeakerSession {
  id: string;
  meetingUrl: string;
  detectorVersion: string;
  participantCount: number | null;
  lastActiveSpeakerAt: string | null;
  lastObservedAt: string;
}

export interface BrowserSpeakerSessionResolution {
  session: BrowserSpeakerSession | null;
  reason: "NOT_FOUND" | "AMBIGUOUS" | null;
}

export class MeetingApiClient {
  private config: ApiClientConfig;

  constructor(config: ApiClientConfig) {
    this.config = config;
  }

  private get headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.config.token}`,
      "Content-Type": "application/json",
    };
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.config.baseUrl}${endpoint}`;

    console.log(`[MeetingApiClient] ${options.method ?? "GET"} ${url}`);

    const response = await fetch(url, {
      ...options,
      headers: {
        ...this.headers,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({
        error: "Unknown error",
        message: response.statusText,
      }))) as ApiError;

      console.error(`[MeetingApiClient] Error ${response.status}:`, errorData);

      const detailMessage = this.formatValidationDetails(errorData.details);

      throw new MeetingApiError(
        response.status,
        errorData.error ?? "Unknown error",
        detailMessage
          ? `${errorData.message} (${detailMessage})`
          : errorData.message,
        errorData.retryAfter,
        readGatewayErrorInfo(errorData, response.status) ?? undefined
      );
    }

    const json = await response.json();

    // Backend wraps responses in { success: boolean, data: T }
    if (
      json &&
      typeof json === "object" &&
      "success" in json &&
      "data" in json
    ) {
      return json.data as T;
    }

    // Fallback for unwrapped responses
    return json as T;
  }

  async createMeeting(request: CreateMeetingRequest): Promise<Meeting> {
    return this.request<Meeting>("/api/meetings", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async getMeeting(meetingId: string): Promise<Meeting> {
    return this.request<Meeting>(`/api/meetings/${meetingId}`);
  }

  async startMeeting(meetingId: string): Promise<StartMeetingResponse> {
    return this.request<StartMeetingResponse>(
      `/api/meetings/${meetingId}/start`,
      {
        method: "POST",
      }
    );
  }

  /** Create + start in one call (saves a full HTTP round-trip) */
  async quickStart(
    request: QuickStartRequest,
    idempotencyKey?: string
  ): Promise<Meeting> {
    return this.request<Meeting>("/api/meetings/quick-start", {
      method: "POST",
      body: JSON.stringify(request),
      headers: idempotencyKey
        ? { "idempotency-key": idempotencyKey }
        : undefined,
    });
  }

  async resolveBrowserSpeakerSession(
    meetingUrl?: string | null
  ): Promise<BrowserSpeakerSessionResolution> {
    return this.request<BrowserSpeakerSessionResolution>(
      "/api/meeting-capture/browser/speaker-sessions/resolve",
      {
        method: "POST",
        body: JSON.stringify(meetingUrl ? { meetingUrl } : {}),
      }
    );
  }

  async bindBrowserSpeakerSession(
    sessionId: string,
    meetingId: string
  ): Promise<{ sessionId: string; meetingId: string; bound: true }> {
    return this.request(
      `/api/meeting-capture/browser/speaker-sessions/${encodeURIComponent(sessionId)}/bind`,
      {
        method: "POST",
        body: JSON.stringify({ meetingId }),
      }
    );
  }

  /** Deletes a meeting this client just created and couldn't record. */
  async deleteMeeting(meetingId: string): Promise<void> {
    const response = await fetch(
      `${this.config.baseUrl}/api/meetings/${encodeURIComponent(meetingId)}`,
      { method: "DELETE", headers: this.headers }
    );
    if (!response.ok && response.status !== 404) {
      throw new MeetingApiError(
        response.status,
        "DELETE_FAILED",
        `Deleting meeting failed with ${response.status}`
      );
    }
  }

  async endMeeting(meetingId: string): Promise<EndMeetingResponse> {
    return this.request<EndMeetingResponse>(`/api/meetings/${meetingId}/end`, {
      method: "POST",
    });
  }

  async addParticipant(
    meetingId: string,
    participant: AddParticipantRequest
  ): Promise<Participant> {
    return this.request<Participant>(
      `/api/meetings/${meetingId}/participants`,
      {
        method: "POST",
        body: JSON.stringify(participant),
      }
    );
  }

  /** Important moments (or a recap) from the live transcript window. */
  async liveMoments(
    request: LiveMomentsRequest
  ): Promise<LiveMomentsResponse> {
    return this.request("/api/ai/live-moments", {
      method: "POST",
      body: JSON.stringify(request),
      // A hung review would block the next one (and a recap would spin).
      signal: AbortSignal.timeout(15_000),
    });
  }

  updateToken(token: string): void {
    this.config.token = token;
  }

  updateBaseUrl(baseUrl: string): void {
    this.config.baseUrl = baseUrl;
  }

  private formatValidationDetails(
    details?: Record<string, string[]>
  ): string | null {
    if (!details) return null;

    const entries = Object.entries(details)
      .flatMap(([field, messages]) =>
        messages.map((message) => `${field}: ${message}`)
      )
      .filter(Boolean);

    return entries.length > 0 ? entries.join("; ") : null;
  }
}

export class MeetingApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly error: string,
    message: string,
    public readonly retryAfter?: number,
    /** The gateway's `{ code, requiredTier?, obvee? }`, forwarded over IPC. */
    public readonly gateway?: GatewayErrorInfo
  ) {
    super(message);
    this.name = "MeetingApiError";
  }

  isUnauthorized(): boolean {
    return this.status === 401;
  }

  isForbidden(): boolean {
    return this.status === 403;
  }

  isNotFound(): boolean {
    return this.status === 404;
  }

  isRateLimited(): boolean {
    return this.status === 429;
  }

  isServiceUnavailable(): boolean {
    return this.status === 503;
  }
}

// Factory function to create client with default config
export function createMeetingApiClient(
  baseUrl: string,
  token: string
): MeetingApiClient {
  return new MeetingApiClient({ baseUrl, token });
}

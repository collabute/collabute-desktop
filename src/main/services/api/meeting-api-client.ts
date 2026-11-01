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

export interface MeetingBotReservation {
  commandId: string;
  captureId: string | null;
  status: string;
  replayed: boolean;
}

export interface MeetingBotCapture {
  id: string;
  meetingId: string | null;
  calendarEventId: string | null;
  status: string;
  platform: "GOOGLE_MEET" | "ZOOM";
}

export interface MeetingCapturePolicy {
  id: string | null;
  mode: "DISABLED" | "ASK_EACH" | "HOSTED_ONLY" | "SELECTED" | "ALL_ELIGIBLE";
  botDisplayName: string;
  captureVideo: boolean;
  retentionHours: number;
  joinLeadSeconds: number;
  consentVersion: string | null;
  version: number;
}

export interface MeetingCapturePolicyResponse {
  effective: MeetingCapturePolicy;
}

export interface MeetingCaptureReadiness {
  rolloutEnabled: boolean;
  permissionGranted: boolean;
  entitlement: "ALLOWED" | "PLAN_REQUIRED" | "UNAVAILABLE";
  consentRequired: boolean;
  disclosure: {
    version: string;
    documentUrl: string;
    expiresAt: string | null;
  } | null;
  supportedPlatforms: Array<"GOOGLE_MEET" | "ZOOM">;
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

  /**
   * Reserves a remote notetaker through the trusted gateway route. The bot
   * service owns joining and transcript ingestion; Electron never handles the
   * provider credential or meeting audio for this mode.
   */
  async reserveMeetingBot(
    meetingUrl: string,
    idempotencyKey: string,
    calendarEventId?: string
  ): Promise<MeetingBotReservation> {
    return this.request<MeetingBotReservation>("/api/meeting-capture/manual", {
      method: "POST",
      body: JSON.stringify({
        meetingUrl,
        ...(calendarEventId ? { calendarEventId } : {}),
      }),
      headers: { "idempotency-key": idempotencyKey },
    });
  }

  async getMeetingBotCapture(captureId: string): Promise<MeetingBotCapture> {
    return this.request<MeetingBotCapture>(`/api/meeting-capture/${captureId}`);
  }

  async listUpcomingMeetingBotCaptures(
    limit = 50
  ): Promise<MeetingBotCapture[]> {
    return this.request<MeetingBotCapture[]>(
      `/api/meeting-capture/upcoming?limit=${encodeURIComponent(String(limit))}`
    );
  }

  async retryMeetingBot(
    captureId: string,
    idempotencyKey: string
  ): Promise<MeetingBotReservation> {
    return this.request<MeetingBotReservation>(
      `/api/meeting-capture/${encodeURIComponent(captureId)}/retry`,
      {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "idempotency-key": idempotencyKey },
      }
    );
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

  async getMeetingCapturePolicy(): Promise<MeetingCapturePolicyResponse> {
    return this.request<MeetingCapturePolicyResponse>(
      "/api/meeting-capture/policy"
    );
  }

  async getMeetingCaptureReadiness(): Promise<MeetingCaptureReadiness> {
    return this.request<MeetingCaptureReadiness>(
      "/api/meeting-capture/readiness"
    );
  }

  async acceptMeetingCaptureDisclosure(idempotencyKey: string): Promise<void> {
    await this.request("/api/meeting-capture/consent/accept", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "idempotency-key": idempotencyKey },
    });
  }

  /**
   * A disclosure receipt is intentionally bound to the trusted desktop
   * session. When the desktop refreshes that session, renew the receipt only
   * when the user has already accepted this exact disclosure through their
   * ALL_ELIGIBLE policy. A changed disclosure still requires an explicit user
   * decision and is left for the caller to surface.
   */
  async renewAutomaticCaptureConsent(idempotencyKey: string): Promise<boolean> {
    const readiness = await this.getMeetingCaptureReadiness();
    if (!readiness.consentRequired || !readiness.disclosure) return false;

    const policy = (await this.getMeetingCapturePolicy()).effective;
    if (
      policy.mode !== "ALL_ELIGIBLE" ||
      policy.consentVersion !== readiness.disclosure.version
    ) {
      return false;
    }

    await this.acceptMeetingCaptureDisclosure(idempotencyKey);
    return true;
  }

  async updateMeetingCapturePolicy(
    policy: MeetingCapturePolicy,
    mode: MeetingCapturePolicy["mode"]
  ): Promise<MeetingCapturePolicyResponse> {
    return this.request<MeetingCapturePolicyResponse>(
      "/api/meeting-capture/policy",
      {
        method: "PUT",
        body: JSON.stringify({
          // The API uses version 0 for its synthesized default, but requires 1
          // when the caller creates the user's first persisted policy.
          expectedVersion: Math.max(1, policy.version),
          mode,
          botDisplayName: policy.botDisplayName,
          captureVideo: policy.captureVideo,
          retentionHours: policy.retentionHours,
          joinLeadSeconds: policy.joinLeadSeconds,
        }),
      }
    );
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

  async judgeLiveCoach(input: {
    meetingId: string;
    utterance: string;
  }): Promise<{
    offer: boolean;
    noul: number | null;
    source: "typesafe" | "fallback";
  }> {
    return this.request("/api/ai/live-coach/judge", {
      method: "POST",
      body: JSON.stringify(input),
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

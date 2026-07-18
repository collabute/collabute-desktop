import { describe, expect, it } from "bun:test";
import type { ImessageAgentStatus } from "@shared/types";
import {
  IMESSAGE_AGENT_TONES,
} from "@shared/types";
import {
  SIDEKICK_TONE_LABELS,
  SIDEKICK_TONE_SAMPLES,
  deriveSidekickPhase,
  formatCountdown,
  formatQuietHoursSummary,
  formatTimeLabel,
  isSetupExpired,
  parseStoredSetup,
  setupFromStatus,
  setupSecondsRemaining,
  toStoredSetup,
  type StoredSidekickSetup,
} from "./sidekick-state";

const baseStatus: ImessageAgentStatus = {
  connected: false,
  enabled: false,
  status: "disabled",
  phoneNumber: null,
  appleIdEmail: null,
  deviceName: null,
  lastSeenAt: null,
  verifiedAt: null,
  settings: {
    meetingPrepEnabled: true,
    followUpsEnabled: true,
    afterMeetingAnnouncementsEnabled: true,
    quietHoursEnabled: false,
    quietHoursStart: "18:00",
    quietHoursEnd: "08:00",
    timezone: null,
    tone: "funny",
  },
  error: null,
};

const NOW = new Date("2026-07-09T12:00:00.000Z");

describe("deriveSidekickPhase", () => {
  it("maps disabled to not_set_up", () => {
    expect(deriveSidekickPhase(baseStatus)).toBe("not_set_up");
  });

  it("maps pending_setup and enabled to waiting_for_text", () => {
    expect(
      deriveSidekickPhase({ ...baseStatus, status: "pending_setup" })
    ).toBe("waiting_for_text");
    expect(deriveSidekickPhase({ ...baseStatus, enabled: true })).toBe(
      "waiting_for_text"
    );
  });

  it("maps connected to active", () => {
    expect(
      deriveSidekickPhase({ ...baseStatus, connected: true, status: "active" })
    ).toBe("active");
  });

  it("error wins over connected", () => {
    expect(
      deriveSidekickPhase({ ...baseStatus, connected: true, status: "error" })
    ).toBe("needs_attention");
  });
});

describe("toStoredSetup", () => {
  it("returns null without a code", () => {
    expect(toStoredSetup({ success: false }, NOW)).toBeNull();
  });

  it("keeps an absolute expiry", () => {
    const stored = toStoredSetup(
      { success: true, code: "ABC123", expiresAt: "2026-07-09T12:10:00.000Z" },
      NOW
    );
    expect(stored?.expiresAt).toBe("2026-07-09T12:10:00.000Z");
  });

  it("converts expiresInSeconds to an absolute expiry", () => {
    const stored = toStoredSetup(
      { success: true, code: "ABC123", expiresInSeconds: 600 },
      NOW
    );
    expect(stored?.expiresAt).toBe(
      new Date(NOW.getTime() + 600_000).toISOString()
    );
  });
});

describe("expiry", () => {
  const setup = (expiresAt: string | null): StoredSidekickSetup => ({
    code: "ABC123",
    setupPhoneNumber: null,
    setupUrl: null,
    expiresAt,
    savedAt: NOW.toISOString(),
  });

  it("is not expired before the deadline and never expires without one", () => {
    expect(isSetupExpired(setup("2026-07-09T12:10:00.000Z"), NOW)).toBe(false);
    expect(isSetupExpired(setup(null), NOW)).toBe(false);
  });

  it("is expired at and after the deadline", () => {
    expect(isSetupExpired(setup("2026-07-09T12:00:00.000Z"), NOW)).toBe(true);
    expect(isSetupExpired(setup("2026-07-09T11:00:00.000Z"), NOW)).toBe(true);
  });

  it("counts down whole seconds, clamped at zero", () => {
    expect(
      setupSecondsRemaining(setup("2026-07-09T12:09:30.000Z"), NOW)
    ).toBe(570);
    expect(setupSecondsRemaining(setup("2026-07-09T11:00:00.000Z"), NOW)).toBe(
      0
    );
    expect(setupSecondsRemaining(setup(null), NOW)).toBeNull();
  });
});

describe("parseStoredSetup", () => {
  it("round-trips a valid setup", () => {
    const stored: StoredSidekickSetup = {
      code: "ABC123",
      setupPhoneNumber: "+15551234567",
      setupUrl: "imessage://...",
      expiresAt: "2026-07-09T12:10:00.000Z",
      savedAt: NOW.toISOString(),
    };
    expect(parseStoredSetup(JSON.stringify(stored), NOW)).toEqual(stored);
  });

  it("drops malformed, codeless, and expired payloads", () => {
    expect(parseStoredSetup("not json", NOW)).toBeNull();
    expect(parseStoredSetup(null, NOW)).toBeNull();
    expect(parseStoredSetup(JSON.stringify({ foo: 1 }), NOW)).toBeNull();
    expect(
      parseStoredSetup(
        JSON.stringify({ code: "ABC", expiresAt: "2026-07-09T11:00:00.000Z" }),
        NOW
      )
    ).toBeNull();
  });
});

describe("setupFromStatus", () => {
  it("prefers an unexpired backend pendingSetup", () => {
    const status: ImessageAgentStatus = {
      ...baseStatus,
      status: "pending_setup",
      enabled: true,
      pendingSetup: {
        code: "XYZ789",
        setupPhoneNumber: "+15550000000",
        setupUrl: null,
        expiresAt: "2026-07-09T12:10:00.000Z",
      },
    };
    expect(setupFromStatus(status, NOW)?.code).toBe("XYZ789");
  });

  it("ignores expired or absent backend pendingSetup", () => {
    expect(setupFromStatus(baseStatus, NOW)).toBeNull();
    expect(
      setupFromStatus(
        {
          ...baseStatus,
          pendingSetup: {
            code: "XYZ789",
            setupPhoneNumber: null,
            setupUrl: null,
            expiresAt: "2026-07-09T11:00:00.000Z",
          },
        },
        NOW
      )
    ).toBeNull();
  });
});

describe("formatting", () => {
  it("formats countdowns as m:ss", () => {
    expect(formatCountdown(570)).toBe("9:30");
    expect(formatCountdown(59)).toBe("0:59");
    expect(formatCountdown(0)).toBe("0:00");
  });

  it("formats 24h times as 12h labels", () => {
    expect(formatTimeLabel("18:00")).toBe("6:00 PM");
    expect(formatTimeLabel("08:30")).toBe("8:30 AM");
    expect(formatTimeLabel("00:00")).toBe("12:00 AM");
    expect(formatTimeLabel("12:00")).toBe("12:00 PM");
    expect(formatTimeLabel("garbage")).toBe("garbage");
  });

  it("summarizes quiet hours with and without a timezone", () => {
    expect(formatQuietHoursSummary("18:00", "08:00", "Europe/Berlin")).toBe(
      "No texts from 6:00 PM to 8:00 AM · Europe/Berlin"
    );
    expect(formatQuietHoursSummary("18:00", "08:00", null)).toBe(
      "No texts from 6:00 PM to 8:00 AM"
    );
  });
});

describe("voice", () => {
  it("has a label and a sample for every tone", () => {
    for (const tone of IMESSAGE_AGENT_TONES) {
      expect(SIDEKICK_TONE_LABELS[tone]).toBeTruthy();
      expect(SIDEKICK_TONE_SAMPLES[tone]).toBeTruthy();
    }
  });
});

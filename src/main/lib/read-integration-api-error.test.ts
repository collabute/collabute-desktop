import { describe, expect, it } from "bun:test";
import { readIntegrationApiError } from "./read-integration-api-error";

describe("readIntegrationApiError", () => {
  it("preserves a gateway plan-gate message for the renderer paywall", async () => {
    const response = new Response(
      JSON.stringify({
        code: "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
        message:
          "This feature requires a paid plan. Upgrade to Teams to continue.",
      }),
      {
        status: 403,
        headers: { "content-type": "application/json" },
      }
    );

    await expect(
      readIntegrationApiError(response, "Slack connection failed")
    ).resolves.toBe(
      "This feature requires a paid plan. Upgrade to Teams to continue."
    );
  });

  it("uses contextual fallback copy when the response has no safe message", async () => {
    const response = new Response("", { status: 502 });

    await expect(
      readIntegrationApiError(response, "Linear connection failed")
    ).resolves.toBe("Linear connection failed (502)");
  });
});

import { describe, expect, it } from "bun:test";
import {
  parseCloudBrowserStatus,
  publicCloudBrowserStatus,
} from "./cloud-browser";

describe("cloud browser status", () => {
  it("parses the API status and drops junk", () => {
    expect(
      parseCloudBrowserStatus({
        available: true,
        state: "ready",
        sites: ["github.com", 4],
        savedAt: "2026-10-23T08:00:00.000Z",
        error: null,
      })
    ).toEqual({
      available: true,
      state: "ready",
      sites: ["github.com"],
      savedAt: "2026-10-23T08:00:00.000Z",
      error: null,
    });
    expect(parseCloudBrowserStatus(null).state).toBe("none");
    expect(parseCloudBrowserStatus({ state: "weird" }).state).toBe("none");
  });

  it("keeps only https stream URLs, and never hands them to the renderer", () => {
    const open = parseCloudBrowserStatus({
      state: "open",
      desktopUrl: "https://desk.example/stream.html#token=x",
    });
    expect(open.desktopUrl).toBe("https://desk.example/stream.html#token=x");
    expect(publicCloudBrowserStatus(open)).not.toHaveProperty("desktopUrl");
    expect(
      parseCloudBrowserStatus({ desktopUrl: "javascript:alert(1)" })
    ).not.toHaveProperty("desktopUrl");
  });
});

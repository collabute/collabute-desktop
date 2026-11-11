import { describe, expect, it } from "bun:test";
import { idleTrayTooltip } from "./tray-tooltip";

describe("idleTrayTooltip", () => {
  it("names the app on Windows, so a test build says Collabute Dev", () => {
    expect(idleTrayTooltip("win32", "Collabute Dev")).toBe("Collabute Dev");
    expect(idleTrayTooltip("win32", "Collabute")).toBe("Collabute");
  });

  it("stays Collabute on macOS", () => {
    expect(idleTrayTooltip("darwin", "Collabute Dev")).toBe("Collabute");
  });

  it("falls back to Collabute without a name", () => {
    expect(idleTrayTooltip("win32", "")).toBe("Collabute");
  });
});

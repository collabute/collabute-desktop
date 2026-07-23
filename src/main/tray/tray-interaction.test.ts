import { describe, expect, it } from "bun:test";
import { shouldDispatchTrayPress } from "./tray-interaction";

describe("tray interaction policy", () => {
  it("lets the attached native menu exclusively handle macOS tray clicks", () => {
    expect(shouldDispatchTrayPress("darwin")).toBe(false);
  });

  it("keeps the app click handler for platforms without the native macOS menu", () => {
    expect(shouldDispatchTrayPress("win32")).toBe(true);
    expect(shouldDispatchTrayPress("linux")).toBe(true);
  });
});

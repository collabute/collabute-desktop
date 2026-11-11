import { describe, expect, it } from "bun:test";
import { setMainLanguage } from "../../i18n";
import { notchSurfaceMessage } from "./notch-service";
import { notchStrings } from "./notch-strings";

describe("notch strings", () => {
  it("are English by default and follow the app's language", () => {
    try {
      setMainLanguage("en");
      expect(notchStrings()).toEqual({
        to: "To",
        cc: "Cc",
        bcc: "Bcc",
        listening: "Listening…",
        working: "Working…",
      });
      setMainLanguage("fa");
      expect(notchStrings()).toEqual({
        to: "به",
        cc: "رونوشت",
        bcc: "رونوشت مخفی",
        listening: "در حال گوش دادن…",
        working: "در حال انجام…",
      });
      setMainLanguage("ar");
      expect(notchStrings()).toMatchObject({ to: "إلى", cc: "نسخة", bcc: "نسخة مخفية" });
    } finally {
      setMainLanguage("en");
    }
  });

  it("ride along with the surface message, and with a clear", () => {
    const strings = notchStrings();
    const surface = { id: "s" } as unknown as Parameters<typeof notchSurfaceMessage>[0];
    expect(notchSurfaceMessage(surface, strings)).toEqual({ type: "surface", surface, strings });
    expect(notchSurfaceMessage(null, strings)).toEqual({ type: "surface", strings });
    expect(notchSurfaceMessage(null, null)).toEqual({ type: "surface" });
  });
});

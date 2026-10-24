import { describe, expect, it } from "bun:test";
import { parseDefaultBrowser } from "./default-browser";

describe("parseDefaultBrowser", () => {
  it("reads the https handler from Launch Services", () => {
    const out = `(
        {
        LSHandlerContentType = "public.html";
        LSHandlerRoleAll = "com.apple.safari";
    },
        {
        LSHandlerPreferredVersions =         {
            LSHandlerRoleAll = "-";
        };
        LSHandlerRoleAll = "at.studio.asidebrowser";
        LSHandlerURLScheme = https;
    }
)`;
    expect(parseDefaultBrowser(out)).toBe("at.studio.asidebrowser");
  });

  it("is null when nothing handles https", () => {
    expect(parseDefaultBrowser("()")).toBeNull();
  });
});

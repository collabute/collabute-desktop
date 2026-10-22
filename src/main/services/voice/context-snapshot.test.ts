import { describe, expect, it } from "bun:test";
import { parseLsappinfoName } from "./context-snapshot";

describe("parseLsappinfoName", () => {
  it("reads the name lsappinfo prints first", () => {
    expect(
      parseLsappinfoName('"Finder" ASN:0x0-0x34034: \n    bundleID=[ NULL ] \n')
    ).toBe("Finder");
  });

  it("reads the display-name key form", () => {
    expect(parseLsappinfoName('"LSDisplayName"="Mail"\n')).toBe("Mail");
  });

  it("returns nothing for unexpected output", () => {
    expect(parseLsappinfoName("")).toBeUndefined();
  });
});

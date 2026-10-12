import { describe, expect, it } from "bun:test";
import { normalizeCheckboxValue, parseCheckboxValue } from "./checkbox-value";

describe("checkbox values", () => {
  it("reads yes/no answers the same way everywhere", () => {
    for (const v of ["true", "Yes", "y", "on", "1", "checked"]) expect(parseCheckboxValue(v)).toBe(true);
    for (const v of ["false", "No", "n", "off", "0", "unchecked", ""]) expect(parseCheckboxValue(v)).toBe(false);
    expect(parseCheckboxValue("maybe")).toBeNull();
    expect(normalizeCheckboxValue("Y")).toBe("true");
    expect(normalizeCheckboxValue("maybe")).toBe("false");
  });
});

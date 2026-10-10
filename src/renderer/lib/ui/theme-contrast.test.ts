import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";

const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");
const lightStart = css.indexOf('  [data-theme="light"] {');
const themes = {
  dark: css.slice(css.search(/ {2}:root[\s,{]/), lightStart),
  light: css.slice(lightStart, css.indexOf("\n  *,", lightStart)),
};
function declarations(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6}\b|var\(--[\w-]+\))/gi)].map(
      (match) => [match[1], match[2]]
    )
  );
}
function luminance(hex: string) {
  const channels = [1, 3, 5].map(
    (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255
  );
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (values[1] + 0.05) / (values[0] + 0.05);
}
for (const [theme, block] of Object.entries(themes)) {
  describe(`${theme} theme legibility`, () => {
    // Paper sets its own values on the same root element, so it inherits
    // every declaration from the base theme and overrides some of them.
    const declared = {
      ...(theme === "light" ? declarations(themes.dark) : {}),
      ...declarations(block),
    };
    // Follow var() references within the theme so aliases like
    // `--success: var(--tone-mint)` are checked with their real color.
    const resolve = (name: string, depth = 0): string | undefined => {
      const value = declared[name];
      const alias = value?.match(/^var\(--([\w-]+)\)$/)?.[1];
      return alias && depth < 5 ? resolve(alias, depth + 1) : value;
    };
    const tokens = Object.fromEntries(
      Object.keys(declared).map((name) => [name, resolve(name)])
    );
    for (const [foreground, background] of [
      ["foreground", "background"],
      ["muted-foreground", "card"],
      ["muted-foreground", "sidebar"],
      ["popover-foreground", "popover"],
      ["primary-foreground", "primary"],
      ["accent-foreground", "accent"],
      ["accent", "background"],
      ["success", "card"],
      ["warning", "card"],
      ["destructive", "card"],
    ])
      it(`${foreground} on ${background} meets normal text contrast`, () => {
        expect(tokens[foreground]).toBeDefined();
        expect(tokens[background]).toBeDefined();
        expect(
          contrast(tokens[foreground], tokens[background])
        ).toBeGreaterThanOrEqual(4.5);
      });
    it("input edges and focus remain distinguishable", () => {
      expect(contrast(tokens.input, tokens.card)).toBeGreaterThanOrEqual(3);
      expect(contrast(tokens.ring, tokens.background)).toBeGreaterThanOrEqual(
        3
      );
    });
  });
}

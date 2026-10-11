import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildDesignTokens,
  categorize,
  extractThemeBlocks,
  parseCustomProperties,
  resolveValue,
} from "./export-design-tokens";

const CSS = `
@import "tailwindcss";
@theme inline { --color-background: var(--background); }

@layer base {
  :root,
  [data-theme="dark"] {
    /* Night */
    --background: #0d0d0d;
    --speaker-2: #86d6a8;
    --tone-mint: var(--speaker-2);
    --success: var(--tone-mint);
    --chat-raised: color-mix(in srgb, var(--background) 7%, #141414);
    --font-ui: "Geist Variable", -apple-system, sans-serif;
    --ease-settle: cubic-bezier(0.22, 1, 0.36, 1);
    --shadow-elevated:
      inset 0 1px 0 rgb(255 255 255 / 0.06),
      0 34px 80px rgb(0 0 0 / 0.55);
    --radius: 0.875rem;
    --missing: var(--nope, 4px);
  }

  [data-theme='light'] {
    --background: #f4f0f6;
    --speaker-2: #1f7a4a;
  }

  [data-theme="light"] .card { --background: red; }
  body { @apply antialiased; font-size: 14px; }
}

@media (prefers-reduced-motion: reduce) {
  :root { --ease-settle: linear; }
}

:root { --late: 1px; }
`;

describe("extractThemeBlocks", () => {
  it("finds theme roots inside layers and skips scoped and reduced-motion rules", () => {
    const blocks = extractThemeBlocks(CSS);
    expect(blocks.map((block) => block.theme)).toEqual([
      "night",
      "paper",
      "night",
    ]);
    expect(blocks.some((block) => block.body.includes("red"))).toBe(false);
    expect(blocks.some((block) => block.body.includes("linear"))).toBe(false);
  });
});

describe("parseCustomProperties", () => {
  it("reads multi-line values and ignores ordinary declarations", () => {
    const declarations = parseCustomProperties(
      "color: red; --a: 1px; --b:\n  0 1px 0 rgb(0 0 0 / 0.5),\n  0 2px 4px #000;"
    );
    expect(declarations).toEqual([
      ["--a", "1px"],
      ["--b", "0 1px 0 rgb(0 0 0 / 0.5), 0 2px 4px #000"],
    ]);
  });
});

describe("resolveValue", () => {
  const vars = new Map([
    ["--a", "#111"],
    ["--b", "var(--a)"],
    ["--loop", "var(--loop)"],
  ]);

  it("follows chains and uses fallbacks", () => {
    expect(resolveValue("var(--b)", vars)).toBe("#111");
    expect(resolveValue("var(--x, var(--a))", vars)).toBe("#111");
    expect(resolveValue("color-mix(in srgb, var(--a) 5%, white)", vars)).toBe(
      "color-mix(in srgb, #111 5%, white)"
    );
  });

  it("leaves unknown and circular references alone", () => {
    expect(resolveValue("var(--unknown)", vars)).toBe("var(--unknown)");
    expect(resolveValue("var(--loop)", vars)).toBe("var(--loop)");
  });
});

describe("categorize", () => {
  it("groups by name first, then by value", () => {
    expect(categorize("--shadow-elevated", "0 1px 0 #000")).toBe("shadow");
    expect(categorize("--chat-shadow", "0 1px 0 #000")).toBe("shadow");
    expect(
      categorize("--ease-overshoot", "cubic-bezier(0.34, 1.56, 0.64, 1)")
    ).toBe("motion");
    expect(categorize("--radius-panel", "0.875rem")).toBe("radius");
    expect(categorize("--font-ui", '"Geist"')).toBe("font");
    expect(categorize("--lavender", "#b4a5f5")).toBe("color");
    expect(categorize("--whatever", "12px")).toBe("other");
  });
});

describe("buildDesignTokens", () => {
  const tokens = buildDesignTokens(CSS, "index.css");
  const night = tokens.themes.night.tokens;
  const paper = tokens.themes.paper.tokens;

  it("resolves references per theme and keeps the source", () => {
    expect(night.success).toEqual({
      value: "#86d6a8",
      category: "color",
      source: "var(--tone-mint)",
    });
    expect(paper.success.value).toBe("#1f7a4a");
    expect(paper["chat-raised"].value).toBe(
      "color-mix(in srgb, #f4f0f6 7%, #141414)"
    );
    expect(night.missing.value).toBe("4px");
  });

  it("gives Paper the full set, inheriting what it doesn't override", () => {
    expect(Object.keys(paper)).toEqual(Object.keys(night));
    expect(paper["ease-settle"].value).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(paper.late.value).toBe("1px");
    expect(night["shadow-elevated"]).toEqual({
      value:
        "inset 0 1px 0 rgb(255 255 255 / 0.06), 0 34px 80px rgb(0 0 0 / 0.55)",
      category: "shadow",
    });
  });

  it("reads the real stylesheet", () => {
    const css = readFileSync(
      join(import.meta.dir, "../src/renderer/index.css"),
      "utf8"
    );
    const real = buildDesignTokens(css, "src/renderer/index.css");
    expect(real.themes.night.tokens.background.value).toBe("#0d0d0d");
    expect(real.themes.paper.tokens.background.value).toBe("#f4f0f6");
    expect(real.themes.paper.tokens.lavender.value).toBe("#6b3fa0");
    expect(real.themes.night.tokens["ease-overshoot"].category).toBe("motion");
    expect(real.themes.paper.tokens["shadow-elevated"].value).toContain(
      "43 35 51"
    );
  });
});

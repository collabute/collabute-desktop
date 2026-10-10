/**
 * Exports the app's design tokens (the CSS custom properties in
 * src/renderer/index.css) to docs/design-tokens.json, so collabute.ai can use
 * the same values. See docs/design-tokens.md.
 *
 *   bun run scripts/export-design-tokens.ts          # write the JSON
 *   bun run scripts/export-design-tokens.ts --check  # exit 1 if it's stale
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export type ThemeId = "night" | "paper";

export type TokenCategory =
  | "color"
  | "shadow"
  | "motion"
  | "radius"
  | "font"
  | "other";

export interface DesignToken {
  /** Fully resolved: no var() left when every reference is known. */
  value: string;
  category: TokenCategory;
  /** The declaration as written, when it differs from `value`. */
  source?: string;
}

export interface DesignTokens {
  source: string;
  themes: Record<
    ThemeId,
    { selector: string; tokens: Record<string, DesignToken> }
  >;
}

const NIGHT_SELECTORS = new Set([":root", '[data-theme="dark"]']);
const PAPER_SELECTOR = '[data-theme="light"]';

export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Normalise quotes and spaces so `[data-theme='light']` matches too. */
function normaliseSelector(selector: string): string {
  return selector.trim().replace(/\s+/g, " ").replace(/'/g, '"');
}

/**
 * Rule bodies whose selector list targets a theme. Walks nested at-rules
 * (@layer, @media) but only keeps rules whose every selector is a theme root,
 * so `[data-theme="light"] .card` is ignored. Bodies are returned in source
 * order, so later declarations win, as in the browser.
 */
export function extractThemeBlocks(
  css: string
): Array<{ theme: ThemeId; body: string }> {
  const text = stripComments(css);
  const blocks: Array<{ theme: ThemeId; body: string }> = [];
  let preludeStart = 0;
  const stack: Array<{ prelude: string; bodyStart: number }> = [];

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "{") {
      const prelude = text.slice(preludeStart, index).trim();
      stack.push({ prelude, bodyStart: index + 1 });
      preludeStart = index + 1;
    } else if (char === "}") {
      const open = stack.pop();
      preludeStart = index + 1;
      if (!open || open.prelude.startsWith("@")) continue;
      // Rules inside @layer or @media count; reduced-motion overrides don't.
      if (
        stack.some((parent) => /prefers-reduced-motion/.test(parent.prelude))
      ) {
        continue;
      }
      const selectors = open.prelude.split(",").map(normaliseSelector);
      const body = text.slice(open.bodyStart, index);
      if (selectors.every((selector) => NIGHT_SELECTORS.has(selector))) {
        blocks.push({ theme: "night", body });
      } else if (selectors.length === 1 && selectors[0] === PAPER_SELECTOR) {
        blocks.push({ theme: "paper", body });
      }
    } else if (char === ";") {
      // Statements (@import, @apply, a declaration before a nested rule) end
      // whatever came before the next selector.
      preludeStart = index + 1;
    }
  }

  return blocks;
}

/** Custom-property declarations in a rule body, in order. Nested rules are skipped. */
export function parseCustomProperties(body: string): Array<[string, string]> {
  const declarations: Array<[string, string]> = [];
  let depth = 0;
  let parens = 0;
  let start = 0;
  const flush = (end: number) => {
    const chunk = body.slice(start, end).trim();
    start = end + 1;
    const match = /^(--[\w-]+)\s*:\s*([\s\S]+)$/.exec(chunk);
    if (match)
      declarations.push([match[1], match[2].replace(/\s+/g, " ").trim()]);
  };

  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === "(") parens += 1;
    else if (char === ")") parens -= 1;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      start = index + 1;
    } else if (char === ";" && depth === 0 && parens === 0) flush(index);
  }
  if (depth === 0) flush(body.length);
  return declarations;
}

/** Replaces var(--x) and var(--x, fallback) with known values, recursively. */
export function resolveValue(
  value: string,
  variables: ReadonlyMap<string, string>,
  seen: ReadonlySet<string> = new Set()
): string {
  let output = "";
  let index = 0;
  while (index < value.length) {
    const start = value.indexOf("var(", index);
    if (start === -1) {
      output += value.slice(index);
      break;
    }
    output += value.slice(index, start);
    let depth = 0;
    let end = start + 3;
    for (; end < value.length; end += 1) {
      if (value[end] === "(") depth += 1;
      else if (value[end] === ")" && --depth === 0) break;
    }
    const inner = value.slice(start + 4, end);
    const comma = inner.indexOf(",");
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? null : inner.slice(comma + 1).trim();
    const known = variables.get(name);
    if (known !== undefined && !seen.has(name)) {
      output += resolveValue(known, variables, new Set([...seen, name]));
    } else if (fallback !== null) {
      output += resolveValue(fallback, variables, seen);
    } else {
      output += value.slice(start, end + 1);
    }
    index = end + 1;
  }
  return output;
}

export function categorize(name: string, value: string): TokenCategory {
  if (/^--(shadow|elevation)|-shadow$/.test(name)) return "shadow";
  if (/^--(motion|ease|duration)/.test(name)) return "motion";
  if (/^--radius/.test(name)) return "radius";
  if (/^--font/.test(name)) return "font";
  if (/(^#|rgb|hsl|oklch|color-mix)/.test(value)) return "color";
  return "other";
}

function toTokens(
  declarations: ReadonlyMap<string, string>
): Record<string, DesignToken> {
  const tokens: Record<string, DesignToken> = {};
  for (const [name, raw] of declarations) {
    const value = resolveValue(raw, declarations);
    tokens[name.slice(2)] = {
      value,
      category: categorize(name, value),
      ...(value !== raw ? { source: raw } : {}),
    };
  }
  return tokens;
}

/** Night is :root; Paper is Night with the light overrides applied. */
export function buildDesignTokens(css: string, source: string): DesignTokens {
  const night = new Map<string, string>();
  const paperOverrides = new Map<string, string>();
  for (const block of extractThemeBlocks(css)) {
    const target = block.theme === "night" ? night : paperOverrides;
    for (const [name, value] of parseCustomProperties(block.body)) {
      target.set(name, value);
    }
  }
  const paper = new Map(night);
  for (const [name, value] of paperOverrides) paper.set(name, value);

  return {
    source,
    themes: {
      night: {
        selector: ':root, [data-theme="dark"]',
        tokens: toTokens(night),
      },
      paper: { selector: '[data-theme="light"]', tokens: toTokens(paper) },
    },
  };
}

if (import.meta.main) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const cssPath = join(root, "src/renderer/index.css");
  const outPath = join(root, "docs/design-tokens.json");
  const tokens = buildDesignTokens(
    readFileSync(cssPath, "utf8"),
    relative(root, cssPath)
  );
  const json = `${JSON.stringify(tokens, null, 2)}\n`;

  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(outPath, "utf8");
    } catch {
      // Missing counts as stale.
    }
    if (current !== json) {
      console.error(
        "docs/design-tokens.json is out of date. Run: bun run scripts/export-design-tokens.ts"
      );
      process.exit(1);
    }
    console.log("docs/design-tokens.json is up to date.");
  } else {
    writeFileSync(outPath, json);
    const count = Object.keys(tokens.themes.night.tokens).length;
    console.log(
      `Wrote ${relative(root, outPath)} (${count} tokens per theme).`
    );
  }
}

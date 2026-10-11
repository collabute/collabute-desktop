#!/usr/bin/env bun
/**
 * Style reference sent with every feature-intro image request: one schematic
 * drawn in the house look, so the image model copies it instead of guessing.
 *
 *   PLAYWRIGHT_MODULE=…/playwright/index.mjs bun run scripts/brand/generate-feature-intro-reference.ts
 *
 * Writes scripts/feature-intro/style-reference.jpg (1536×1024, 3:2). Keep the
 * palette in step with STYLE_PROMPT in scripts/generate-feature-intro-image.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChromium, renderImage } from "./playwright";

const ROOT = join(import.meta.dir, "..", "..");
const SIZE = { width: 768, height: 512 };

const geist = readFileSync(
  join(
    ROOT,
    "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"
  )
).toString("base64");

const MARK = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2H22V7A5 5 0 0 1 17 12H22A10 10 0 1 1 12 2Z" fill="#6b3fa0"/></svg>`;
const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#2b2333" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const CALENDAR = icon(
  `<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>`
);
const TICKET = icon(`<circle cx="12" cy="12" r="8"/><path d="M9 12l2 2 4-4"/>`);
const CHAT = icon(`<path d="M5 6h14v9H10l-4 3v-3H5z"/>`);
const DOC = icon(`<path d="M7 4h7l4 4v12H7z"/><path d="M10 12h5M10 15h5"/>`);

const pill = (
  x: number,
  y: number,
  glyph: string,
  label: string,
  accent = false
) =>
  `<div class="pill${accent ? " accent" : ""}" style="left:${x}px;top:${y}px">${glyph}<span>${label}</span></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Geist; src: url(data:font/woff2;base64,${geist}) format("woff2-variations"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: ${SIZE.width}px; height: ${SIZE.height}px; position: relative; overflow: hidden; background: #f4f0f6; font-family: Geist, sans-serif; }
  .grain { position: absolute; inset: 0; opacity: 0.5; }
  .pill { position: absolute; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 9px; height: 44px; padding: 0 18px 0 15px; border-radius: 999px; background: #fbf9fc; border: 1px solid #e2dae6; box-shadow: 0 1px 2px rgb(61 52 70 / 0.05); white-space: nowrap; }
  .pill span { font-size: 15px; font-weight: 500; color: #2b2333; letter-spacing: -0.005em; }
  .pill.accent { border-color: rgb(107 63 160 / 0.35); }
  .pill.accent span { color: #6b3fa0; }
  svg.lines { position: absolute; inset: 0; }
</style></head><body>
  <svg class="grain" width="100%" height="100%"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.24 0 0 0 0 0.2 0 0 0 0 0.27 0 0 0 0.06 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>
  <svg class="lines" viewBox="0 0 ${SIZE.width} ${SIZE.height}" fill="none" stroke="#b6abc0" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M384 176V224"/><path d="M379 219l5 5 5-5"/>
    <path d="M384 280V306M210 306H558M210 306V328M384 306V328M558 306V328"/>
    <path d="M205 323l5 5 5-5M379 323l5 5 5-5M553 323l5 5 5-5"/>
  </svg>
  ${pill(384, 154, CALENDAR, "Meeting ends")}
  ${pill(384, 252, MARK, "Collabute", true)}
  ${pill(210, 352, TICKET, "Linear issue")}
  ${pill(384, 352, CHAT, "Slack recap")}
  ${pill(558, 352, DOC, "Weekly brief")}
</body></html>`;

const browser = await launchChromium();
try {
  const jpeg = await renderImage(browser, html, SIZE, 2, { jpegQuality: 90 });
  writeFileSync(join(ROOT, "scripts/feature-intro/style-reference.jpg"), jpeg);
  console.log("wrote scripts/feature-intro/style-reference.jpg");
} finally {
  await browser.close();
}

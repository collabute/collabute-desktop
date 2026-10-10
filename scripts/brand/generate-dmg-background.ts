#!/usr/bin/env bun
/**
 * DMG window background: the night landscape from Home, a serif headline,
 * and an arrow between the app and Applications icons.
 *
 *   PLAYWRIGHT_MODULE=…/playwright/index.mjs bun run scripts/brand/generate-dmg-background.ts
 *
 * Writes assets/dmg/dmg-background.png (600×420), @2x.png (1200×840) and, on
 * macOS, the HiDPI .tiff Forge's DMG maker uses. Keep WINDOW and ICONS in step
 * with the `dmg` blocks in electron-builder.config.cjs and forge.config.ts.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChromium, renderImage } from "./playwright";

const ROOT = join(import.meta.dir, "..", "..");
const OUT_DIR = join(ROOT, "assets", "dmg");
const WINDOW = { width: 600, height: 420 };
/** Icon centres from the DMG config; Finder draws 96px icons here. */
const ICONS = { y: 205, app: 150, applications: 450, size: 96 };

function dataUrl(path: string, mime: string): string {
  return `data:${mime};base64,${readFileSync(join(ROOT, path)).toString("base64")}`;
}

const fonts = "node_modules/@fontsource-variable";
const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @font-face {
    font-family: "Fraunces Variable";
    src: url(${dataUrl(`${fonts}/fraunces/files/fraunces-latin-full-normal.woff2`, "font/woff2")}) format("woff2-variations");
    font-weight: 100 900;
  }
  @font-face {
    font-family: "Fraunces Variable";
    font-style: italic;
    src: url(${dataUrl(`${fonts}/fraunces/files/fraunces-latin-full-italic.woff2`, "font/woff2")}) format("woff2-variations");
    font-weight: 100 900;
  }
  * { margin: 0; box-sizing: border-box; }
  body {
    width: ${WINDOW.width}px;
    height: ${WINDOW.height}px;
    position: relative;
    overflow: hidden;
    background: #0d0d0d;
    color: #efe8f2;
  }
  /* Scaled past the window and cropped at the bottom, so the horizon sits
     under the icon labels and the rock clears "Collabute". */
  .scene {
    position: absolute;
    top: 0;
    left: 50%;
    height: 115%;
    width: auto;
    transform: translateX(-50%);
  }
  /* Deepen the sky behind the headline so pearl type holds its contrast. */
  .veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(to bottom, rgb(13 13 13 / 0.55), rgb(13 13 13 / 0.12) 46%, transparent 62%);
  }
  h1 {
    position: absolute;
    top: 42px;
    left: 0;
    right: 0;
    text-align: center;
    font-family: "Fraunces Variable", "New York", Georgia, serif;
    font-weight: 400;
    font-variation-settings: "SOFT" 100, "WONK" 0;
    font-size: 32px;
    line-height: 1.08;
    letter-spacing: -0.02em;
  }
  h1 em { display: block; font-style: italic; color: rgb(239 232 242 / 0.8); }
  .arrow {
    position: absolute;
    left: ${ICONS.app + ICONS.size / 2 + 34}px;
    width: ${ICONS.applications - ICONS.app - ICONS.size - 68}px;
    top: ${ICONS.y - 8}px;
    height: 16px;
  }
</style>
</head>
<body>
  <img class="scene" src="${dataUrl("src/renderer/assets/home/home-night.webp", "image/webp")}" alt="">
  <div class="veil"></div>
  <h1>Meet your new teammate.<em>Drag it into Applications.</em></h1>
  <svg class="arrow" viewBox="0 0 136 16" preserveAspectRatio="none" aria-hidden="true">
    <path d="M2 8H130" stroke="#efe8f2" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="0.1 7"/>
    <path d="M125 3L131 8L125 13" fill="none" stroke="#efe8f2" stroke-opacity="0.85" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
</body>
</html>`;

const browser = await launchChromium();
try {
  for (const scale of [1, 2]) {
    const png = await renderImage(browser, html, WINDOW, scale);
    const file = `dmg-background${scale === 2 ? "@2x" : ""}.png`;
    writeFileSync(join(OUT_DIR, file), png);
    console.log(`wrote assets/dmg/${file}`);
  }
} finally {
  await browser.close();
}

if (process.platform === "darwin") {
  execFileSync("tiffutil", [
    "-cathidpicheck",
    join(OUT_DIR, "dmg-background.png"),
    join(OUT_DIR, "dmg-background@2x.png"),
    "-out",
    join(OUT_DIR, "dmg-background.tiff"),
  ]);
  console.log("wrote assets/dmg/dmg-background.tiff");
} else {
  console.warn("Skipped the .tiff: tiffutil only exists on macOS.");
}

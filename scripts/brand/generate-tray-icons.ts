#!/usr/bin/env bun
/**
 * Menu bar icons from the Collabute mark.
 *
 *   PLAYWRIGHT_MODULE=…/playwright/index.mjs bun run scripts/brand/generate-tray-icons.ts
 *
 * Writes 18pt icons at @1x and @2x to assets/icons. `*Template` files are
 * black + alpha, so macOS tints them for light and dark menu bars. Recording
 * is the one coloured icon: the mark in recording red, which reads on both.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChromium, renderImage } from "./playwright";

const OUT_DIR = join(import.meta.dir, "..", "..", "assets", "icons");
const SIZE = 18;
const RECORDING_RED = "#ef4444";

/** Three quarters of a disc and a tab with one soft corner (r = R / 2). */
const MARK =
  "M9 1.5H16.5V5.25A3.75 3.75 0 0 1 12.75 9H16.5A7.5 7.5 0 1 1 9 1.5Z";

/** State badges sit on the lower right, cut out of the mark so they read apart. */
const BADGE = { cx: 14.25, cy: 14.25 };

type Badge = "none" | "dot" | "ring" | "alert";

function iconSvg(badge: Badge, color: string): string {
  const { cx, cy } = BADGE;
  const cutout =
    badge === "none"
      ? ""
      : `<circle cx="${cx}" cy="${cy}" r="${badge === "alert" ? 5 : 4.5}" fill="#000"/>`;

  let mark = "";
  if (badge === "dot") {
    mark = `<circle cx="${cx}" cy="${cy}" r="3" fill="${color}"/>`;
  } else if (badge === "ring") {
    mark = `<circle cx="${cx}" cy="${cy}" r="2.5" fill="none" stroke="${color}" stroke-width="1.25"/>`;
  } else if (badge === "alert") {
    mark = `<mask id="bang"><rect width="${SIZE}" height="${SIZE}" fill="#fff"/><rect x="${cx - 0.6}" y="${cy - 2.45}" width="1.2" height="2.9" rx="0.6" fill="#000"/><circle cx="${cx}" cy="${cy + 1.7}" r="0.68" fill="#000"/></mask><circle cx="${cx}" cy="${cy}" r="3.75" fill="${color}" mask="url(#bang)"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <mask id="cut"><rect width="${SIZE}" height="${SIZE}" fill="#fff"/>${cutout}</mask>
  <path d="${MARK}" fill="${color}" mask="url(#cut)"/>
  ${mark}
</svg>`;
}

const ICONS: { name: string; badge: Badge; color: string }[] = [
  { name: "trayIdleTemplate", badge: "none", color: "#000" },
  { name: "trayMeetingSoonTemplate", badge: "dot", color: "#000" },
  { name: "trayProcessingTemplate", badge: "ring", color: "#000" },
  { name: "trayErrorTemplate", badge: "alert", color: "#000" },
  { name: "trayRecording", badge: "none", color: RECORDING_RED },
];

const browser = await launchChromium();
try {
  for (const icon of ICONS) {
    const html = `<!doctype html><html><body style="margin:0;background:transparent">${iconSvg(icon.badge, icon.color)}</body></html>`;
    for (const scale of [1, 2]) {
      const png = await renderImage(
        browser,
        html,
        { width: SIZE, height: SIZE },
        scale,
        { transparent: true }
      );
      const file = `${icon.name}${scale === 2 ? "@2x" : ""}.png`;
      writeFileSync(join(OUT_DIR, file), png);
      console.log(`wrote assets/icons/${file}`);
    }
  }
} finally {
  await browser.close();
}

#!/usr/bin/env bun

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stampCapture } from "./feature-intro/provenance";
import { dirname, extname, join } from "node:path";

/*
 * Feature intro image = the feature's real UI on a collabute.ai landscape.
 *
 *   1. Render the slide from test-results/feature-intro (shipped components,
 *      fixture data) and screenshot `[data-intro-capture]` at 2x.
 *   2. Pick a landscape plate from scripts/feature-intro/backgrounds (the
 *      website's own art), or paint a new one with --landscape (OpenRouter).
 *   3. Composite: plate edge to edge, the UI as a frosted card in the middle.
 *
 * Usage:
 *   bun run generate:feature-intro-image -- <id> <slide>
 *     [--background lavender-hills|dusk-lake|<path>]
 *     [--landscape "<scene, no UI and no text>"]
 *     [--theme light|dark]
 */

const WIDTH = 1536;
const HEIGHT = 1024;
const PLATES = ["lavender-hills", "dusk-lake"] as const;

function loadDotEnv(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

// Collabute's OpenRouter workspace only allows zero-data-retention endpoints,
// so the model must have one (openai/gpt-image-1 does not). Gemini image models
// generate through chat completions and take the plates as style references.
const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL =
  process.env.FEATURE_INTRO_IMAGE_MODEL?.trim() || "google/gemini-3-pro-image";

const LANDSCAPE_PROMPT = `Paint a wide landscape background in the exact style of the attached references from collabute.ai: soft photographic realism at golden or blue hour, a lavender, rose and dusky violet sky, rolling hills, wildflower meadows or still water, gentle haze, calm and spacious. Keep the center of the frame quiet and low in detail, because a product card will sit on top of it.

Forbidden: any text, letters, UI, cards, frames, logos, people, animals, buildings, vehicles, neon, oversaturated colors, fantasy elements, borders, watermarks.`;

interface Options {
  id: string;
  slide: string;
  background: string | null;
  landscape: string | null;
  theme: "light" | "dark";
}

function usage(): never {
  console.error(
    'Usage: bun run scripts/generate-feature-intro-image.ts <id> <slide> [--background <plate|path>] [--landscape "<scene>"] [--theme light|dark]'
  );
  process.exit(1);
}

function parseArgs(argv: string[]): Options {
  const positional: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const value = argv[i + 1];
      if (value === undefined) usage();
      flags[arg.slice(2)] = value;
      i += 1;
    } else {
      positional.push(arg);
    }
  }
  const [id, slide] = positional;
  if (!id || !slide) usage();
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    console.error("id must be a filename-safe slug");
    process.exit(1);
  }
  if (!/^[0-9]+$/.test(slide)) {
    console.error("slide must be a number, e.g. 1");
    process.exit(1);
  }
  return {
    id,
    slide,
    background: flags.background ?? null,
    landscape: flags.landscape ?? null,
    theme: flags.theme === "dark" ? "dark" : "light",
  };
}

function mimeFor(path: string): string {
  return extname(path).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
}

function toDataUrl(bytes: Buffer, mime: string): string {
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

function decodeImagePayload(payload: unknown): Buffer {
  const message = (
    payload as {
      choices?: {
        message?: { images?: { image_url?: { url?: unknown } }[] };
      }[];
    }
  )?.choices?.[0]?.message;
  const url = message?.images?.[0]?.image_url?.url;
  if (typeof url !== "string" || !url.startsWith("data:")) {
    throw new Error("OpenRouter response has no image");
  }
  const comma = url.indexOf(",");
  if (comma === -1) throw new Error("Invalid data URL from OpenRouter");
  return Buffer.from(url.slice(comma + 1), "base64");
}

async function paintLandscape(
  scene: string,
  references: string[]
): Promise<Buffer> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "--landscape needs OPENROUTER_API_KEY. Add it to .env (gitignored) or export it, or use --background with a plate instead."
    );
  }
  const response = await fetch(OPENROUTER_CHAT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      modalities: ["image", "text"],
      image_config: { aspect_ratio: "3:2" },
      provider: { zdr: true },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `${LANDSCAPE_PROMPT}\n\nScene: ${scene}` },
            ...references.map((path) => ({
              type: "image_url",
              image_url: { url: toDataUrl(readFileSync(path), mimeFor(path)) },
            })),
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`OpenRouter ${response.status}: ${await response.text()}`);
  }
  return decodeImagePayload(await response.json());
}

interface Locator {
  screenshot(options: { omitBackground?: boolean }): Promise<Buffer>;
}
interface Page {
  goto(
    url: string,
    options?: { waitUntil?: "load" | "networkidle" }
  ): Promise<unknown>;
  waitForSelector(
    selector: string,
    options?: { timeout?: number }
  ): Promise<unknown>;
  locator(selector: string): Locator;
  setContent(html: string, options?: { waitUntil?: "load" }): Promise<void>;
  screenshot(options: { type?: "png" }): Promise<Buffer>;
  close(): Promise<void>;
}
interface Browser {
  newPage(options: {
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
    colorScheme?: "light" | "dark";
  }): Promise<Page>;
  close(): Promise<void>;
}

async function launchChromium(root: string): Promise<Browser> {
  // Playwright isn't a desktop dependency; the landing repo next door has it.
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    "playwright",
    join(root, "../collabute-landing/node_modules/playwright/index.mjs"),
  ].filter((value): value is string => Boolean(value));
  for (const specifier of candidates) {
    try {
      const mod = (await import(specifier)) as {
        chromium?: { launch: () => Promise<Browser> };
      };
      if (mod.chromium) return mod.chromium.launch();
    } catch {
      // try the next candidate
    }
  }
  throw new Error(
    "Couldn't load Playwright. Set PLAYWRIGHT_MODULE to a playwright/index.mjs path."
  );
}

async function captureUi(
  browser: Browser,
  baseUrl: string,
  options: Options
): Promise<Buffer> {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: options.theme,
  });
  try {
    const query = new URLSearchParams({
      intro: options.id,
      slide: options.slide,
      theme: options.theme,
    });
    await page.goto(
      `${baseUrl}test-results/feature-intro/index.html?${query}`,
      {
        waitUntil: "load",
      }
    );
    await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
    return await page.locator("[data-intro-capture]").screenshot({
      omitBackground: true,
    });
  } finally {
    await page.close();
  }
}

function compositeHtml(background: string, card: string): string {
  return `<!doctype html><html><head><style>
html,body{margin:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden}
.stage{position:relative;width:100%;height:100%;background:url(${background}) center/cover no-repeat}
.stage::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at center,rgb(255 255 255/0) 45%,rgb(40 20 60/0.18) 100%)}
.wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:1}
.frame{padding:12px;border-radius:28px;background:rgb(255 255 255/0.26);border:1px solid rgb(255 255 255/0.5);backdrop-filter:blur(18px) saturate(1.15);box-shadow:0 40px 80px -30px rgb(35 15 55/0.55),0 2px 6px rgb(35 15 55/0.12)}
.frame img{display:block;max-width:${Math.round(WIDTH * 0.56)}px;max-height:${Math.round(HEIGHT * 0.72)}px;border-radius:18px}
</style></head><body><div class="stage"><div class="wrap"><div class="frame"><img src="${card}"></div></div></div></body></html>`;
}

const options = parseArgs(process.argv.slice(2));
const root = process.cwd();
loadDotEnv(join(root, ".env"));
loadDotEnv(join(root, ".env.local"));

const platesDir = join(root, "scripts/feature-intro/backgrounds");
const platePath = (name: string) => join(platesDir, `${name}.jpg`);
const outputPath = join(
  root,
  "src/renderer/assets/feature-intros",
  `${options.id}-${options.slide}.png`
);

let backgroundBytes: Buffer;
let backgroundMime = "image/jpeg";
if (options.landscape) {
  backgroundBytes = await paintLandscape(
    options.landscape,
    PLATES.map(platePath)
  );
  backgroundMime = "image/png";
  const saved = join(platesDir, `${options.id}-${options.slide}.png`);
  writeFileSync(saved, backgroundBytes);
  console.log(`Painted landscape ${saved}`);
} else {
  const choice =
    options.background ?? PLATES[(Number(options.slide) - 1) % PLATES.length];
  const path = existsSync(choice) ? choice : platePath(choice);
  if (!existsSync(path)) {
    console.error(
      `No background plate "${choice}". Plates: ${PLATES.join(", ")}`
    );
    process.exit(1);
  }
  backgroundBytes = readFileSync(path);
  backgroundMime = mimeFor(path);
}

console.log("Starting the preview server…");
const { createServer } = await import("vite");
const server = await createServer({
  configFile: join(root, "vite.renderer.config.ts"),
  server: { port: 5199, strictPort: false, host: "127.0.0.1" },
  logLevel: "warn",
});
await server.listen();
const baseUrl = server.resolvedUrls?.local[0] ?? "http://127.0.0.1:5199/";

console.log(`Preview server at ${baseUrl}`);
const browser = await launchChromium(root);
try {
  console.log("Capturing the feature UI…");
  const card = await captureUi(browser, baseUrl, options);
  console.log("Compositing on the landscape…");
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    compositeHtml(
      toDataUrl(backgroundBytes, backgroundMime),
      toDataUrl(card, "image/png")
    ),
    { waitUntil: "load" }
  );
  const bytes = await page.screenshot({ type: "png" });
  await page.close();
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(
    outputPath,
    stampCapture(bytes, {
      id: options.id,
      slide: options.slide,
      background: options.landscape
        ? "painted"
        : String(options.background ?? "default"),
    })
  );
  console.log(`Wrote ${outputPath}`);
} finally {
  await browser.close();
  await server.close();
}

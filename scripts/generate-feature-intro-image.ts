#!/usr/bin/env bun

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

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
// generate through chat completions and take the style reference as an input.
const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.FEATURE_INTRO_IMAGE_MODEL?.trim() || "google/gemini-3-pro-image";

const STYLE_PROMPT = `Product UI schematic on lavender-grey paper (#f4f0f6) with a very faint grain. Flat 2D only. Match the attached style reference.

Composition: 2 to 6 capsule-shaped pills (fully rounded ends), near-white fill (#fbf9fc) with a 1px hairline border (#e2dae6). Each pill holds one tiny thin-line icon and a 1-4 word sentence-case label in plum ink (#2b2333), set in a clean geometric sans. Connect pills with thin soft-plum lines (#b6abc0) ending in small open arrowheads. At most one pill uses the deep violet accent (#6b3fa0, label and icon) to mark what Collabute does. Generous whitespace. Centered. No chrome, no window frame, no sidebar.

Allowed: capsule pills, hairline borders, thin connector lines, small monochrome or two-color brand-like glyphs, short labels.

Forbidden: photorealism, people, faces, hands, 3D, gloss, neon, decorative gradients, drop shadows heavier than 5%, screenshots of real apps, paragraphs of text, title case, mascots, isometric scenes, landscapes, pagination dots, carousel chrome, blue accents, textures other than faint paper grain.`;

function usage(): never {
  console.error(
    'Usage: bun run scripts/generate-feature-intro-image.ts <id> <slide> "<scene>"'
  );
  process.exit(1);
}

function parseArgs(argv: string[]): {
  id: string;
  slide: string;
  scene: string;
} {
  const [id, slide, scene] = argv;
  if (!id || !slide || !scene) usage();
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    console.error("id must be a filename-safe slug");
    process.exit(1);
  }
  if (!/^[a-z0-9]+$/i.test(slide)) {
    console.error("slide must be alphanumeric, e.g. 1");
    process.exit(1);
  }
  return { id, slide, scene };
}

function toDataUrl(path: string, mime: string): string {
  const bytes = readFileSync(path);
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

function decodeImagePayload(payload: unknown): Buffer {
  const message = (payload as {
    choices?: { message?: { images?: { image_url?: { url?: unknown } }[] } }[];
  })?.choices?.[0]?.message;
  const url = message?.images?.[0]?.image_url?.url;
  if (typeof url !== "string" || !url.startsWith("data:")) {
    throw new Error("OpenRouter response has no image");
  }
  const comma = url.indexOf(",");
  if (comma === -1) throw new Error("Invalid data URL from OpenRouter");
  return Buffer.from(url.slice(comma + 1), "base64");
}

async function generateImage(
  prompt: string,
  referencePath: string
): Promise<Buffer> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is required. Add it to .env (gitignored) or export it in your shell."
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
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: { url: toDataUrl(referencePath, "image/jpeg") },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${body}`);
  }

  return decodeImagePayload(await response.json());
}

const { id, slide, scene } = parseArgs(process.argv.slice(2));
const root = process.cwd();
loadDotEnv(join(root, ".env"));
loadDotEnv(join(root, ".env.local"));
const referencePath = join(root, "scripts/feature-intro/style-reference.jpg");
const outputPath = join(
  root,
  "src/renderer/assets/feature-intros",
  `${id}-${slide}.png`
);

const prompt = `${STYLE_PROMPT}

Scene to draw (labels and flow only; keep the style above):
${scene}`;

mkdirSync(dirname(outputPath), { recursive: true });
const bytes = await generateImage(prompt, referencePath);
writeFileSync(outputPath, bytes);
console.log(`Wrote ${outputPath}`);

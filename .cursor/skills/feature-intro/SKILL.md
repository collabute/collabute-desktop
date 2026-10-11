---
name: feature-intro
description: Author an in-app feature intro for a Collabute Desktop develop-to-master release. Use when a release PR needs What's New copy, a catalog entry, or a schematic intro image via OpenRouter.
---

# Feature intro

Read this only after [../create-pr/SKILL.md](../create-pr/SKILL.md) says the release is worth an intro.

One intro per release. Latest-only if users jump versions. Skip chores, refactors, patches, and `release:skip`.

## Catalog

Add one object to [`src/renderer/features/feature-intro/catalog/intros.ts`](../../../src/renderer/features/feature-intro/catalog/intros.ts).

```ts
interface FeatureIntro {
  id: string; // stable, e.g. "2026.34-automations"
  version: string; // display only, e.g. "2026.34.0"
  title: string;
  description: string;
  railStyle: "numbered-features" | "bullets" | "title-description";
  eyebrow?: string; // "Key features"
  items?: { title: string; description: string; image: string }[];
  image?: string; // filename in assets/feature-intros/
}
```

- `numbered-features`: 3–4 items, each with its own image (shared rail, highlight follows slide)
- `bullets`: short list + one `image`
- `title-description`: title + description + one `image`

`image` / `items[].image` are filenames only (`2026.34-automations-1.png`).

## Copy

Write like a label, not a launch post. Short words. One idea per line. No hype.

- Title: 2–5 words. Feature name, or `Introducing {name}`. No `!`.
- Description: one sentence. What it does. Stop.
- Item title: 1–4 words, a noun or verb phrase.
- Item description: one clause. Concrete. No “you can now”.
- Eyebrow: `Key features` or omit.

Ban: seamless, effortlessly, powerful, unlock, next-level, reimagine, delight, robust, leverage, supercharge, game-changing, revolutionary, introducing a new way, empowers, designed to.

```
# good
title: Introducing Automations
description: Trigger on events or schedules to investigate issues and open pull requests.
items:
  - Event-based triggers / Run when Slack, GitHub, or Linear fires.
  - Scheduled triggers / Run on a cadence you set.

# bad
title: Introducing a Smarter Way to Work
description: Unlock a seamless automation experience that empowers your team to effortlessly ship.
```

## Image

```bash
bun run generate:feature-intro-image -- <id> <slide> "<scene: 2-6 labeled nodes and arrows>"
# writes src/renderer/assets/feature-intros/<id>-<slide>.png
```

Reads `OPENROUTER_API_KEY` from the environment or local `.env` (gitignored). Put the key in `.env` or export it for the one command — never commit it, never add it to CI or the packaged app. Collabute's OpenRouter workspace only allows zero-data-retention endpoints, so the script uses `google/gemini-3-pro-image` (it has one; `openai/gpt-image-1` does not) through chat completions with `provider.zdr` set. Override with `FEATURE_INTRO_IMAGE_MODEL` only for another ZDR-capable image model. The script sends a locked prompt plus [`scripts/feature-intro/style-reference.jpg`](../../../scripts/feature-intro/style-reference.jpg), which is drawn by `scripts/brand/generate-feature-intro-reference.ts` (re-run it if the palette changes).

Pass only the **scene** (nodes + flow). Do not rewrite the style prompt.

**Must look like:** lavender-grey paper (`#f4f0f6`), near-white capsule pills with a hairline border, plum ink labels in sentence case, thin soft-plum connector lines with small open arrowheads, tiny line icons, 2–6 labels, lots of whitespace. At most one deep violet (`#6b3fa0`) pill for the step Collabute does. The modal frames the image as a card in both Night and Paper, so keep the paper background edge to edge.

**Forbidden:** photorealism, people/faces, 3D gloss, neon, decorative gradients, blue accents, title case, real-app screenshots, text walls, mascots, isometric cities.

Open the PNG. Regenerate if it looks like AI slop. Humans review the image in the PR.

## After writing

1. Point `image` / item images at the new filenames
2. Keep `id` unique and stable
3. Mention the intro in the release PR body

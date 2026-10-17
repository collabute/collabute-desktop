---
name: feature-intro
description: Author an in-app feature intro for a Collabute Desktop develop-to-master release. Use when a release PR needs What's New copy, a catalog entry, or intro images (the feature's real UI on a collabute.ai landscape).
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

Each image is the feature's **real UI** sitting on a **collabute.ai landscape**, the same look as the feature section on the website: the landscape fills the frame, and the UI sits in the middle as a frosted card.

1. Add a slide for each item to `INTROS` in [`test-results/feature-intro/preview.tsx`](../../../test-results/feature-intro/preview.tsx). Render the shipped components with fixture data, never a mockup. Use realistic names and copy, and no real customer data. Set `dialog: true` for components that open in a dialog, and `expand` to click a disclosure open first.
2. Generate:

```bash
bun run generate:feature-intro-image -- <id> <slide>
# writes src/renderer/assets/feature-intros/<id>-<slide>.png (1536×1024)
```

The script starts its own Vite server, screenshots `[data-intro-capture]` at 2x, and composites it onto a plate from [`scripts/feature-intro/backgrounds/`](../../../scripts/feature-intro/backgrounds/). Odd slides get `lavender-hills` and even slides get `dusk-lake`; pick one with `--background <name|path>`. Both plates come from the website (`collabute-landing/public/assets`), so add new website landscapes there when the site gets them. `--theme dark` captures the UI in Night.

Playwright isn't a desktop dependency. The script uses `PLAYWRIGHT_MODULE` if it's set, otherwise the copy in `../collabute-landing/node_modules`.

**Optional new landscape:** `--landscape "<scene, no UI or text>"` paints a fresh plate with OpenRouter, using the website plates as style references, and saves it next to them. It reads `OPENROUTER_API_KEY` from the environment or local `.env` (gitignored). Never commit the key or add it to CI. Collabute's OpenRouter workspace only allows zero-data-retention endpoints, so the script uses `google/gemini-3-pro-image` with `provider.zdr` set. The website plates need no key.

**Must look like:** a soft photographic dusk landscape (lavender, rose and violet sky, hills, meadows or water) and a crisp, legible UI card in the middle. One card per image.

**Forbidden:** AI-drawn UI, made-up screens, people or faces, text painted into the landscape, more than one card.

Open each PNG and check that the text is sharp, that nothing is focused or hovered by accident, and that dates and times read correctly. Humans review the images in the PR.

## After writing

1. Point `image` / item images at the new filenames
2. Keep `id` unique and stable
3. Mention the intro in the release PR body

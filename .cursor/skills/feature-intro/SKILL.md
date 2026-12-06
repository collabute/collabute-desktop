---
name: feature-intro
description: Author an in-app feature intro for a Collabute Desktop develop-to-master release. Use when a release PR needs What's New copy, a catalog entry, or intro images (the feature's real UI on a collabute.ai landscape).
---

# Feature intro

One intro per release, added to `src/renderer/features/feature-intro/catalog/intros.ts`. The shape is `FeatureIntro` in `catalog/schema.ts`. `catalog/intros.test.ts` checks the mechanics: schema, id prefix, 3–4 items for `numbered-features`, word counts, one-sentence description, banned words, images that exist. Run it with `bun test src/renderer/features/feature-intro`.

## Copy

Write like a label, not a launch post: what it does, then stop. Item descriptions are one concrete clause, not "you can now".

```
good: Introducing Automations / Trigger on events or schedules to investigate issues and open pull requests.
bad:  Introducing a Smarter Way to Work / A new automation experience that helps your team ship.
```

## Images

Each image is the feature's real UI as a frosted card on a collabute.ai landscape. Never AI-drawn UI, made-up screens, people, or text painted into the landscape.

1. Add a slide per item to `INTROS` in `test-results/feature-intro/preview.tsx`, rendering the shipped components with fixture data (`dialog: true` for dialogs, `expand` to open a disclosure first).
2. `bun run generate:feature-intro-image -- <id> <slide>` writes `src/renderer/assets/feature-intros/<id>-<slide>.png`. It needs Playwright from `../collabute-landing/node_modules` (or `PLAYWRIGHT_MODULE`). `--theme dark` captures Night; `--background <name>` picks a plate.
3. A new landscape (`--landscape "<scene>"`) needs `OPENROUTER_API_KEY` in `.env`. If it's missing, ask for it; don't skip the image or commit the key.
4. Open every PNG: sharp text, nothing hovered or focused by accident, dates read right.

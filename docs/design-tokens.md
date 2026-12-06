# Design tokens

The app's colours, shadows, motion and type live as CSS custom properties in `src/renderer/index.css`. `scripts/export-design-tokens.ts` reads them and writes `docs/design-tokens.json`, so collabute.ai (or anything else) can use the same values without copying them by hand.

```bash
bun run scripts/export-design-tokens.ts          # regenerate docs/design-tokens.json
bun run scripts/export-design-tokens.ts --check  # exit 1 if the JSON is stale (for CI)
bun test scripts/export-design-tokens.test.ts    # parser tests
```

CI fails when the JSON is stale, so run the export after changing a token.

## Themes

| Theme | Selector | Look |
|---|---|---|
| Night (default) | `:root, [data-theme="dark"]` | Near-black canvas `#0d0d0d`, pearl ink `#efe8f2`, lavender accent `#b4a5f5` |
| Paper | `[data-theme="light"]` | Lavender-grey paper `#f4f0f6`, plum ink `#2b2333`, deep violet accent `#6b3fa0` |

Paper only overrides some properties in CSS. The JSON gives each theme the full set, with Paper inheriting whatever it doesn't override, so a consumer never needs fallback logic.

## What's in the JSON

```json
{
  "source": "src/renderer/index.css",
  "themes": {
    "night": {
      "selector": ":root, [data-theme=\"dark\"]",
      "tokens": {
        "background": { "value": "#0d0d0d", "category": "color" },
        "success": { "value": "#86d6a8", "category": "color", "source": "var(--tone-mint)" },
        "shadow-elevated": { "value": "inset 0 1px 0 rgb(255 255 255 / 0.06), 0 34px 80px rgb(0 0 0 / 0.55)", "category": "shadow" }
      }
    },
    "paper": { "selector": "[data-theme=\"light\"]", "tokens": { "…": "…" } }
  }
}
```

- **Names** drop the leading `--`: `--tone-mint` is `tone-mint`.
- **`value`** is fully resolved. `var()` references are followed within the theme (including fallbacks), so `success` reads `#86d6a8` in Night and `#1f7a4a` in Paper. `color-mix()` stays as written, with its inputs resolved.
- **`source`** is the declaration as written, present only when it differs from `value`. Use it to keep an alias (`success` → `tone-mint`) instead of a raw hex.
- **`category`** is one of `color`, `shadow`, `motion`, `radius`, `font`, `other`, picked from the name first (`--shadow-*`, `--ease-*`, `--motion-*`, `--radius-*`, `--font-*`) and then from the value.

Rules scoped below a theme root (`[data-theme="light"] .card`) and reduced-motion overrides aren't tokens and are skipped. Tailwind's `@theme inline` aliases (`--color-background: var(--background)`) are skipped too; they only map tokens to utility names.

## The tokens worth knowing

**Surfaces and ink.** `background`, `card`, `popover`, `muted`, `border`, `foreground`, `muted-foreground`. Hairlines use `border`; cards sit on `card` with a `border` edge.

**Accent.** `lavender` means "Collabute did this": links, eyebrows on AI work, marks on things the app did. `accent` is the filled version for primary CTAs. Neither is decoration.

**Tones.** `tone-mint` (done, success), `tone-sand` (needs attention), `tone-rose` (error), `tone-sky`, `tone-peach`, `tone-lilac`, `tone-lavender`. `success` and `warning` alias mint and sand, so status reads the same everywhere. `recording` is the one red, kept for the record indicator.

**Speakers.** `speaker-self` and `speaker-1` to `speaker-8`, shared with the tones.

**Type.** `font-ui` (Geist), `font-display` (Fraunces, soft and non-wonky: `font-variation-settings: "SOFT" 100, "WONK" 0`), `font-code` (Geist Mono). Fraunces is for display moments of about 20px and up, never controls.

**Shape.** `radius` (14px base), `radius-control`, `radius-small`, `radius-panel`, `radius-dialog`. Buttons, chips and toggles are pills; cards are 16–22px.

**Elevation.**
- `shadow-floating`: popovers, menus, dialogs.
- `shadow-elevated`: a surface lifted off the page, after the website's security panel. Night is `0 34px 80px rgb(0 0 0 / 0.55)` with a 6% white top highlight; Paper is a softer plum drop with a white highlight. In the app: the `shadow-elevated` utility (used on the weekly receipt).
- `chat-shadow`: chat cards and the composer.

**Motion.**
- `ease-settle` `cubic-bezier(0.22, 1, 0.36, 1)`: the default ease, the same curve as the website's `--ease-smooth-out`.
- `ease-overshoot` `cubic-bezier(0.34, 1.56, 0.64, 1)`: settles just past the mark, for "it landed" moments (saved, sent). The website uses it for the call graph's nodes. In the app: the `ease-overshoot` utility and the `animate-landed` class.
- `motion-fast` 120ms, `motion-normal` 180ms, `motion-slow` 240ms: UI feedback.
- `motion-headline` 1.35s and `motion-headline-follow` 0.28s: the website's slow headline arrival (`hero-title-arrive`), and the delay before the line under it. In the app: `headline-arrive` on the headline, `headline-arrive-sub` on the line under it. Both switch off under reduced motion.

## Using the JSON on collabute.ai

The website can import the file at build time and emit CSS variables, so its marketing pages and dashboard follow the app:

```ts
// collabute-landing, e.g. scripts/sync-app-tokens.ts
import tokens from "../../collabute-desktop/docs/design-tokens.json";

const block = (selector: string, set: Record<string, { value: string }>) =>
  `${selector} {\n${Object.entries(set)
    .map(([name, token]) => `  --app-${name}: ${token.value};`)
    .join("\n")}\n}`;

const css = [
  block(":root", tokens.themes.night.tokens),
  block('[data-theme="light"]', tokens.themes.paper.tokens),
].join("\n\n");
// write css to src/app/app-tokens.css and @import it from globals.css
```

Notes for that side:

- Prefix the variables (`--app-`) or pick the categories you need, because the website already defines some of the same names (`--ease-smooth-out`, its own colours).
- Don't fetch the file from GitHub at runtime; copy it in at build time or vendor it, so a token change ships with a reviewed website build.
- To keep an alias instead of a hex (for example `success` pointing at `tone-mint`), read `source` and emit `var(--app-tone-mint)`.

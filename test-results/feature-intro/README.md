# Feature intro UI

Renders the real feature UI used in the in-app feature intro images. Each slide is a shipped component with fixture data, wrapped in `[data-intro-capture]`. `scripts/generate-feature-intro-image.ts` screenshots that element and places it on a collabute.ai landscape plate (see `.cursor/skills/feature-intro/SKILL.md`).

Open by hand with `bun x vite --config vite.renderer.config.ts --port 5184`, then `/test-results/feature-intro/index.html?intro=<catalog id>&slide=<n>`. Add `&theme=dark` for Night.

- `2027.18-obvee`:
  1. Obvee's answer card (`ObveePreview`)
  2. Settings › Voice › Obvee, with the shortcut row
  3. The setup welcome tour, Obvee slide

- `2026.43-calendars`:
  1. iCloud calendar picker
  2. Other calendar accounts (Fastmail, Nextcloud, Zoho)
  3. Calendly booking details with answers open
  4. Book meeting approval card

`window.collabute` is mocked with `installIpcMock`, so components that call IPC get empty results.

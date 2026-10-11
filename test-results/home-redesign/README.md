# Home redesign (new design language)

Home now follows collabute.ai's design language: a near-black canvas with pearl ink and a lavender accent ("Night"), or lavender-grey paper with plum ink ("Paper"). Display moments use Fraunces, UI text uses Geist, and times use Geist Mono. Color tokens changed app-wide in `src/renderer/index.css`. Fonts load from `src/renderer/fonts.ts`, because Tailwind inlines CSS `@import`s and loses the font file paths.

The page, from top to bottom:

- **Landscape**: one scene re-lit for five parts of the day: dawn (5–8), morning (8–12), afternoon (12–17), evening (17–20) and night (20–5). The text color on the sky is picked per scene. When a boundary passes while the app is open, the new scene crossfades in.
- **Greeting**: "Good morning, {name}." with an italic second line and a summary line. Both are built only from real counts (`lib/home-summary.ts`).
- **Your day**: a 12-hour ruler starting one hour before now. Meetings appear as slim bars labeled with start time and title, plus a now marker and a summary such as "Free until 11:00 · 3 meetings left · 1h 35m in calls". In the evening, once nothing is left today, it previews tomorrow instead.
- **Needs you**: proactive deck cards, three visible with the rest behind "N more".
- **Meetings**: the next 24 hours plus the last recorded meeting. The next or live meeting is highlighted.

The fixture imports the real `HomeViewMinimal`, `SidebarMinimal` and `MainContentHeader` and mocks IPC. Serve it with `bun x vite --config vite.renderer.config.ts --port 5181`, then open `/test-results/home-redesign/index.html`. Vite doesn't watch `test-results/`, so restart it after editing the fixture.

- `?time=HH:MM` pins the clock
- `?theme=light` switches to the Paper theme
- `?state=empty` shows no deck and no meetings
- `?state=loading` leaves the deck request pending

[Morning](morning.png) · [Dawn](dawn.png) · [Afternoon](afternoon.png) · [Evening, tomorrow preview](evening.png) · [Night](night.png) · [Paper morning](paper-morning.png) · [Paper night](paper-night.png) · [Empty](empty.png) · [Loading](loading.png) · [Narrow window](narrow.png)

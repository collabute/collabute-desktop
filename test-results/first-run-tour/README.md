# First-run tour engine

`src/renderer/features/tour` is a small spotlight tour that replaces the deleted react-joyride tour. It stays on the screen it starts on and never navigates: a step whose anchor isn't there within about 500 ms is passed over.

- **Anchors**: spread `tourAnchor("sidebar.meetings")` onto the target. The engine tracks it with a ResizeObserver plus scroll and resize listeners, and scrolls it into view (`block: "nearest"`) when its step starts.
- **Spotlight**: the app dims around the anchor's padded rectangle, with a corner radius taken from the target. The dim is four flat bands and four small corner pieces around the opening, so nothing the size of the window is painted or animated after the tour fades in: going to the next step closes the old opening and opens the new one, and only those two rectangles change. A full-viewport layer takes every click while the tour runs, with `-webkit-app-region: no-drag` so the title bar can't swallow them.
- **Card**: a Radix Popover anchored to the rectangle, so it flips on collision and keeps focus. Eyebrow with "2 of 5", serif headline with an italic second line, progress dots, Next or Done (or the last step's `action`), Back from step 2, and Skip tour. On the last step there is nothing left to skip, so Skip tour and Escape finish the tour instead, and the button reads Done when the step has an `action`. Before that, Escape skips, Enter and the forward arrow go on, the backward arrow goes back; arrows follow the text direction.
- **Layering**: both layers are z-50 and mounted in `<body>` only while the tour runs, so `useNativeViewOcclusion` hides the native browser view on its own.
- **Events**: `TourHost` reports `started`, `step_viewed` (once per arrival at a step, not again after a pause), `next`, `back`, and `skipped` or `finished` through `onEvent`, and calls `onFinish` once. It doesn't call analytics itself.

The preview runs the engine over a stand-in shell (sidebar and a Home-like page, not the real Home) with six steps; step 3 points at an anchor that isn't on the page, so the count drops from 6 to 5 once it's passed. Serve it with `bun x vite --config vite.renderer.config.ts --port 5191`, then open `/test-results/first-run-tour/index.html`.

- `?step=<1-6>` clicks Next until that step is on screen
- `?theme=light` switches to Paper
- `?lang=fa` or `?lang=ar` for right-to-left
- `?compact=1` narrows the sidebar to icons

Every event is pushed to `window.__tourEvents`.

[Dark](dark.png) · [Light, after the missing step](light.png) · [Persian, RTL](rtl.png) · [Arabic, RTL, light](rtl-ar-light.png) · [Compact sidebar](compact.png) · [Narrow window, last step with an action](narrow.png)

## The real tour on Home

In the app, "Take the tour" in the account menu replays it. To see the whole first run (the tour, then the first-ask card) on an account that already finished setup, start a dev run with `VITE_COLLABUTE_FIRST_RUN_TOUR=1`, for example `VITE_COLLABUTE_FIRST_RUN_TOUR=1 bun run dev:develop`. It starts the first-run tour over on every launch and does nothing in a packaged build.

`home.html` runs `FirstRunTour` with the real step catalog over the real `SidebarMinimal` and Home (`FlowHome`), with IPC mocked. It takes the same `?step=<1-5>`, `?theme=light`, `?lang=fa|ar`, and `?compact=1`; on a Mac user agent all five stops show.

[Obvee, dark](home-1-talk-dark.png) · [Activity, light](home-2-jobs-light.png) · [Meetings, Persian](home-3-meetings-fa.png) · [Dictation, compact sidebar](home-4-dictation-compact.png) · [Your tools, dark](home-5-account-dark.png) · [Your tools, Arabic, light](home-5-account-ar-light.png)

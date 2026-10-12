# Chat artifacts (files the agent creates)

The agent can now create web pages, PDFs, Word documents and images in chat (spec: `docs/superpowers/specs/2026-10-12-chat-artifacts-design.md`). The file appears as a card in the reply and fills in while it is being written. When it's done, the card shows Expand, Save…, Open, Copy (images) and Add to Documents (PDF and Word). A revision becomes the next version of the same file, and a version switcher appears once there are two or more versions.

This preview renders the real home chat: `SidebarMinimal`, `MainContentHeader` and `HomeViewMinimal` (which includes the thread and the composer), all driven by the real `useChat` hook. `window.collabute` is mocked with `installIpcMock`. `chat.onStream` and `chat.sendMessage` play back a scripted turn of meeting-service stream events: `conversation_id`, `step`, `reasoning`, `tool_call createArtifact`, `artifact` (generating with `delta` chunks, then ready), `tool_result` (a `ChatArtifactSummary`), `chunk`, and `done`. Those events go through the same `use-chat` code path the app uses. Every `window.collabute.artifacts` method is mocked from `fixtures/`.

Serve with `bun x vite --config vite.renderer.config.ts --port 5184`, then open `/test-results/chat-artifacts/index.html`. Vite doesn't watch `test-results/`, so restart it after editing the fixture.

- `?scenario=html` (the default): "Make a one-page launch brief…". The page streams in about 60 chunks, about 70 ms apart.
- `?scenario=pdf`: a two-page A4 Q3 board update, with a KPI table and a bar chart.
- `?scenario=docx`: a customer interview guide, streamed as Markdown.
- `?scenario=image`: a hero illustration. It generates for about 3 s, then `fetchFile` returns `fixtures/hero.png`.
- `?scenario=revision`: the brief (v1) is restored from history through the `generated_artifact` display part. Then "Make the headline bigger and add a timeline" streams v2, and the v1/v2 switcher appears.
- `?scenario=all`: the brief, the guide and the image, restored from history. This one is for a still screenshot.
- `?theme=light` switches to Paper. `?lang=fa` switches to Persian, right to left, with Persian messages and a Persian launch brief. The PDF, Word and revision content stays in English.
- `?autoplay=0` stops the automatic send. Otherwise, 800 ms after load, the scenario's message is typed into the composer and sent.
- `?time=HH:MM` pins the clock (`../home-redesign/fake-time.ts`).

**Preview frame shim (harness only).** The card frames agent HTML at `collabute-artifact://<token>/?v=N`, a scheme that Electron's main process serves. A plain browser can't load that scheme. `preview.tsx` catches the iframe `src` as React sets it, and a MutationObserver covers anything else. Either way, the shim swaps `src` for `srcdoc`, using the HTML the mocked `artifacts.setPreviewHtml` stored for that token. It prepends the spec's preview CSP as a `<meta>` plus main's link guard, and keeps the card's `sandbox` attribute. Each live refresh mounts a new frame with a new `?v=`, and each of those goes through the same swap.

Fixtures follow the generator rules: one self-contained file each, inline CSS and SVG only, and no network. `hero.png` was rendered from an SVG with headless Chromium.

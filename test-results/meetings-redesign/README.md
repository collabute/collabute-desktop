# Meetings list redesign

The Meetings page now uses the new design language:

- **Header:** a serif "Meetings. / *Everything that was said.*" with a stat line built from recorded time ("14 meetings · 7 hours remembered in October").
- **Controls:** pill chips for Today, With tasks, Sort and Filters, plus a search field that is always visible. The old hover-to-expand search is gone.
- **Rows:** a weekday over a serif day number, shown once per day. Under each title, a status line shows live, notes still being written, failed, "in 1h 20m", prep ready, or shared by. Source sits in a light logo tile, length is in mono, and the outcome column says "N to review" (lavender) or "All clear". Rows are separated by hairlines.
- **Up next:** the next upcoming meeting gets a soft lavender wash.
- **People:** avatars are tinted per person from the brand palette.
- **States:** loading shows skeleton rows. Empty, no-match and error states use the serif headline style.

Columns adapt to the container: at 980px and wider you see People, Source, Length and Outcome; at 720px, People and Outcome; narrower than that, everything moves into the status line.

Preview: serve with `bun x vite --config vite.renderer.config.ts --port 5181` and open `/test-results/meetings-redesign/index.html`. Parameters are `?time=HH:MM`, `?theme=light` and `?state=empty|loading`.

[List](list.png) · [Wide](wide.png) · [Paper](light.png) · [Narrow](narrow.png) · [Empty](empty.png) · [Loading](loading.png)

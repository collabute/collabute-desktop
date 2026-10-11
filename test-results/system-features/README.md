# System polish and small features

Preview harness for the design-language pass: empty states, elevation and motion tokens, icon stroke, the Friday receipt, the zero-retention switch and the founder note.

Serve with `bun x vite --config vite.renderer.config.ts --port 5183`, then open `/test-results/system-features/index.html`. Vite doesn't watch `test-results/`, so restart it after editing the fixture.

- `?view=home&date=2026-10-09&time=16:00`: Home on a Friday, with the weekly receipt (`fake-date.ts` pins the date and time)
- `?view=home&receipt=preview`: the receipt on any day (sets `collabute.weeklyReceipt.preview`)
- `?view=settings&tab=profile` / `tab=about`: Privacy section and founder note
- `?view=empty`: real hosts of `EmptyState` (sidebar folders, `MeetingsView`, run history, search dropdown, folder detail)
- `?view=tiles`: the four landscape crops at both sizes
- `&theme=light`: Paper

## What changed

- **Empty states** show a small crop of the Home landscape (Night scene in Night, dawn in Paper) and a Fraunces one-liner. Four crops (`orb`, `horizon`, `rock`, `field`) are picked from the title, or set with `scene`. `compact` keeps 13px text; `minimal` is still text only. `icon` is accepted but no longer drawn.
- **Weekly receipt** on Home, Fridays only: meetings captured, decisions logged, tickets created, follow-ups sent, pull requests merged and routines run, plus minutes recorded. Every number is counted from meetings, their trails and routine runs; lines with nothing to count are left out, and the card hides when the week is empty. "Hide until next week" remembers the week. "Save image" and "Copy image" draw the receipt with the 2D canvas.
- **Zero retention** in Profile: the switch gives a little, springs back, and the label turns into "Sorry, we don’t do that here." for 2.6s. Screen readers hear why; the switch never reports itself as off.
- **Founder note** on About, signed "— Behrooz".
- **Headlines** arrive over 1.35s; the line under them follows 0.28s later. Off under reduced motion.
- **Icons** default to a 1.75 stroke.

[Receipt, Night](receipt-night.png) · [Receipt, Paper](receipt-paper.png) · [Receipt, narrow](receipt-narrow.png) · [After Save image](receipt-saved.png) · [Exported PNG](receipt-export.png) · [Privacy, refused](privacy-refused.png) · [Privacy, Paper](privacy-refused-paper.png) · [Switch mid-nudge](privacy-nudge.png) · [About](about.png) · [About, Paper](about-paper.png) · [Empty states](empty.png) · [Empty states, Paper](empty-paper.png) · [Tile crops](empty-tiles.png) · [Tile crops, Paper](empty-tiles-paper.png) · [Icon stroke](icon-stroke.png)

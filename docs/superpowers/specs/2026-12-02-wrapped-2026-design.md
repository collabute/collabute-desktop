# Collabute Wrapped 2026 — Design

**Date:** 2026-12-02
**Status:** Design approved direction (mockup v2), build not started
**Mockup:** https://claude.ai/artifact/6js29vdESAbtHabu7R8sMJ (private; source in [`2026-12-02-wrapped-2026/mockup/`](2026-12-02-wrapped-2026/mockup/index.html))

## Goal

Give each user a year-in-review story, like Spotify Wrapped and Apple Music Replay. It should feel personal, take about a minute and a half to play through, and end with an image people want to post. It ships in December 2026, so it has to work with data we already have and add no new tracking.

It should look like collabute.ai, not like a generic stats screen: the same landscapes at dusk, Fraunces headlines with one italic word, and dark glass panels.

## What the data supports

| Source | Since | Good for |
|---|---|---|
| `meetings` (`actualStart/End`, `status`, `mode`, `createdBy`) | Dec 2025 (full year) | Meeting count, hours, busiest month/day/hour, longest meeting |
| `meeting_participants` (`email`, `displayName`, `matchedUserId`) | full year | Top people, people met, new people |
| `transcriptions` (`wordCount`, `durationSeconds`) and `transcription_segments` (speaker attribution) | full year | Talk time vs listening time (see Phase 0) |
| `meeting_detected_actions` | full year | Action items captured, plus a few examples for the list |
| Local `DictationStats.days` (on each Mac, lifetime) | user's install date | Flow words per day for the whole year, streaks, minutes saved |
| `flow_daily_stats` (gateway) | **2026-11-11** | Top apps and categories, but only since November |
| `flow_activation.words_total` | 2026-11-09 | Fallback total when the Mac has no local stats |
| Existing `/flow/insights` | last 30 days | Words per minute and speed percentile |

Data we don't have: counts of Flow agent turns, iMessage agent use, and Obvee tasks over the year. These are left out of 2026. Tracking for them is listed under "Before Wrapped 2027".

Local dictation history is capped at 500 takes (`DICTATION_HISTORY_LIMIT`), so it can't show per-app data for the year. Only the per-day word counts in `DictationStats.days` cover the whole year.

## Phase 0 findings (2026-12-02)

- 201 completed meetings in 2026 (first on 2026-02-17). Only 8 users have ≥ 5 meetings of ≥ 2 min, so most users get the short story (opening, Flow chapters, finale). Meeting stats count COMPLETED meetings between 2 min and 4 h.
- Top people and new people: participant rows are almost always the recording user; only 1 user has ≥ 3 other people. The chapters stay but are hidden by their thresholds.
- Talk share is measured by text (characters), not time: segment timestamps on desktop transcripts are quantised and mostly zero-length. It's counted only for standard-mode desktop recordings with both the user's speech ('me' = mic) and others' speech and ≥ 500 characters, and shown when there are ≥ 3 such meetings (5 users today). Mic bleed without headphones can inflate the share.
- Action items start in July 2026 (feature launch); dismissed ones are excluded. Flow apps start 2026-11-12. 72% of Flow words have category 'other', so categories leave 'other' out.
- All endpoint queries run in under 5 ms for the heaviest user.

## The experience

### Shape

- It plays **full-window inside the Collabute app**, one chapter per screen. It isn't a phone-sized card inside the window.
- Each chapter has three parts:
  - a landscape background,
  - a centred headline and one-line lede, like the website hero,
  - one data panel in the lower half.
- It plays by itself at **9 s per chapter**. You can also move by:
  - clicking the right 70% of the window (forward) or the left 30% (back),
  - ← / →,
  - clicking a progress segment.
- Space pauses. Opening the share sheet or revealing a meeting title also pauses.
- At narrow widths (under 700 px: small windows, Windows, a future mobile build) the same story switches to a portrait layout. Portrait is also the shape of the share image.

### Chapters

A chapter only shows when its threshold is met. A user who meets no meeting threshold gets the opening, the Flow chapters and the finale.

| # | Background | Headline (italic part in *stars*) | Data panel | Show if |
|---|---|---|---|---|
| 1 | Stone archway in a lavender meadow | Your year, *played back.* | Lede with the year's three totals; **Begin** and **Skip to the end** buttons | always |
| 2 | Obelisk on pale dunes | 312 hours *in the room.* | Glass pill with three facts: meetings, average length, workdays | ≥ 5 meetings (2 min–4 h) |
| 3 | Lake with one peak mirrored | Your year had *a peak.* | Meetings per month drawn as a glowing line across the lake's reflection, peak marked "Oct · 61 meetings", month initials below | ≥ 5 meetings (2 min–4 h) |
| 4 | Stepping stones to an island | 3 hours, 12 minutes. Your *longest* meeting. | "Show the title" chip that reveals the title (in the app only); busiest day in the lede | ≥ 5 meetings (2 min–4 h) |
| 5 | Ring of standing stones | The people who *shaped* your year. | Glass list of top 5 people: initials avatar in speaker colours, name, bar, "meetings · hours" | ≥ 3 distinct people |
| 6 | Dandelion seeds over hills | 214 people. *97* of them new. | Glass dot grid, one dot per person, people first met this year lit in speaker colours | ≥ 5 people |
| 7 | Lake at night, faint aurora | You *listened* more than you spoke. | Recording-style waveform, the user's share in lilac; persona chips Listener / Collaborator / Driver | ≥ 3 qualifying meetings (see Phase 0) |
| 8 | Stone terraces of water | 1,284 things *followed through.* | "Today"-style list of 5 real action items from the year, each with its app icon, date and a check | ≥ 5 action items |
| 9 | Wind through silver grass | 148,920 words. *No typing.* | The site's "Listening" pill with a waveform of weekly Flow words; two glass chips: words per minute, speed percentile | ≥ 500 Flow words |
| 10 | Glowing flower path through a valley | 23 days *in a row.* | Glass heatmap of the year (12 rows × 31 days), the streak outlined in cream | streak ≥ 3 days |
| 11 | none (black with a soft lilac glow) | Most of it went to *Slack.* | Glass list of top 5 apps with icons and bars, labelled "since Nov 11" | ≥ 200 Flow words since Nov 11 |
| 12 | Sunrise over a sea of clouds | That was *2026.* | The summary share poster, with **Share your year** and **Watch again** | always |

Personas for chapter 7 (talk share): under 30% "The Listener", 30–55% "The Collaborator", over 55% "The Driver".

Headlines follow the site's voice: short, with one italic phrase. Write ledes as plain sentences with one fact each.

Chapter 8 uses titles of real action items. They show only in the app and never on a share image.

## Design language

All of this is from collabute.ai (`collabute-landing/src/app/globals.css`, `header.tsx`, hero section). The app already loads the same fonts (`src/renderer/fonts.ts`), including Fraunces with the SOFT axis.

**Type**
- Headline: Fraunces 400, `clamp(30px, 5.4cqw, 76px)`, line-height 1.02, letter-spacing −0.028em, `font-variation-settings: "SOFT" 100, "WONK" 0`. The italic word is Fraunces italic 360 at `1em + 2px` (`.hero-title-emphasis`).
- Lede: Geist 430, 15–17 px, line-height 1.55, max 34rem.
- Labels and numbers in panels: Geist Mono 500, 11.5–12 px, `#8a8a8a`.
- Big numbers inside panels: Fraunces 400 with the SOFT axis.

**Colour**

| Token | Value | Use |
|---|---|---|
| landing black | `#0d0d0d` | Base, scrims, glass |
| ink | `#3d3446` | Headline on light skies; primary button on light skies |
| cream | `#f6efe6` | Headline on dark skies; primary button text |
| lilac | `#b4a5f5` | The user's own data (their talk share, streak, top bar) |
| speaker 1–6 | `#b4a5f5 #86d6a8 #f3b88a #9cc4ee #f0a3bf #e6cf8f` | People avatars and new-people dots |
| success | `#86efac` | Checks on action items |

**Tone per chapter.** Each chapter is marked `light` or `dark`:
- **light** (most of them): ink headline, `rgb(61 52 70 / .78)` lede, and a soft lilac haze behind the copy (a blurred radial gradient) so text stays readable over busy scenery. Primary button is ink with cream text, like the site's "Download for Mac".
- **dark** (night lake, apps): cream headline with a faint shadow, cream button.

Every chapter fades to black at the bottom. The scrim strength is set per chapter, so the glass panels and controls always sit on dark ground.

**Glass.** Copied from `.site-header-bar`:
- background `color-mix(in srgb, #0d0d0d 70%, transparent)`,
- `backdrop-filter: blur(24px)`,
- 1px border `rgb(255 255 255 / .14)`.

Panels use a 14px radius. The top bar and controls are full pills.

**Chrome**
- **Top:** a centred glass pill with the Collabute logo, "Collabute" and a "Your 2026 · 03/12" counter. A round glass close button sits beside it, like the site's download button.
- **Bottom:** a glass pill with ‹, 12 progress segments, ›, pause, a divider and Share.
- **Narrow widths:** the ‹ › arrows and the word "Collabute" hide.

**Motion**
- **Backgrounds:** crossfade over 1.1 s, then drift slowly (scale 1.03 → 1.12 over 11 s). A chapter can set its own zoom and origin to move the subject away from the text. Chapter 1 does this to keep the archway clear of the headline.
- **Text:** copy arrives like the site hero (`hero-title-arrive`: 0.65rem rise, 1.35 s, `cubic-bezier(.22,1,.36,1)`), plus a 6px blur-in. The lede follows at 0.14 s and the panel at 0.32–0.5 s.
- **Panels:**
  - list rows stagger in at 90–120 ms each, and their bars grow from the left;
  - dots pop in;
  - waveform bars rise;
  - the October line draws in over 2.2 s, then its fill and peak label fade in.
- **Big numbers** in headlines count up over 1.3 s.
- `prefers-reduced-motion`: no drift and no animation. Everything shows in its final state.

**Backgrounds.** There are 11 new images, generated with the Grok CLI (`image_gen`). They are not the website's own photos. The prompts are in [`backgrounds-source/grok-prompt.md`](2026-12-02-wrapped-2026/backgrounds-source/grok-prompt.md). The shared style line is: soft surreal 3D landscape at dusk, lavender/lilac/dusty pink, empty sky in the upper half for the headline, no people, no text. The mockup's copies are in `mockup/img/`.

## Sharing

- Share opens a glass sheet over the chapter. It shows a **9:16 poster** made from that chapter:
  - its background,
  - a small glass logo pill,
  - the headline in the first person ("My year peaked in *October.*"),
  - a glass stat block,
  - a "MY 2026 · COLLABUTE.AI" footer.
- The finale poster uses a 2×2 stat block (hours, people, Flow words, action items).
- Formats: Story 1080×1920 (shown in the mockup) and Post 1080×1080 (layout still to design).
- Buttons: **Copy image**, **Save…**, Cancel.
- The sheet states three rules, and the app enforces them:
  - Other people's names become initials (Maya Rodriguez → M.R.).
  - Meeting titles and action-item text are never included. Third-party app logos are left off posters too.
  - The image is made on the Mac and nothing is uploaded. The main process renders it with `webContents.capturePage` on an offscreen window at 1080×1920.
- v2 (optional): a public link via `obvee_shares` with `kind: 'wrapped'`, storing numbers only.

## Architecture

**Gateway: `GET /wrapped/2026`** (new `product/wrapped` module)
- Returns typed stats for chapters 2–8 and 11 for the signed-in user:
  - counts,
  - names of the top 5 people,
  - 5 example action items, title and source app only.
- Never returns transcript text.
- **Scope:** meetings the user created, plus meetings where a participant's `matchedUserId` is the user. Only meetings in the user's organizations that the existing auth scope (`auth-scope.service.ts`) already lets them see.
- **Time zone:** year boundaries and bucketing use `user.timezone`, falling back to a `tz` query param from the desktop app.
- **Caching:** computed on request with indexed queries and cached per user for 24h in memory. No new table and no migration for v1.
- **Talk time (chapter 7):** this is the costly query. If Phase 0 shows it's slow, compute it per meeting from transcription totals instead of per segment.

**Desktop** (`src/renderer/features/year-in-review/`)
- A full-window React view with framer-motion, which is already a dependency. Chapters are data-driven: background, tone, scrim, zoom, copy and panel component, matching the mockup's `chapters` array.
- The main process merges the gateway response with local `DictationStats` (chapters 9–10) over IPC. Local Flow data never leaves the Mac. Words per minute comes from the existing `/flow/insights`.
- Backgrounds ship in the app bundle (`src/renderer/assets/year-in-review/`), preloaded when the view opens. App icons come from the same set the website uses (`collabute-landing/public/assets/tabs`).
- Entry points:
  - a banner on Home from release day to Jan 15, using the opening background and an ink "Play" button;
  - a one-time notch nudge;
  - Settings, until Jan 31.
- Works offline for the Flow chapters. If the gateway call fails, the meeting chapters are skipped.
- Windows gets it through the same renderer. Mobile is out of scope for 2026.

## Privacy

- Each user sees only their own stats. There is no admin or team view in v1.
- Nothing new is collected, and local Flow stats never leave the Mac.
- Other people's names and action-item titles show only to the user. Share images use initials and never include titles.
- Users who have hidden themselves from the leaderboard (`leaderboard_hidden`) are left out of the speed percentile, as today.

## Phases

0. **Data check (1 day).** Run read-only queries against a throwaway Neon branch copied from `production`, then delete the branch:
   - How many users pass each chapter's threshold.
   - Whether `matchedUserId` and speaker attribution are reliable enough for chapters 5 and 7. If talk-time attribution is wrong for more than a few meetings checked by hand, drop chapter 7.
   - How long the endpoint queries take for the heaviest user.
1. **Final backgrounds.** Regenerate or upscale the 11 images to at least 2560 px wide for Retina full-window, and export as WebP/AVIF under ~400 KB each. Check xAI's terms for commercial use of `image_gen` output.
2. **Gateway endpoint**, with unit tests for bucketing, time zones, thresholds and scoping (no data leaking across orgs).
3. **Desktop view**: all chapters, the light and dark tones, the portrait layout, reduced motion, and the short story for light users.
4. **Share posters** at 1080×1920 (and 1080×1080 once designed), with initials and no titles.
5. **Release** to `master` before **Dec 15**, with a feature intro (`.cursor/skills/feature-intro`). The banner goes live on release.

## Before Wrapped 2027

Start these in January so next year has the data:
- Count Flow agent turns and completed tasks per day (counts only).
- Count iMessage agent messages per day.
- Keep `flow_daily_stats` for the full year (it already does; check that no retention job trims it).

## Open questions

- **Name:** the mockup uses "Your 2026 in Collabute". Other options are "Collabute Wrapped", "Obvee Wrapped" or "Year in Review". "Wrapped" is closely tied to Spotify, so check it legally before using it in shipped copy.
- **Team version:** should org admins get one in v1 (org totals, no individual ranking), or should it wait?
- **1:1 post layout:** not designed yet.

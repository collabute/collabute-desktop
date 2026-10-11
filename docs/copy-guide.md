# Copy guide

How Collabute writes, in the app and on collabute.ai. The rules come from the website (`collabute-landing`), which set the voice; the examples are real strings from both.

## The voice

A calm teammate who was in the meeting. Plain words, short sentences, specific nouns. It says what happened and what's next, then stops. It doesn't sell, cheer or apologise at length.

> A teammate with a memory. It stays in the work, and picks up what the team drops. *(website hero)*

> One seat is free. Pro and Business are per seat, added as you invite people. *(pricing)*

## Headlines

**Sentence case, ending in a period.** A headline is a sentence, so it gets a full stop.

| Do | Don't |
|---|---|
| Built for teams that need control. | Built For Teams That Need Control |
| Questions, answered. | Frequently Asked Questions |
| Say hi. | Get In Touch! |

**Two lines: roman, then italic.** The first line names the thing; the italic second line turns it, usually into what it means for the reader. Both lines end in a period. Set them in Fraunces (`font-display`), the second line `italic font-light`.

| First line | Italic turn | Where |
|---|---|---|
| Start free. | *Pay as the team grows.* | Pricing |
| Hi, I’m Behrooz. | *I build Collabute.* | About |
| Routines. | *Briefs that run themselves.* | App, Routines |
| Tasks. | *Nothing falls through.* | App, Tasks |
| Meetings. | *Everything that was said.* | App, Meetings |
| Good morning, Behrooz. | *Here’s what moved.* | App, Home |
| Your week, | *given back.* | App, Friday receipt |

A turn can also sit inline, in the same line: "Why I *started it.*" (About), "Nothing needs you *right now.*" (Home).

**The one exception** is the hero lockup, which reads as a phrase rather than a sentence: "Stay on / the *same page*" (website hero, app sign-in). Don't copy that pattern elsewhere.

**Under the headline,** one or two short sentences, in Geist, muted. They arrive 0.28s after the headline (`headline-arrive-sub`).

> Your infrastructure, your models, your data. Every setting stays with you.

> It pays your invoices for 18 months. One credit per startup, reviewed by us.

## Labels, buttons and lists

- **Sentence case everywhere:** "Start 14-day free trial", "Book a demo", "Save image", "Hide until next week". Product and plan names keep their capitals (Pro, Business, Linear, Slack).
- **No periods on short labels:** buttons, tabs, list items and feature titles ("Draft tickets fast", "Catch drift early", "Track decisions").
- **Eyebrows** are short nouns in the `text-eyebrow` style, which uppercases them; write them in sentence case in code ("Needs you", "From the founder").
- **Verbs on buttons** say what happens: "Send reply", "Prep me", "Settle it", "Review". Not "Submit", "OK" or "Click here".
- **Separators:** a middle dot with spaces for runs of facts: "Encrypted in transit and at rest · No bot joins your calls · Cancel anytime".

## Typography in copy

- Typographic apostrophes and quotes in display copy: "I’m", "Here’s", "don’t", not `I'm`.
- An em dash only for a signature or a real break: "— Behrooz".
- Numbers as numerals in UI ("3 meetings left", "5-seat minimum"), and spelled out in a sentence when it reads better ("One thing needs you.").
- No emoji. No exclamation marks in the app.

## Words we don't use

Hype says nothing a reader can check. Leave these out, and say the specific thing instead:

revolutionary, game-changing, seamless(ly), effortless(ly), supercharge, unlock, unleash, powerful, magic(al), 10x, cutting-edge, best-in-class, next-generation, leverage, synergy, "AI-powered" in a headline, "simply", "just" (as in "just click").

| Instead of | Write |
|---|---|
| Seamlessly sync your meetings to Linear | Drafts the Linear ticket from what was said |
| Unlock powerful insights | See what was decided, and who changed it later |
| Supercharge your workflow | Picks up what the team drops |

Also avoid jargon the reader didn't ask for: "entitlement", "sync job", "LLM", "embedding". Say "plan", "update", "the AI".

## Honest status

Say what actually happened, in the past tense when it's done. Never invent a number, a time saved or a success.

| State | Write | Not |
|---|---|---|
| Done | Saved · Sent via iMessage · Merged. Traced to Standup. | Success! · All set! |
| In progress | Downloading update · {n}% downloaded. You can keep working. | Hang tight… |
| Waiting on something | Available after your recording ends | Coming soon |
| Failed | Couldn’t make the image. Try again. · Summary generation failed. | Oops! Something went wrong |
| Nothing yet | No runs yet · A clear calendar. | Nothing to see here! |
| Locked by design | Sorry, we don’t do that here. Zero retention stays on. | (silently ignoring the click) |

Rules behind the table:

- **Counts are real.** The Friday receipt shows meetings, decisions, tickets, follow-ups, merges and routine runs counted from the app's own data, and says so: "Counted, not estimated." It leaves out a line rather than show a guess. It doesn't claim "hours saved" because there's no honest formula for it.
- **Illustrations are labelled.** The website's receipt ("Returned 8–12 hours") is an example, so it's labelled "One person · one week". The app never shows an illustrative number as if it were the user's.
- **Reassure only with facts.** "Your notes are safe." is true when a quota runs out, so the paywall says it. Don't add comfort the product can't back up.
- **Errors say what to do next** in the same breath: "Update your payment method to restore recording…", "Try again."
- **Privacy claims stay inside what the website states.** For retention, that's "Your data stays under your control and is never used to train external models." Nothing beyond it.

## Where the app and website differ on purpose

- The website's zero-retention switch says "Sorry, we don't do that here!". The app drops the exclamation mark ("Sorry, we don’t do that here.") to keep the no-exclamation rule.
- The website calls dictation **Flow**; the app calls it **dictation**. Pricing in the app says "2,000 dictation words a month" for the website's "Flow with 2,000 words a month".

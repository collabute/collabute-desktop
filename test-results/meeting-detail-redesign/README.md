# Meeting detail redesign

The meeting page now reads like a document:

- **Header:** a serif title (wraps to two lines instead of truncating). Under it, one calm meta line: date, time and length in mono, a tinted avatar stack, word and speaker counts. Shared-by appears in lavender and the quality score uses semantic tokens.
- **Actions:** share, folder and delete are outlined pills.
- **Tabs:** pill tabs without icons: Overview, Notes, Ask, Transcript.
- **Overview:** "The short version" brief, styled through `.meeting-brief` in `index.css` against Streamdown's `data-streamdown` hooks. H1/H2 are serif, H3+ become eyebrows, quotes become lavender pull quotes, and lines are capped at about 46rem for reading.
- **Follow-ups and Smart actions:** eyebrow headers with counts and a "Drafted by Collabute" mark. Intent tones come from brand tone tokens (`--tone-*`).
- **Transcript:** reads like a script, with a speaker name and mono timestamp above each passage. Passages with a detected action keep a framed card. Speaker colors are tokens (`--speaker-*`) with light-theme values.
- **Ask:** the empty state is a serif prompt with pill suggestions.
- **Processing:** shown as a hairline lavender shimmer.

`[data-theme="dark"]` now also scopes the dark tokens, so always-dark surfaces such as the recording pill keep dark tones inside the light theme.

Preview: open `/test-results/meeting-detail-redesign/index.html` with `?theme=light` or `?state=processing`.

[Overview](overview.png) · [Follow-ups and actions](bottom.png) · [Transcript](transcript.png) · [Ask](ask.png) · [Paper](light.png) · [Paper transcript](light-transcript.png) · [Processing](processing.png)

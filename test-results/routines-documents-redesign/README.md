# Routines and Documents redesign

**Routines**
- **Header:** serif "Routines. / *Briefs that run themselves.*" with a live line ("3 routines running · Waiting on runs in 21h"), plus a "New routine" pill.
- **Discover and Yours:** pill tabs. "Start here" cards use the cover with a scope chip and a serif name. Moment sections and your routines are framed lists with hairline rows. Run now is a pill; running shows a lavender pulse; failures use the destructive token.
- **Covers:** re-tinted to the brand. Orange spheres became pearl (the website's sphere), and cyan and blue became lavender; composition is unchanged. Re-encoded as WebP (960×640 covers, 256×256 thumbs): 20 MB of PNGs became 256 KB.
- **Routine sheet:** cover banner fading into the dialog, an eyebrow with scope and cadence, a serif title, a "Sample brief" card, and full-width pill actions.
- **Routine detail:** serif title, mono timing, a "Delivers to" eyebrow, pill channels and actions.
- **States:** loading shows skeleton cards; empty and error states use the serif style.

**Documents**
- **Header:** serif "Documents. / *Everything your AI can read.*" with counts ("5 documents · 3 available to AI") and an "Upload files" primary pill.
- **Controls:** pill tabs and the shared toolbar (Filters chip, Sort chip, search). The filter selects are chips too.
- **List:** a framed table. Each file gets a tinted type tile (PDF rose, DOCX sky, MD lilac, TXT neutral; `document-marks.tsx`). AI availability shows dots: available mint, off grey, processing lavender pulse, needs attention warning. Dates are mono; selection uses a lavender wash and pill bulk actions.
- **States:** empty shows stacked type tiles with a serif headline, loading shows skeleton rows, and the drop overlay reads "Drop to add *to Documents.*"
- **Preview panel:** serif name with a large type tile, pill actions, an availability card, and eyebrow page labels.

Preview: `/test-results/routines-documents-redesign/index.html`, with `?view=routines|routine-detail|documents`, `?theme=light` and `?state=empty|loading`.

[Yours](routines-yours.png) · [Discover](routines-discover.png) · [Discover, scrolled](routines-discover-scroll.png) · [Sheet](routines-sheet.png) · [Paper](routines-light.png) · [Empty](routines-empty.png) · [Loading](routines-loading.png) · [Routine detail](routine-detail.png) · [Documents](documents.png) · [Paper](documents-light.png) · [Preview](documents-preview.png) · [Empty](documents-empty.png) · [Loading](documents-loading.png)

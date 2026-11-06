import { z } from "zod";

/**
 * Surfaces: generative interfaces Flow shows in the notch. The agent says what
 * to show; the renderer decides how it looks, so a surface carries no colours,
 * fonts, sizes or code. Mirrors meeting-service src/chat/surfaces and
 * native/CollabuteNotch/Sources/CollabuteNotch/Surfaces/Surface.swift.
 *
 * Text is plain text everywhere. Parsing is strict: anything that doesn't fit
 * is refused here, and the reply's ordinary text card shows instead.
 */

const text = (max: number) => z.string().trim().min(1).max(max);

const webUrl = z
  .string()
  .max(2_000)
  .refine((value) => {
    try {
      const { protocol } = new URL(value);
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  }, "http or https only");

/** Ids that mean the corner button and Flow's mark, never a surface's own. */
const RESERVED_ACTION_IDS = new Set(["dismiss", "flow"]);

const button = {
  id: text(64).refine(
    (id) => !RESERVED_ACTION_IDS.has(id) && !id.includes(":"),
    "reserved id"
  ),
  label: text(80),
  style: z.enum(["primary", "secondary"]).optional(),
};

const SurfaceActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...button, kind: z.literal("confirm"), pendingId: text(200) }),
  z.strictObject({ ...button, kind: z.literal("cancel"), pendingId: text(200) }),
  z.strictObject({ ...button, kind: z.literal("approveJob"), jobId: text(200) }),
  z.strictObject({ ...button, kind: z.literal("denyJob"), jobId: text(200) }),
  z.strictObject({ ...button, kind: z.literal("openUrl"), url: webUrl }),
  z.strictObject({ ...button, kind: z.literal("openApp"), route: text(200) }),
  z.strictObject({ ...button, kind: z.literal("say"), text: text(1_000) }),
  z.strictObject({ ...button, kind: z.literal("dismiss") }),
]);

// Limits match meeting-service's schema: stricter here would quietly turn a
// long subject into a text card.
const Headline = z.strictObject({
  title: text(600),
  detail: z.string().trim().max(600).optional(),
});

const Recipient = z.strictObject({
  name: z.string().trim().max(200).optional(),
  address: text(500),
});

const LetterData = z.strictObject({
  to: z.array(Recipient).min(1).max(100),
  cc: z.array(Recipient).max(100).optional(),
  bcc: z.array(Recipient).max(100).optional(),
  subject: text(1_000),
  body: z.string().max(100_000),
});

const Line = z.strictObject({ label: text(80), value: text(80) });

const ReceiptData = z.strictObject({
  merchant: text(120),
  title: text(300),
  variant: z.string().trim().max(200).optional(),
  imagePath: z.string().max(2_000).optional(),
  delivery: z.string().trim().max(120).optional(),
  lines: z.array(Line).max(12).optional(),
  total: Line,
  stamp: z.string().trim().max(40).optional(),
});

const LedgerData = z.strictObject({
  title: text(120),
  total: text(60),
  delta: z
    .strictObject({
      label: text(80),
      direction: z.enum(["up", "down", "flat"]),
    })
    .optional(),
  series: z
    .array(z.strictObject({ label: text(40), value: z.number().finite() }))
    .max(120)
    .optional(),
  breakdown: z
    .array(
      z.strictObject({
        label: text(80),
        value: text(60),
        share: z.number().min(0).max(1),
      })
    )
    .max(12)
    .optional(),
});

const base = {
  v: z.literal(1),
  id: text(300),
  revision: z.number().int().positive(),
  size: z.enum(["card", "sheet"]),
  state: z.enum(["draft", "waiting", "working", "done", "failed", "expired"]),
  accent: z.enum(["auto", "brand", "positive", "negative"]).optional(),
  actions: z.array(SurfaceActionSchema).max(4),
  source: z
    .strictObject({
      label: text(200),
      url: webUrl.optional(),
      readAt: z.string().max(40).optional(),
    })
    .optional(),
  fallback: Headline,
  /** What to show after the action works. */
  done: Headline.optional(),
  /** When the action stops being valid. */
  expiresAt: z.string().max(40).optional(),
};

const FlowSurfaceSchema = z
  .discriminatedUnion("template", [
    z.strictObject({ ...base, template: z.literal("letter"), data: LetterData }),
    z.strictObject({ ...base, template: z.literal("receipt"), data: ReceiptData }),
    z.strictObject({ ...base, template: z.literal("ledger"), data: LedgerData }),
  ])
  // A click names its button by id, so two buttons sharing one would let one
  // run the other's action. Same rule as meeting-service's schema.
  .superRefine((surface, ctx) => {
    const ids = new Set<string>();
    for (const action of surface.actions) {
      if (ids.has(action.id)) {
        ctx.addIssue({
          code: "custom",
          message: "Action ids must be unique",
          path: ["actions"],
        });
        return;
      }
      ids.add(action.id);
    }
  });

export type FlowSurface = z.infer<typeof FlowSurfaceSchema>;
export type SurfaceAction = z.infer<typeof SurfaceActionSchema>;

/** A valid surface, or null for anything else. */
export function parseFlowSurface(value: unknown): FlowSurface | null {
  const parsed = FlowSurfaceSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** What the notch helper may see of an action: enough to draw a button. */
export interface HelperSurfaceAction {
  id: string;
  label: string;
  style?: "primary" | "secondary";
  kind: SurfaceAction["kind"];
}

export type HelperSurface = Omit<FlowSurface, "actions"> & {
  actions: HelperSurfaceAction[];
};

/**
 * The surface as sent to the helper. Pending ids, job ids, URLs and spoken
 * text stay in Electron: the helper only ever reports which button was clicked.
 */
export function helperSurface(surface: FlowSurface): HelperSurface {
  return {
    ...withoutLocalImage(surface),
    actions: surface.actions.map((action) => ({
      id: action.id,
      label:
        action.kind === "openUrl"
          ? labelWithHost(action.label, action.url)
          : withoutBidiControls(action.label),
      kind: action.kind,
      ...(action.style ? { style: action.style } : {}),
    })),
  };
}

/**
 * A Receipt's imagePath comes from the server, and the helper would read
 * whatever local path it names, on its main thread. Until Electron fetches
 * and caches receipt images itself, the helper never gets one: a Receipt
 * draws without its image.
 */
function withoutLocalImage(surface: FlowSurface): FlowSurface {
  if (surface.template !== "receipt" || surface.data.imagePath === undefined) {
    return surface;
  }
  const { imagePath: _imagePath, ...data } = surface.data;
  return { ...surface, data };
}

/**
 * The longest link label the helper gets, in columns: a wide character (CJK,
 * emoji) counts two. A notch card is 420pt wide with 20pt insets and draws
 * buttons in 12pt semibold with 14pt padding each side, so 36 columns (about
 * 250pt) still leaves room for a second button beside it. Past that the
 * notch cuts the end of the label, which is where the host is, so the label
 * is shortened here instead.
 */
export const LINK_LABEL_MAX = 36;

const HOST_SEPARATOR = " · ";
const ELLIPSIS = "…";
/** Left-to-right isolate and its end: nothing outside can reorder the host. */
const LRI = "\u2066";
const PDI = "\u2069";

/**
 * Embeddings, overrides, isolates and direction marks. Any of them can make
 * text draw in another order than it reads, e.g. a reversed "moc.lapyap".
 */
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** A button label with every bidi control taken out. */
export function withoutBidiControls(label: string): string {
  return label.replace(BIDI_CONTROLS, "");
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The label's user-perceived characters, so an emoji or flag is never split. */
function splitGraphemes(text: string): string[] {
  return Array.from(graphemes.segment(text), (part) => part.segment);
}

/** Emoji drawn as emoji: presentation emoji, flags, and VS16 or ZWJ sequences. */
const WIDE_EMOJI = /\p{Emoji_Presentation}|\p{Regional_Indicator}|\uFE0F|\p{Extended_Pictographic}\u200D/u;

/** East Asian Wide and Fullwidth blocks. */
const WIDE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x115f], // Hangul Jamo initials
  [0x2e80, 0x303e], // CJK radicals, symbols and punctuation
  [0x3041, 0x33ff], // Kana, Bopomofo, CJK compatibility
  [0x3400, 0x4dbf], // CJK extension A
  [0x4e00, 0x9fff], // CJK unified ideographs
  [0xa000, 0xa4cf], // Yi
  [0xa960, 0xa97f], // Hangul Jamo extended A
  [0xac00, 0xd7a3], // Hangul syllables
  [0xf900, 0xfaff], // CJK compatibility ideographs
  [0xfe10, 0xfe19], // Vertical forms
  [0xfe30, 0xfe6f], // CJK compatibility and small forms
  [0xff00, 0xff60], // Fullwidth forms
  [0xffe0, 0xffe6], // Fullwidth signs
  [0x20000, 0x3fffd], // CJK extensions B and up
];

/** Invisible format characters, such as the isolate around the host. */
const INVISIBLE = /^\p{Cf}+$/u;

/** How many columns a grapheme takes: two for wide characters and emoji. */
function graphemeWidth(grapheme: string): number {
  if (INVISIBLE.test(grapheme)) return 0;
  if (WIDE_EMOJI.test(grapheme)) return 2;
  const code = grapheme.codePointAt(0) ?? 0;
  return WIDE_RANGES.some(([from, to]) => code >= from && code <= to) ? 2 : 1;
}

/** The text's width in columns, as LINK_LABEL_MAX counts it. */
export function labelWidth(text: string): number {
  return splitGraphemes(text).reduce((sum, part) => sum + graphemeWidth(part), 0);
}

/** The longest start of the text that fits in this many columns. */
function cutToWidth(text: string, columns: number): string {
  let used = 0;
  let kept = "";
  for (const part of splitGraphemes(text)) {
    used += graphemeWidth(part);
    if (used > columns) break;
    kept += part;
  }
  return kept;
}

/**
 * The end of a host too long for the button, cut at a dot: the end is the
 * part that says whose it is. Always the last two labels (the registrable
 * domain, near enough), even past the budget; more while they fit.
 */
function hostTail(host: string, columns: number): string {
  const labels = host.split(".");
  let tail = labels.slice(-2).join(".");
  for (let start = labels.length - 3; start >= 0; start -= 1) {
    const longer = labels.slice(start).join(".");
    if (labelWidth(longer) > columns) break;
    tail = longer;
  }
  return tail;
}

/**
 * A link button always shows where it goes: the helper never sees the URL,
 * so the host goes in the label unless it's already there. A label too long
 * for the button loses its own end; a host too long for it loses its start,
 * never its end. The host is isolated left-to-right, so nothing in the label
 * can reorder it.
 */
export function labelWithHost(rawLabel: string, url: string): string {
  const label = withoutBidiControls(rawLabel);
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return label;
  }
  // The host must stand on its own in the label: "paypal.com" doesn't name
  // "pal.com", and "pal.com.evil" doesn't either.
  const escaped = host.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const named = new RegExp(`(^|[^a-z0-9.-])${escaped}($|[^a-z0-9.-]|\\.(?![a-z0-9]))`).test(
    label.toLowerCase()
  );
  // A long label naming the host could still lose it to the notch's cut,
  // so only a label that fits stands alone.
  if (named && labelWidth(label) <= LINK_LABEL_MAX) return label;
  const isolated = `${LRI}${host}${PDI}`;
  const hostWidth = labelWidth(host);
  if (labelWidth(label) + HOST_SEPARATOR.length + hostWidth <= LINK_LABEL_MAX) {
    return `${label}${HOST_SEPARATOR}${isolated}`;
  }
  const room = LINK_LABEL_MAX - hostWidth - HOST_SEPARATOR.length - ELLIPSIS.length;
  if (room >= 0) {
    const short = cutToWidth(label, room).trimEnd();
    return `${short}${ELLIPSIS}${HOST_SEPARATOR}${isolated}`;
  }
  // Not even the host fits: the label goes, and so does the host's start.
  const tail = hostTail(host, LINK_LABEL_MAX - ELLIPSIS.length);
  return `${ELLIPSIS}${LRI}${tail}${PDI}`;
}

const CLICK_PREFIX = "surface:";

/** Splits a helper click, `surface:<surface id>:<revision>:<action id>`. */
export function parseSurfaceClick(
  id: string
): { surfaceId: string; revision: number; actionId: string } | null {
  if (!id.startsWith(CLICK_PREFIX)) return null;
  const parts = id.slice(CLICK_PREFIX.length).split(":");
  if (parts.length < 3) return null;
  const actionId = parts.pop();
  const revision = Number(parts.pop());
  const surfaceId = parts.join(":");
  if (!actionId || !surfaceId || !Number.isInteger(revision)) return null;
  return { surfaceId, revision, actionId };
}

const OFF_VALUES = new Set(["0", "false", "off", "no"]);

/**
 * Whether Flow's replies may show surfaces. On in packaged builds unless
 * COLLABUTE_SURFACES=0; dev builds opt in with COLLABUTE_SURFACES=1, which
 * `bun run dev:develop` sets.
 */
export function surfacesEnabled(input: {
  isPackaged: boolean;
  env: Record<string, string | undefined>;
}): boolean {
  const flag = input.env.COLLABUTE_SURFACES?.trim().toLowerCase();
  if (input.isPackaged) return !(flag !== undefined && OFF_VALUES.has(flag));
  return flag === "1" || flag === "true" || flag === "on";
}

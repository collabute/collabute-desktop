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
      label: action.kind === "openUrl" ? labelWithHost(action.label, action.url) : action.label,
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
 * The longest link label the helper gets, in characters. A notch card is
 * 420pt wide with 20pt insets and draws buttons in 12pt semibold with 14pt
 * padding each side, so 36 characters (about 250pt) still leaves room for a
 * second button beside it. Past that the notch cuts the end of the label,
 * which is where the host is, so the label is shortened here instead.
 */
export const LINK_LABEL_MAX = 36;

const HOST_SEPARATOR = " · ";

/**
 * A link button always shows where it goes: the helper never sees the URL,
 * so the host goes in the label unless it's already there. The host is never
 * cut: a label too long for the button loses its own end instead.
 */
export function labelWithHost(label: string, url: string): string {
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
  if (named && [...label].length <= LINK_LABEL_MAX) return label;
  const full = `${label}${HOST_SEPARATOR}${host}`;
  if ([...full].length <= LINK_LABEL_MAX) return full;
  // Room left for the label, less one for the ellipsis. Counted in code
  // points so an emoji is never split.
  const room = LINK_LABEL_MAX - [...host].length - HOST_SEPARATOR.length - 1;
  const short = room > 0 ? [...label].slice(0, room).join("").trimEnd() : "";
  return `${short}…${HOST_SEPARATOR}${host}`;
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

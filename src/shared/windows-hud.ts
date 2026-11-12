/**
 * The Windows voice HUD: what main sends its window, and the geometry both
 * sides agree on. Main turns a NotchHudState into a HudView (already
 * translated); the window only draws it and sends back action ids.
 *
 * There is no notch on Windows, so nothing here imitates one: a floating
 * card or capsule at the top centre of the work area.
 */

/** IPC channels between main and the HUD window (src/preload/hud.ts). */
export const HUD_CHANNELS = {
  /** main → HUD: a HudView. */
  view: "windows-hud:view",
  /**
   * main → HUD, just before each view: where the pointer really is, in page
   * coordinates, or null when it's off the window.
   */
  pointer: "windows-hud:pointer",
  /**
   * main → HUD: a press landed on this action id. On Windows the page never
   * sees the press (see WindowsHud), so main tells it, for the pressed look.
   */
  pressed: "windows-hud:pressed",
  /** main → HUD: mic or speaker level, 0–1. */
  level: "windows-hud:level",
  /** HUD → main: the page is ready for views. */
  ready: "windows-hud:ready",
  /** HUD → main: the action id under the pointer, or null. */
  hover: "windows-hud:hover",
  /** HUD → main: the button was released over an action id. */
  action: "windows-hud:action",
} as const;

/** Cards: agent listening, working, speaking, notice, the job tray. */
export const HUD_CARD_WIDTH = 420;
export const HUD_CARD_RADIUS = 20;
/** Dictating or finishing with no caption. */
export const HUD_CAPSULE_WIDTH = 116;
export const HUD_CAPSULE_HEIGHT = 34;
/** Dictating or finishing with a caption: one line. */
export const HUD_CAPTION_WIDTH = 360;
/** Gap between the top of the work area and the top of the card. */
export const HUD_TOP_GAP = 8;
/** Room around the card inside the window for its shadow. */
export const HUD_SIDE_MARGIN = 24;
export const HUD_BOTTOM_MARGIN = 28;
/** The tallest card the window has room for; taller content is clipped. */
export const HUD_MAX_CARD_HEIGHT = 380;
/** Job rows shown before "n more in Collabute". */
export const HUD_TRAY_ROWS = 4;

/** The window never changes size; the card animates inside it. */
export const HUD_WINDOW_WIDTH = HUD_CARD_WIDTH + 2 * HUD_SIDE_MARGIN;
export const HUD_WINDOW_HEIGHT =
  HUD_TOP_GAP + HUD_MAX_CARD_HEIGHT + HUD_BOTTOM_MARGIN;

export type HudShape = "hidden" | "capsule" | "caption" | "card";

export type HudIcon =
  | "mic"
  | "orb-listening"
  | "orb-working"
  | "orb-speaking"
  | "notice-info"
  | "notice-success"
  | "notice-error";

/** Level-reactive glow along the bottom edge (Voice Glow on the Mac). */
export type HudGlow =
  | "off"
  | "dictation"
  | "listening"
  | "working"
  | "speaking";

export interface HudButton {
  id: string;
  label: string;
  primary: boolean;
  /** Icon-only buttons (Stop, cancel a job) carry their name here. */
  icon?: "stop" | "cancel";
  ariaLabel?: string;
}

export type HudJobStatus =
  | "queued"
  | "running"
  | "needs_you"
  | "done"
  | "failed"
  | "cancelled";

export interface HudJobRow {
  /** `open:<job id>`: the row itself. */
  id: string;
  title: string;
  detail?: string;
  status: HudJobStatus;
  /** 0–1 for the progress ring. */
  progress: number;
  buttons: HudButton[];
}

export interface HudView {
  shape: HudShape;
  /** Card or capsule width in CSS pixels. */
  width: number;
  dir: "ltr" | "rtl";
  /** Spoken by screen readers. */
  label: string;
  glow: HudGlow;
  /** Top row: icon at the start, Stop or a spinner at the end. */
  icon?: HudIcon;
  /** Dims the dictation mic while finishing. */
  iconDim?: boolean;
  spinner?: boolean;
  stop?: HudButton;
  /** Tray header: "Jobs" and "2 running". */
  heading?: string;
  headingNote?: string;
  caption?: { text: string; dim: boolean };
  listening?: {
    text: string;
    placeholder: boolean;
    status: string;
    hint?: { key: string; label: string };
  };
  working?: { request?: string; done: string[]; current: string };
  answer?: { title?: string; detail?: string; buttons: HudButton[] };
  tray?: { rows: HudJobRow[]; more?: string };
}

export const HIDDEN_HUD_VIEW: HudView = {
  shape: "hidden",
  width: 0,
  dir: "ltr",
  label: "",
  glow: "off",
};

/** Every id the window may send back for this view. */
export function hudActionIds(view: HudView): Set<string> {
  const ids = new Set<string>();
  if (view.shape === "hidden") return ids;
  if (view.stop) ids.add(view.stop.id);
  for (const button of view.answer?.buttons ?? []) ids.add(button.id);
  for (const row of view.tray?.rows ?? []) {
    ids.add(row.id);
    for (const button of row.buttons) ids.add(button.id);
  }
  return ids;
}

export interface HudRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The click target under `point`: the smallest rect that contains it, so a
 * button inside a job row beats the row. A few pixels of slack around each
 * target, as on the Mac.
 */
export function hudHitTest(
  point: { x: number; y: number },
  targets: readonly { id: string; rect: HudRect }[],
  slack = 3
): string | null {
  let best: { id: string; area: number } | null = null;
  for (const { id, rect } of targets) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    const inside =
      point.x >= rect.x - slack &&
      point.x <= rect.x + rect.width + slack &&
      point.y >= rect.y - slack &&
      point.y <= rect.y + rect.height + slack;
    if (!inside) continue;
    const area = rect.width * rect.height;
    if (!best || area < best.area) best = { id, area };
  }
  return best?.id ?? null;
}

/** An action id from the window, or null when it isn't one. */
export function parseHudActionId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= 200
    ? value
    : null;
}

/** How far the pointer must move, in DIPs, to count as a real move. */
export const HUD_POINTER_MOVE_SLACK = 2;

/**
 * Guards the HUD's hover against a button that appears under a pointer at
 * rest. The window only catches clicks over a hovered target, so without
 * this a card popping up under a still pointer would take the click the
 * user was making on the app beneath. A new target counts once the pointer
 * really moves; a target that was already hovered stays hovered. Windows
 * may send a mouse move when a window appears under the pointer, so a move
 * within a couple of pixels of where it rested isn't one.
 */
export class HudHoverGate {
  private restingAt: { x: number; y: number } | null = null;

  /** A new view is on screen with the pointer at `point` (null: off the window). */
  viewChanged(point: { x: number; y: number } | null): void {
    this.restingAt = point ? { x: point.x, y: point.y } : null;
  }

  /** The pointer is at `point` now, from a mouse event. */
  pointerMoved(point: { x: number; y: number }): void {
    const rest = this.restingAt;
    if (!rest) return;
    if (
      Math.abs(point.x - rest.x) > HUD_POINTER_MOVE_SLACK ||
      Math.abs(point.y - rest.y) > HUD_POINTER_MOVE_SLACK
    ) {
      this.restingAt = null;
    }
  }

  /** The pointer left the window. */
  pointerLeft(): void {
    this.restingAt = null;
  }

  /** The hover to report for the target under the pointer. */
  hover(hit: string | null, previous: string | null): string | null {
    if (this.restingAt === null) return hit;
    return hit !== null && hit === previous ? hit : null;
  }
}

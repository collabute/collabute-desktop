/**
 * Pure logic for the Windows voice HUD (windows-hud.ts): its off switch, NotchHudState → HudView, the working card's steps, which display
 * the card sits on, and when the job tray opens and closes. No Electron
 * here, so all of it runs under bun:test.
 */
import type { NotchAction, NotchHudState } from "../../../shared/types/notch";
import {
  HIDDEN_HUD_VIEW,
  HUD_CAPSULE_WIDTH,
  HUD_CAPTION_WIDTH,
  HUD_CARD_WIDTH,
  HUD_TRAY_ROWS,
  HUD_WINDOW_HEIGHT,
  HUD_WINDOW_WIDTH,
  type HudButton,
  type HudIcon,
  type HudJobRow,
  type HudRect,
  type HudView,
} from "../../../shared/windows-hud";
import type {
  NotchJobItem,
  NotchJobsMessage,
} from "../voice/agent-jobs-service";

/** Set to "0" (or "false", "off") to turn the HUD off on Windows. On otherwise. */
export const WINDOWS_HUD_ENV = "COLLABUTE_WINDOWS_HUD";

const OFF_VALUES = new Set(["0", "false", "off", "no"]);

/**
 * The HUD only runs on Windows, where it is on unless the switch turns it
 * off. Off, callers fall back to the voice overlay window. macOS and Linux
 * never get it, whatever the switch says.
 */
export function isWindowsHudEnabled(
  platform: string,
  env: Readonly<Record<string, string | undefined>>
): boolean {
  if (platform !== "win32") return false;
  const value = env[WINDOWS_HUD_ENV]?.trim().toLowerCase();
  return value === undefined || !OFF_VALUES.has(value);
}

/** The Stop button's action id (StopButton.actionId on the Mac). */
export const STOP_ACTION_ID = "stop";

export type HudTranslate = (
  source: string,
  values?: Readonly<Record<string, string | number>>
) => string;

/** Done steps kept on the working card, newest last. */
export const MAX_DONE_STEPS = 3;

/**
 * What the user asked and the steps Flow already finished on it, carried
 * across states the way NotchModel.track does on the Mac.
 */
export class HudStepTracker {
  request: string | undefined;
  done: string[] = [];

  apply(previous: NotchHudState, next: NotchHudState): void {
    switch (next.kind) {
      case "agentListening":
        this.done = [];
        if (next.transcript) this.request = next.transcript;
        return;
      case "working":
        if (previous.kind === "agentListening" && previous.transcript) {
          this.request = previous.transcript;
        }
        if (
          previous.kind === "working" &&
          previous.status &&
          previous.status !== next.status
        ) {
          this.done = [...this.done, previous.status].slice(-MAX_DONE_STEPS);
        } else if (previous.kind !== "working") {
          this.done = [];
        }
        return;
      case "idle":
      case "dictating":
      case "finishing":
        this.request = undefined;
        this.done = [];
        return;
      case "speaking":
      case "notice":
        return;
    }
  }
}

export interface HudViewInput {
  state: NotchHudState;
  jobs: NotchJobsMessage | null;
  trayOpen: boolean;
  steps: { request?: string; done: readonly string[] };
  t: HudTranslate;
  dir: "ltr" | "rtl";
  /** The key that ends a Flow turn, shown under the transcript. */
  endKey?: string;
}

/** True when the tray has something to show over an idle HUD. */
export function trayVisible(
  state: NotchHudState,
  jobs: NotchJobsMessage | null,
  trayOpen: boolean
): boolean {
  return trayOpen && state.kind === "idle" && (jobs?.items.length ?? 0) > 0;
}

/** Electron marks a shortened caption with "…"; the head truncation shows that already. */
export function cleanCaption(caption: string | undefined): string {
  const text = (caption ?? "").trim();
  return text.startsWith("…") ? text.slice(1).trim() : text;
}

function hasStop(actions: readonly NotchAction[] | undefined): boolean {
  return (actions ?? []).some((action) => action.id === STOP_ACTION_ID);
}

/** Buttons on a card: Stop has its own place; primary last, as on the Mac. */
function rowButtons(actions: readonly NotchAction[] | undefined): HudButton[] {
  const rest = (actions ?? []).filter(
    (action) => action.id !== STOP_ACTION_ID && action.id && action.label
  );
  const toButton = (action: NotchAction): HudButton => ({
    id: action.id,
    label: action.label,
    primary: action.style === "primary",
  });
  return [
    ...rest.filter((action) => action.style !== "primary").map(toButton),
    ...rest.filter((action) => action.style === "primary").map(toButton),
  ];
}

function stopButton(t: HudTranslate): HudButton {
  return {
    id: STOP_ACTION_ID,
    label: "",
    primary: false,
    icon: "stop",
    ariaLabel: t("Stop"),
  };
}

function noticeIcon(tone: "info" | "success" | "error" | undefined): HudIcon {
  if (tone === "success") return "notice-success";
  if (tone === "error") return "notice-error";
  return "notice-info";
}

export function jobRow(job: NotchJobItem, t: HudTranslate): HudJobRow {
  const buttons: HudButton[] = [];
  if (job.status === "needs_you") {
    buttons.push(
      { id: `deny:${job.id}`, label: t("Deny"), primary: false },
      { id: `approve:${job.id}`, label: t("Approve"), primary: true }
    );
  } else if (job.status === "queued" || job.status === "running") {
    if (job.watchable) {
      buttons.push({
        id: `watch:${job.id}`,
        label: t("Watch"),
        primary: false,
        ariaLabel: t("Watch {title}", { title: job.title }),
      });
    }
    buttons.push({
      id: `cancel:${job.id}`,
      label: "",
      primary: false,
      icon: "cancel",
      ariaLabel: t("Stop {title}", { title: job.title }),
    });
  }
  const progress =
    typeof job.progress === "number" && Number.isFinite(job.progress)
      ? Math.max(0, Math.min(1, job.progress))
      : 0.25;
  return {
    id: `open:${job.id}`,
    title: job.title,
    ...(job.detail ? { detail: job.detail } : {}),
    status: job.status,
    progress,
    buttons,
  };
}

/** What the HUD window draws for one state. Hidden for idle unless the tray is open. */
export function buildHudView(input: HudViewInput): HudView {
  const { state, t, dir } = input;
  const card = (view: Omit<HudView, "shape" | "width" | "dir">): HudView => ({
    shape: "card",
    width: HUD_CARD_WIDTH,
    dir,
    ...view,
  });

  switch (state.kind) {
    case "idle": {
      if (!trayVisible(state, input.jobs, input.trayOpen) || !input.jobs) {
        return { ...HIDDEN_HUD_VIEW, dir };
      }
      const { items, running } = input.jobs;
      const more = items.length - HUD_TRAY_ROWS;
      return card({
        label: t("Jobs"),
        glow: "off",
        heading: t("Jobs"),
        ...(running > 0
          ? { headingNote: t("{count} running", { count: running }) }
          : {}),
        tray: {
          rows: items.slice(0, HUD_TRAY_ROWS).map((job) => jobRow(job, t)),
          ...(more > 0
            ? { more: t("{count} more in Collabute", { count: more }) }
            : {}),
        },
      });
    }
    case "dictating":
    case "finishing": {
      const finishing = state.kind === "finishing";
      const caption = cleanCaption(state.caption);
      const label = finishing ? t("Finishing dictation") : t("Dictating");
      const glow = finishing ? "off" : "dictation";
      if (!caption) {
        return {
          shape: "capsule",
          width: HUD_CAPSULE_WIDTH,
          dir,
          label,
          glow,
          icon: "mic",
          iconDim: finishing,
        };
      }
      return {
        shape: "caption",
        width: HUD_CAPTION_WIDTH,
        dir,
        label,
        glow,
        icon: "mic",
        iconDim: finishing,
        spinner: finishing,
        caption: { text: caption, dim: finishing },
      };
    }
    case "agentListening": {
      const heard = (state.transcript ?? "").trim();
      return card({
        label: t("Obvee is listening"),
        glow: "listening",
        icon: "orb-listening",
        listening: {
          text: heard || t("Listening…"),
          placeholder: !heard,
          status: heard ? t("Listening") : t("Say what you need"),
          ...(input.endKey
            ? { hint: { key: input.endKey, label: t("end") } }
            : {}),
        },
      });
    }
    case "working": {
      const current = state.status?.trim() || t("Working…");
      return card({
        label: current,
        glow: "working",
        icon: "orb-working",
        ...(hasStop(state.actions) ? { stop: stopButton(t) } : {}),
        working: {
          ...(input.steps.request ? { request: input.steps.request } : {}),
          done: [...input.steps.done],
          current,
        },
      });
    }
    case "speaking":
    case "notice": {
      const speaking = state.kind === "speaking";
      return card({
        label: [state.title, state.detail].filter(Boolean).join(". "),
        glow: speaking ? "speaking" : "off",
        icon: speaking ? "orb-speaking" : noticeIcon(state.tone),
        ...(speaking && hasStop(state.actions) ? { stop: stopButton(t) } : {}),
        answer: {
          ...(state.title ? { title: state.title } : {}),
          ...(state.detail ? { detail: state.detail } : {}),
          buttons: rowButtons(state.actions),
        },
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Displays

export interface HudDisplay {
  id: number;
  /** In DIPs, as Electron's screen module reports them. */
  bounds: HudRect;
  workArea: HudRect;
  scaleFactor: number;
}

function contains(rect: HudRect, point: { x: number; y: number }): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  );
}

function distanceTo(rect: HudRect, point: { x: number; y: number }): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height));
  return Math.hypot(dx, dy);
}

/** The display under the point, or the nearest one when it's off every screen. */
export function displayAt(
  displays: readonly HudDisplay[],
  point: { x: number; y: number }
): HudDisplay | null {
  const under = displays.find((display) => contains(display.bounds, point));
  if (under) return under;
  let best: HudDisplay | null = null;
  let bestDistance = Infinity;
  for (const display of displays) {
    const distance = distanceTo(display.bounds, point);
    if (distance < bestDistance) {
      best = display;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Which display the HUD sits on. Waking from idle it follows the pointer;
 * while shown it stays where it is, unless that display went away.
 */
export function resolveHudDisplay(
  displays: readonly HudDisplay[],
  options: {
    waking: boolean;
    currentId: number | null;
    pointer: { x: number; y: number };
  }
): HudDisplay | null {
  if (!options.waking && options.currentId !== null) {
    const current = displays.find(
      (display) => display.id === options.currentId
    );
    if (current) return current;
  }
  return displayAt(displays, options.pointer);
}

/**
 * The window's bounds on a work area: centred, flush with its top. The card
 * itself starts HUD_TOP_GAP below that, so it never touches the edge.
 */
export function hudWindowBounds(workArea: HudRect): HudRect {
  return {
    x: Math.round(workArea.x + (workArea.width - HUD_WINDOW_WIDTH) / 2),
    y: Math.round(workArea.y),
    width: HUD_WINDOW_WIDTH,
    height: HUD_WINDOW_HEIGHT,
  };
}

export function sameRect(a: HudRect, b: HudRect): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

// ---------------------------------------------------------------------------
// The job tray

/**
 * Open and closed for the job tray. There's no hover target on Windows, so
 * it opens from toggle() (the system tray, in stage 3) and a press anywhere
 * but the HUD's own targets closes it. That press is often on the very
 * control that toggles it, so a toggle right after it doesn't reopen it.
 */
export class HudTrayController {
  private isOpen = false;
  private closedByPressAt = -Infinity;

  constructor(private readonly graceMs = 500) {}

  get open(): boolean {
    return this.isOpen;
  }

  toggle(now: number): boolean {
    if (!this.isOpen && now - this.closedByPressAt < this.graceMs) {
      this.closedByPressAt = -Infinity;
      return false;
    }
    this.isOpen = !this.isOpen;
    return this.isOpen;
  }

  /** A mouse button went down. Returns true when that closed the tray. */
  pointerPressed(now: number, overTarget: boolean): boolean {
    if (!this.isOpen || overTarget) return false;
    this.isOpen = false;
    this.closedByPressAt = now;
    return true;
  }

  close(): void {
    this.isOpen = false;
  }
}

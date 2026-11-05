import {
  parseFlowSurface,
  parseSurfaceClick,
  type FlowSurface,
  type SurfaceAction,
} from "../../../shared/surfaces";

/** How long a finished surface stays before it clears. */
export const SURFACE_DONE_HOLD_MS = 5_000;
/** How long an expired surface offers to prepare it again. */
export const SURFACE_EXPIRED_HOLD_MS = 60_000;

export interface SurfaceControllerDeps {
  /** Draws a surface, or clears the notch with null. */
  send: (surface: FlowSurface | null) => void;
  schedule: (run: () => void, ms: number) => () => void;
  now: () => number;
  /** Translates a button's label. */
  translate: (label: string) => string;
  /** Read when it's needed, so a language change reaches it. */
  copy: () => {
    timedOut: string;
    prepareAgain: string;
    prepareAgainRequest: string;
    failed: string;
  };
  /** A surface's action stopped being valid while it was on screen. */
  onExpired?: (pendingIds: string[]) => void;
}

function pendingIdsOf(surface: FlowSurface): string[] {
  const ids = surface.actions.flatMap((action) =>
    action.kind === "confirm" || action.kind === "cancel"
      ? [action.pendingId]
      : []
  );
  return [...new Set(ids)];
}

/**
 * Holds the surface on the notch, with its real actions. The helper draws a
 * stripped copy and reports clicks by id; only this side knows what a button
 * does. Moves the surface through working, done, failed and expired.
 */
export class SurfaceController {
  private surface: FlowSurface | null = null;
  private cancelTimer: (() => void) | null = null;

  constructor(private readonly deps: SurfaceControllerDeps) {}

  get current(): FlowSurface | null {
    return this.surface;
  }

  /** Shows a surface from the server. False when it isn't valid. */
  show(value: unknown): boolean {
    const next = parseFlowSurface(value);
    if (!next) return false;
    const current = this.surface;
    if (current?.id === next.id && next.revision <= current.revision) {
      return true;
    }
    const localized: FlowSurface = {
      ...next,
      actions: next.actions.map((action) => ({
        ...action,
        label: this.deps.translate(action.label),
      })),
    };
    this.replace(localized);
    this.scheduleExpiry(localized);
    return true;
  }

  /** True while the surface is the one that can act on this pending id. */
  holds(pendingId: string): boolean {
    return this.surface ? pendingIdsOf(this.surface).includes(pendingId) : false;
  }

  /** The action behind a helper click; null when it isn't for this surface. */
  actionFor(clickId: string): SurfaceAction | null {
    const click = parseSurfaceClick(clickId);
    const surface = this.surface;
    if (!click || !surface || click.surfaceId !== surface.id) return null;
    // The corner button and Flow's mark exist on every surface, and closing
    // is safe whichever revision it was clicked on.
    if (click.actionId === "dismiss") {
      return { id: "dismiss", label: "", kind: "dismiss" };
    }
    // Anything else must be for the revision that's current: a click on an
    // older draft never approves a newer one.
    if (click.revision !== surface.revision) return null;
    const action = surface.actions.find((item) => item.id === click.actionId);
    return action ?? null;
  }

  /**
   * The helper already closed the surface. Returns the pending ids it held,
   * since closing a draft means not sending it.
   */
  closed(): string[] {
    const held = this.surface ? pendingIdsOf(this.surface) : [];
    this.stopTimer();
    this.surface = null;
    return held;
  }

  /** Flow is carrying out the action: the buttons go until it's finished. */
  working(pendingId: string): void {
    if (!this.holds(pendingId) || !this.surface) return;
    this.stopTimer();
    this.update({ ...this.surface, state: "working" });
  }

  /** The action worked: the surface folds into its result, then clears. */
  finished(pendingId: string): void {
    const surface = this.surface;
    if (!surface || !this.holds(pendingId)) return;
    this.update({
      ...surface,
      state: "done",
      actions: [],
      fallback: surface.done ?? surface.fallback,
    });
    this.clearAfter(SURFACE_DONE_HOLD_MS);
  }

  /** The action failed: the draft stays, so nothing is lost, without Send. */
  failed(pendingId: string, title?: string): void {
    const surface = this.surface;
    if (!surface || !this.holds(pendingId)) return;
    this.update({
      ...surface,
      state: "failed",
      actions: [],
      fallback: { title: title ?? this.deps.copy().failed },
    });
  }

  /** Clears the surface holding this action, or whatever is showing. */
  clear(pendingId?: string): void {
    if (!this.surface) return;
    if (pendingId !== undefined && !this.holds(pendingId)) return;
    this.stopTimer();
    this.surface = null;
    this.deps.send(null);
  }

  /** Clears the surface if it's waiting on an action of its own. */
  clearActionable(): void {
    if (this.surface && pendingIdsOf(this.surface).length > 0) this.clear();
  }

  private replace(surface: FlowSurface): void {
    this.stopTimer();
    this.surface = surface;
    this.deps.send(surface);
  }

  /** The same surface, one revision on, so the notch morphs in place. */
  private update(surface: FlowSurface): void {
    const next = { ...surface, revision: surface.revision + 1 };
    this.surface = next;
    this.deps.send(next);
  }

  private scheduleExpiry(surface: FlowSurface): void {
    if (!surface.expiresAt) return;
    const at = Date.parse(surface.expiresAt);
    if (Number.isNaN(at)) return;
    this.cancelTimer = this.deps.schedule(
      () => this.expire(),
      Math.max(0, at - this.deps.now())
    );
  }

  private expire(): void {
    const surface = this.surface;
    if (!surface) return;
    this.cancelTimer = null;
    const pendingIds = pendingIdsOf(surface);
    const copy = this.deps.copy();
    this.update({
      ...surface,
      state: "expired",
      fallback: { title: copy.timedOut },
      actions: [
        {
          id: "again",
          label: copy.prepareAgain,
          style: "primary",
          kind: "say",
          text: copy.prepareAgainRequest,
        },
      ],
    });
    this.deps.onExpired?.(pendingIds);
    this.clearAfter(SURFACE_EXPIRED_HOLD_MS);
  }

  private clearAfter(ms: number): void {
    this.stopTimer();
    this.cancelTimer = this.deps.schedule(() => {
      this.cancelTimer = null;
      this.clear();
    }, ms);
  }

  private stopTimer(): void {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }
}

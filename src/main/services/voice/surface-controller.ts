import {
  parseFlowSurface,
  parseSurfaceClick,
  type FlowSurface,
  type SurfaceAction,
} from "../../../shared/surfaces";

/** How long a finished surface stays before it clears. */
export const SURFACE_DONE_HOLD_MS = 5_000;
/** How long an expired or failed draft stays to read. */
export const SURFACE_EXPIRED_HOLD_MS = 60_000;
/**
 * How long a surface's action stays valid when its own expiry can't be
 * trusted. Matches meeting-service's PENDING_ACTION_TTL_SECONDS (5 minutes);
 * a surface arrives right after the server creates its pending action.
 */
export const SURFACE_PENDING_TTL_MS = 5 * 60_000;
/** Longest wait an expiresAt may ask for before it counts as a clock skew. */
export const SURFACE_MAX_EXPIRY_MS = 6 * 60_000;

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
  /** The pending actions this surface stands for, whatever its buttons show. */
  private held = new Set<string>();
  /** Ids of the server's own close buttons, which close from any revision. */
  private closers = new Set<string>();
  /** The highest revision the server sent; local state changes count on from it. */
  private serverRevision = 0;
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
    const same = current?.id === next.id;
    // Compared with the server's own numbering, so a local state change
    // can't make a newer server draft look old.
    if (same && next.revision <= this.serverRevision) return true;
    this.serverRevision = next.revision;
    this.held = new Set(pendingIdsOf(next));
    // Close buttons from earlier revisions of this surface still close it:
    // the helper may have drawn one the newer revision dropped.
    const closers = next.actions
      .filter((action) => action.kind === "dismiss")
      .map((action) => action.id);
    this.closers = new Set(same ? [...this.closers, ...closers] : closers);
    const localized: FlowSurface = {
      ...next,
      // Always past what the helper last drew, so it morphs in place.
      revision:
        same && current ? Math.max(next.revision, current.revision + 1) : next.revision,
      actions: next.actions.map((action) => ({
        ...action,
        label: this.deps.translate(action.label),
      })),
    };
    this.replace(localized);
    this.scheduleExpiry(localized);
    return true;
  }

  /** True while the surface on screen stands for this pending action. */
  holds(pendingId: string): boolean {
    return this.surface !== null && this.held.has(pendingId);
  }

  /**
   * True when a surface waiting on its own action is showing and this one
   * isn't it: a "yes" now would approve something the user can't see.
   */
  blocks(pendingId: string): boolean {
    return this.surface !== null && this.held.size > 0 && !this.held.has(pendingId);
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
    // A surface's own close button closes it from any revision too, even
    // after a state change took the button away: the helper already closed it.
    if (this.closers.has(click.actionId)) {
      return { id: click.actionId, label: "", kind: "dismiss" };
    }
    const action = surface.actions.find((item) => item.id === click.actionId);
    // While Flow carries the action out, nothing else may run.
    if (surface.state === "working") return null;
    // Anything else must be for the revision that's current: a click on an
    // older draft never approves a newer one.
    if (click.revision !== surface.revision) return null;
    return action ?? null;
  }

  /**
   * The helper already closed the surface. Returns the pending actions to
   * cancel, since closing a draft means not sending it. None while one is
   * being carried out: cancelling it then would race the send.
   */
  closed(): string[] {
    const busy = this.surface?.state === "working";
    const held = busy ? [] : [...this.held];
    this.reset();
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
    this.held.clear();
    this.update({
      ...surface,
      state: "done",
      actions: [],
      fallback: surface.done ?? surface.fallback,
    });
    this.clearAfter(SURFACE_DONE_HOLD_MS);
  }

  /**
   * The action failed, or its outcome is unknown: the draft stays to read,
   * so nothing is lost, without Send, then clears by itself. Until then it
   * still stands for the action, so closing it cancels it.
   */
  failed(pendingId: string, title?: string): void {
    const surface = this.surface;
    if (!surface || !this.holds(pendingId)) return;
    this.update({
      ...surface,
      state: "failed",
      actions: [],
      fallback: { title: title ?? this.deps.copy().failed },
    });
    // working() stopped the expiry; without this the card would stay up,
    // taking clicks and keeping the job tray shut.
    this.clearAfter(SURFACE_EXPIRED_HOLD_MS);
  }

  /** Clears the surface holding this action, or whatever is showing. */
  clear(pendingId?: string): void {
    if (!this.surface) return;
    if (pendingId !== undefined && !this.holds(pendingId)) return;
    this.reset();
    this.deps.send(null);
  }

  /** Clears the surface if it's waiting on an action of its own. */
  clearActionable(): void {
    if (this.surface && this.held.size > 0) this.clear();
  }

  /** Stops every timer; nothing is sent. */
  dispose(): void {
    this.reset();
  }

  private reset(): void {
    this.stopTimer();
    this.surface = null;
    this.held.clear();
    this.closers.clear();
    this.serverRevision = 0;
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

  /**
   * expiresAt is the server's clock and now() is the Mac's. A Mac running
   * ahead would expire the surface at once (and drop its confirmation); one
   * running behind would keep it past the server's own expiry. Anything
   * outside (0, SURFACE_MAX_EXPIRY_MS] counts as skew, and the surface gets
   * the pending action's usual life from when it arrived.
   */
  private scheduleExpiry(surface: FlowSurface): void {
    if (!surface.expiresAt) return;
    const left = Date.parse(surface.expiresAt) - this.deps.now();
    const ms =
      Number.isFinite(left) && left > 0 && left <= SURFACE_MAX_EXPIRY_MS
        ? left
        : SURFACE_PENDING_TTL_MS;
    this.cancelTimer = this.deps.schedule(() => this.expire(), ms);
  }

  /**
   * The action ran out. A draft stays to read, says so, and has no buttons:
   * asking Flow again is the way back. Anything else just goes.
   */
  private expire(): void {
    const surface = this.surface;
    if (!surface) return;
    this.cancelTimer = null;
    const pendingIds = [...this.held];
    if (pendingIds.length === 0) {
      this.clear();
      return;
    }
    this.held.clear();
    this.update({
      ...surface,
      state: "expired",
      fallback: { title: this.deps.copy().timedOut },
      actions: [],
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

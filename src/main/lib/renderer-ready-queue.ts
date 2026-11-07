/**
 * Holds messages for a window's renderer until the page says its listeners
 * are registered, then delivers them in order. Messages that arrive while the
 * page is ready go out right away.
 *
 * The preload's ipcRenderer.on does not buffer: a message sent after the page
 * finished loading but before the app subscribed is dropped. The main window
 * loads App in a dynamic chunk, so `did-finish-load` is not a safe signal.
 * The page calls `markReady` (over IPC) once it has subscribed, and the owner
 * calls `reset` when a new document commits (reload, navigation), so messages
 * wait for the next page's signal. See `attachRendererReadyQueue`.
 *
 * At most `maxPending` messages wait; past that the oldest is dropped, so a
 * page that never becomes ready can't grow the queue without limit.
 */
export interface RendererReadyQueue {
  /** Runs `deliver` now if the page is ready, otherwise once it is. */
  send: (deliver: () => void) => void;
  /** The page has registered its listeners: deliver everything waiting. */
  markReady: () => void;
  /** A new document replaced the page: hold new messages until it's ready. */
  reset: () => void;
  /** Drops every waiting message, e.g. when the window is closed. */
  clear: () => void;
  isReady: () => boolean;
}

export const DEFAULT_MAX_PENDING = 100;

export function createRendererReadyQueue(
  maxPending: number = DEFAULT_MAX_PENDING,
): RendererReadyQueue {
  let ready = false;
  const pending: Array<() => void> = [];

  const deliverSafely = (deliver: () => void) => {
    try {
      deliver();
    } catch (error) {
      console.error("[RendererReadyQueue] Delivery failed:", error);
    }
  };

  return {
    send(deliver) {
      if (!ready) {
        pending.push(deliver);
        if (pending.length > maxPending) {
          pending.shift();
          console.warn(
            "[RendererReadyQueue] Too many waiting messages, dropped the oldest",
          );
        }
        return;
      }
      deliverSafely(deliver);
    },
    markReady() {
      ready = true;
      // A delivery can reset the queue (e.g. it triggers a reload); stop then
      // and keep the rest for the next page.
      while (ready && pending.length > 0) {
        deliverSafely(pending.shift() as () => void);
      }
    },
    reset() {
      ready = false;
    },
    clear() {
      pending.length = 0;
    },
    isReady: () => ready,
  };
}

/** The subset of Electron's WebContents the queue listens to. */
export interface RendererReadyWebContents {
  on(event: "did-navigate", listener: () => void): unknown;
  on(event: "render-process-gone", listener: () => void): unknown;
  readonly mainFrame: unknown;
}

/**
 * Keeps `queue` in step with the page in `webContents`:
 *
 * - `did-navigate` (main frame, cross-document, committed; reloads included):
 *   the new document hasn't subscribed yet, so hold messages until it says so.
 *   We don't reset on `did-start-navigation`: the app cancels some navigations
 *   (`will-navigate`, e.g. a dropped file), the old page stays, and it would
 *   never send ready again. Messages sent between a navigation's start and its
 *   commit go to the old page.
 * - `render-process-gone`: hold messages, and drop what's waiting, which was
 *   meant for the page that died. A later reload commits and signals ready.
 */
export function attachRendererReadyQueue(
  queue: RendererReadyQueue,
  webContents: RendererReadyWebContents,
): void {
  queue.reset();
  webContents.on("did-navigate", () => {
    queue.reset();
  });
  webContents.on("render-process-gone", () => {
    queue.reset();
    queue.clear();
  });
}

/**
 * Whether a ready signal came from the current main-frame document of
 * `webContents`, not from a subframe or a document that's being replaced.
 */
export function isReadySignalFromMainFrame(
  event: { sender: unknown; senderFrame?: unknown },
  webContents: RendererReadyWebContents,
): boolean {
  return (
    event.sender === webContents &&
    event.senderFrame != null &&
    event.senderFrame === webContents.mainFrame
  );
}

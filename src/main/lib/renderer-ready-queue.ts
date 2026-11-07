/**
 * Holds messages for a window's renderer until the page says its listeners
 * are registered, then delivers them in order. Messages that arrive while the
 * page is ready go out right away.
 *
 * The preload's ipcRenderer.on does not buffer: a message sent after the page
 * finished loading but before the app subscribed is dropped. The main window
 * loads App in a dynamic chunk, so `did-finish-load` is not a safe signal.
 * The page calls `markReady` (over IPC) once it has subscribed, and the owner
 * calls `reset` when the page navigates or reloads, so messages wait for the
 * next page's signal.
 */
export interface RendererReadyQueue {
  /** Runs `deliver` now if the page is ready, otherwise once it is. */
  send: (deliver: () => void) => void;
  /** The page has registered its listeners: deliver everything waiting. */
  markReady: () => void;
  /** The page is going away (navigation, reload, crash): hold new messages. */
  reset: () => void;
  /** Drops every waiting message, e.g. when the window is closed. */
  clear: () => void;
  isReady: () => boolean;
}

export function createRendererReadyQueue(): RendererReadyQueue {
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

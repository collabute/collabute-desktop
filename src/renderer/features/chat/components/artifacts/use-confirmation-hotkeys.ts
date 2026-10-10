import { useEffect, useId, useRef, useSyncExternalStore } from "react";

interface ConfirmationHotkeyHandlers {
  onConfirm: () => void;
  onCancel: () => void;
}

// Module-level registry of every pending confirmation card that currently
// wants Enter/Escape. `order` tracks mount order so that when several
// pending cards are on screen at once (e.g. a burst of AI-proposed actions),
// only the most recently mounted one responds to a given keypress instead of
// all of them firing at once.
const activeHandlers = new Map<string, ConfirmationHotkeyHandlers>();
let order: string[] = [];
let listenerRefCount = 0;
const orderListeners = new Set<() => void>();

function setOrder(next: string[]): void {
  order = next;
  for (const listener of orderListeners) listener();
}

function subscribeToOrder(listener: () => void): () => void {
  orderListeners.add(listener);
  return () => orderListeners.delete(listener);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
  );
}

function handleWindowKeyDown(e: KeyboardEvent): void {
  if (e.key !== "Enter" && e.key !== "Escape") return;
  if (isEditableTarget(e.target)) return;
  if (order.length === 0) return;

  const topId = order[order.length - 1];
  const handlers = activeHandlers.get(topId);
  if (!handlers) return;

  e.preventDefault();
  if (e.key === "Enter") {
    handlers.onConfirm();
  } else {
    handlers.onCancel();
  }
}

function attachGlobalListener(): void {
  listenerRefCount += 1;
  if (listenerRefCount === 1) {
    window.addEventListener("keydown", handleWindowKeyDown);
  }
}

function detachGlobalListener(): void {
  listenerRefCount = Math.max(0, listenerRefCount - 1);
  if (listenerRefCount === 0) {
    window.removeEventListener("keydown", handleWindowKeyDown);
  }
}

/**
 * Wires Enter-to-confirm / Escape-to-cancel hotkeys for a single pending
 * confirmation card (email, calendar event, Notion write, etc).
 *
 * Guards against the two failure modes of a naive per-card `window`
 * listener:
 *  - Enter/Escape typed into an input, textarea, select, or contenteditable
 *    element (a rename field, search box, ...) is ignored instead of
 *    confirming/cancelling the action.
 *  - With several pending cards mounted at once, only the most recently
 *    mounted one responds to a given keypress — via a shared module-level
 *    registry — instead of one keypress confirming all of them.
 *
 * `active` should be true only while the card is in the "pending" state;
 * pass fresh `onConfirm`/`onCancel` closures each render, they're read from
 * a ref internally so the effect doesn't need to be re-subscribed.
 *
 * Returns true while this card is the one Enter/Escape will reach, so it can
 * show the keyboard hint.
 */
export function useConfirmationHotkeys(
  active: boolean,
  onConfirm: () => void,
  onCancel: () => void
): boolean {
  const id = useId();

  const onConfirmRef = useRef(onConfirm);
  const onCancelRef = useRef(onCancel);
  onConfirmRef.current = onConfirm;
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!active) return;

    activeHandlers.set(id, {
      onConfirm: () => onConfirmRef.current(),
      onCancel: () => onCancelRef.current(),
    });
    setOrder([...order.filter((existing) => existing !== id), id]);
    attachGlobalListener();

    return () => {
      activeHandlers.delete(id);
      setOrder(order.filter((existing) => existing !== id));
      detachGlobalListener();
    };
  }, [active, id]);

  return useSyncExternalStore(
    subscribeToOrder,
    () => active && order[order.length - 1] === id,
    () => false
  );
}

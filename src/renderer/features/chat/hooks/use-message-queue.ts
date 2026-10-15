import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";

export interface QueuedChatMessage {
  id: string;
  message: string;
  attachments?: File[];
  options?: ChatSendOptions;
}

export type SendChatMessage = (
  message: string,
  attachments?: File[],
  options?: ChatSendOptions
) => void | Promise<void>;

export interface MessageQueue {
  items: QueuedChatMessage[];
  editingId: string | null;
  enqueue: SendChatMessage;
  /** Send this message now. A reply in progress stops first. */
  steer: (id: string) => void;
  update: (id: string, message: string) => void;
  remove: (id: string) => void;
  setEditingId: (id: string | null) => void;
}

interface UseMessageQueueOptions {
  /** Sends a message, stopping any reply in progress. */
  send: SendChatMessage;
  isBusy: boolean;
  /** Goes up by one each time a reply finishes on its own. */
  completedTurns: number;
  /** The queue empties when this changes, e.g. when the user opens another chat. */
  resetKey?: string | null;
}

/**
 * Messages typed while the assistant is replying. The next one goes out when
 * a reply finishes on its own. After Stop, an error, or a steer, the rest wait
 * for the user.
 */
export function useMessageQueue({
  send,
  isBusy,
  completedTurns,
  resetKey,
}: UseMessageQueueOptions): MessageQueue {
  const [items, setItems] = useState<QueuedChatMessage[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drainArmed, setDrainArmed] = useState(false);
  const completedTurnsRef = useRef(completedTurns);
  const resetKeyRef = useRef(resetKey);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    if (resetKeyRef.current === resetKey) return;
    resetKeyRef.current = resetKey;
    setItems([]);
    setEditingId(null);
    setDrainArmed(false);
  }, [resetKey]);

  useEffect(() => {
    if (completedTurnsRef.current === completedTurns) return;
    completedTurnsRef.current = completedTurns;
    setDrainArmed(true);
  }, [completedTurns]);

  useEffect(() => {
    if (isBusy) setDrainArmed(false);
  }, [isBusy]);

  useEffect(() => {
    if (!drainArmed || isBusy) return;
    const next = items[0];
    if (!next || next.id === editingId) return;
    setDrainArmed(false);
    setItems((current) => current.filter((item) => item.id !== next.id));
    void sendRef.current(next.message, next.attachments, next.options);
  }, [drainArmed, editingId, isBusy, items]);

  const enqueue = useCallback<SendChatMessage>(
    (message, attachments, options) => {
      setItems((current) => [
        ...current,
        { id: crypto.randomUUID(), message, attachments, options },
      ]);
    },
    []
  );

  const steer = useCallback((id: string) => {
    const item = itemsRef.current.find((queued) => queued.id === id);
    if (!item) return;
    setDrainArmed(false);
    setEditingId((current) => (current === id ? null : current));
    setItems((current) => current.filter((queued) => queued.id !== id));
    void sendRef.current(item.message, item.attachments, item.options);
  }, []);

  const update = useCallback((id: string, message: string) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, message } : item))
    );
  }, []);

  const remove = useCallback((id: string) => {
    setEditingId((current) => (current === id ? null : current));
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return useMemo(
    () => ({
      items,
      editingId,
      enqueue,
      steer,
      update,
      remove,
      setEditingId,
    }),
    [editingId, enqueue, items, remove, steer, update]
  );
}

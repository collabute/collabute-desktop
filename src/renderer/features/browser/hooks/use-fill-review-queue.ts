import { useCallback, useEffect, useSyncExternalStore } from "react";
import type {
  FillReviewRequest,
  FillReviewResponse,
} from "@shared/types/browser";
import { getBrowserApi } from "../lib/browser-api";

// Reviews live outside React: main waits up to ten minutes for an answer, and
// the request must survive the pane closing or the home view remounting.
let queue: FillReviewRequest[] = [];
let subscribed = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function setQueue(next: FillReviewRequest[]): void {
  queue = next;
  emit();
}

function addReview(request: FillReviewRequest): void {
  if (queue.some((item) => item.reviewId === request.reviewId)) return;
  setQueue([...queue, request]);
}

/**
 * Mirrors main's pending reviews. Call once at app start so a review sent
 * before the pane mounts isn't lost; main also says when a review ends
 * (answered, stopped, timed out, chat stream ended) so stale cards go away.
 */
export function startFillReviewSync(): void {
  if (subscribed) return;
  const api = getBrowserApi();
  if (!api) return;
  subscribed = true;
  api.onFillReview(addReview);
  api.onFillReviewEnded((reviewId) => {
    const next = queue.filter((item) => item.reviewId !== reviewId);
    if (next.length !== queue.length) setQueue(next);
  });
  void api
    .getPendingFillReviews()
    .then((pending) => pending.forEach(addReview))
    .catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clearFillReviews(): void {
  if (queue.length > 0) setQueue([]);
}

/** Drops reviews for tabs that no longer exist. */
export function pruneFillReviews(openTabIds: readonly string[]): void {
  const next = queue.filter((item) => openTabIds.includes(item.tabId));
  if (next.length !== queue.length) setQueue(next);
}

export function useFillReviewQueue() {
  useEffect(startFillReviewSync, []);
  const pending = useSyncExternalStore(subscribe, () => queue);

  const respond = useCallback(async (response: FillReviewResponse) => {
    setQueue(queue.filter((item) => item.reviewId !== response.reviewId));
    await getBrowserApi()?.respondFillReview(response);
  }, []);

  return {
    current: pending[0] ?? null,
    waiting: Math.max(0, pending.length - 1),
    respond,
  };
}

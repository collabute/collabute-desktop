interface ActiveChatRequest {
  sessionId: string;
  controller: AbortController;
}

/**
 * Owns the one active home-chat request for each renderer WebContents.
 *
 * The renderer still requests cancellation explicitly, but registering a new
 * request also aborts the previous one. That makes replacement atomic even if
 * the cancel IPC and the next send IPC cross in flight.
 */
export class ChatRequestRegistry {
  private readonly requests = new Map<number, ActiveChatRequest>();

  register(
    senderId: number,
    sessionId: string,
    controller: AbortController
  ): void {
    const existing = this.requests.get(senderId);
    if (existing && existing.controller !== controller) {
      existing.controller.abort();
    }
    this.requests.set(senderId, { sessionId, controller });
  }

  cancel(senderId: number, sessionId: string): boolean {
    const active = this.requests.get(senderId);
    if (!active || active.sessionId !== sessionId) {
      return false;
    }

    this.requests.delete(senderId);
    active.controller.abort();
    return true;
  }

  complete(
    senderId: number,
    sessionId: string,
    controller: AbortController
  ): void {
    const active = this.requests.get(senderId);
    if (active?.sessionId === sessionId && active.controller === controller) {
      this.requests.delete(senderId);
    }
  }

  cancelSender(senderId: number): boolean {
    const active = this.requests.get(senderId);
    if (!active) {
      return false;
    }

    this.requests.delete(senderId);
    active.controller.abort();
    return true;
  }

  has(senderId: number, sessionId: string): boolean {
    return this.requests.get(senderId)?.sessionId === sessionId;
  }
}

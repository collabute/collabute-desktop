/**
 * Minimal newline-delimited JSON-RPC peer, as Codex app-server speaks it (the
 * "jsonrpc": "2.0" field is omitted on the wire). Handles both directions:
 * our requests and notifications, and requests the server sends us.
 */

export type RpcId = number | string;

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
};

export class RpcError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly data?: unknown
  ) {
    super(message);
  }
}

export type RequestHandler = (
  method: string,
  params: unknown
) => Promise<unknown>;
export type NotificationHandler = (method: string, params: unknown) => void;

export class JsonRpcPeer {
  private nextId = 1;
  private readonly pending = new Map<RpcId, Pending>();
  private buffer = "";
  private closedWith: Error | null = null;
  onRequest: RequestHandler = async (method) => {
    throw new RpcError(`Method not handled: ${method}`, -32601);
  };
  onNotification: NotificationHandler = () => {};

  constructor(private readonly write: (line: string) => void) {}

  /** Feed raw stdout chunks; complete lines are dispatched. */
  feed(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf("\n");
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (line) this.dispatch(line);
      newline = this.buffer.indexOf("\n");
    }
  }

  request<T = unknown>(
    method: string,
    params?: unknown,
    timeoutMs = 60_000
  ): Promise<T> {
    if (this.closedWith) return Promise.reject(this.closedWith);
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const entry: Pending = {
        resolve: resolve as (value: unknown) => void,
        reject,
      };
      if (timeoutMs > 0) {
        entry.timer = setTimeout(() => {
          this.pending.delete(id);
          reject(
            new RpcError(`${method} timed out after ${timeoutMs}ms`, -32000)
          );
        }, timeoutMs);
      }
      this.pending.set(id, entry);
      this.send({ id, method, ...(params === undefined ? {} : { params }) });
    });
  }

  notify(method: string, params?: unknown): void {
    if (this.closedWith) return;
    this.send({ method, ...(params === undefined ? {} : { params }) });
  }

  /** Fail everything still waiting; later calls reject immediately. */
  close(error: Error): void {
    if (this.closedWith) return;
    this.closedWith = error;
    for (const [id, entry] of this.pending) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(error);
      this.pending.delete(id);
    }
  }

  private send(message: Record<string, unknown>): void {
    this.write(`${JSON.stringify(message)}\n`);
  }

  private dispatch(line: string): void {
    let message: {
      id?: RpcId;
      method?: string;
      params?: unknown;
      result?: unknown;
      error?: { code: number; message: string; data?: unknown };
    };
    try {
      message = JSON.parse(line);
    } catch {
      return; // Not protocol output (a stray log line).
    }
    if (message.method && message.id !== undefined) {
      const id = message.id;
      this.onRequest(message.method, message.params).then(
        (result) => this.send({ id, result: result ?? null }),
        (error: unknown) =>
          this.send({
            id,
            error: {
              code: error instanceof RpcError ? error.code : -32603,
              message: error instanceof Error ? error.message : String(error),
            },
          })
      );
      return;
    }
    if (message.method) {
      this.onNotification(message.method, message.params);
      return;
    }
    if (message.id === undefined) return;
    const entry = this.pending.get(message.id);
    if (!entry) return;
    this.pending.delete(message.id);
    if (entry.timer) clearTimeout(entry.timer);
    if (message.error) {
      entry.reject(
        new RpcError(
          message.error.message,
          message.error.code,
          message.error.data
        )
      );
    } else {
      entry.resolve(message.result);
    }
  }
}

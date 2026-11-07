import { afterEach, describe, expect, it } from "bun:test";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { useConnectedIntegrationMentionOptions } from "./use-connected-integration-mentions";
import { invalidateAfterMcpConnectorDisconnect } from "./use-mcp-connector-queries";
import {
  getIntegrationsStatusQueryOptions,
  refetchIntegrationsStatusIfStale,
  integrationsStatusKeys,
  INTEGRATIONS_STATUS_LIVE_POLL_MS,
  INTEGRATIONS_STATUS_PASSIVE_STALE_MS,
  LIVE_INTEGRATIONS_STATUS,
  PASSIVE_INTEGRATIONS_STATUS,
  useIntegrationsStatus,
} from "./use-integrations-status";

/** Records the raw options each `useQuery` observer is created with. */
class RecordingQueryClient extends QueryClient {
  recorded: Array<Record<string, unknown>> = [];

  override defaultQueryOptions(
    options: Parameters<QueryClient["defaultQueryOptions"]>[0]
  ) {
    this.recorded.push(options as Record<string, unknown>);
    return super.defaultQueryOptions(options);
  }
}

function optionsUsedBy(Component: () => null) {
  const client = new RecordingQueryClient();
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Component />
    </QueryClientProvider>
  );
  const options = client.recorded.find(
    (entry) =>
      JSON.stringify(entry.queryKey) ===
      JSON.stringify(integrationsStatusKeys.snapshot())
  );
  client.clear();
  if (!options) throw new Error("integrations status query was not created");
  return options;
}

describe("getIntegrationsStatusQueryOptions", () => {
  it("polls every 15s for live settings screens", () => {
    const options = getIntegrationsStatusQueryOptions(LIVE_INTEGRATIONS_STATUS);
    expect(options.refetchInterval).toBe(15_000);
    expect(options.staleTime).toBe(15_000);
    expect(options.refetchIntervalInBackground).toBe(false);
    expect(options.refetchOnWindowFocus).toBe(true);
  });

  it("does not poll for passive consumers, stale after 15s like develop", () => {
    const options = getIntegrationsStatusQueryOptions(
      PASSIVE_INTEGRATIONS_STATUS
    );
    expect(options.refetchInterval).toBe(false);
    expect(options.staleTime).toBe(15_000);
    expect(options.refetchOnWindowFocus).toBe(true);
    expect(options.refetchOnReconnect).toBe(true);
  });

  it("shares one cache entry across modes", () => {
    expect(
      getIntegrationsStatusQueryOptions(LIVE_INTEGRATIONS_STATUS).queryKey
    ).toEqual(
      getIntegrationsStatusQueryOptions(PASSIVE_INTEGRATIONS_STATUS).queryKey
    );
  });
});

describe("integrations status options per caller", () => {
  it("chat @mention options read status without a timer", () => {
    const options = optionsUsedBy(() => {
      useConnectedIntegrationMentionOptions();
      return null;
    });
    expect(options.refetchInterval).toBe(false);
    expect(options.staleTime).toBe(INTEGRATIONS_STATUS_PASSIVE_STALE_MS);
    expect(options.refetchOnWindowFocus).toBe(true);
  });

  it("settings screens (default mode) keep 15s polling", () => {
    const options = optionsUsedBy(() => {
      useIntegrationsStatus();
      return null;
    });
    expect(options.refetchInterval).toBe(INTEGRATIONS_STATUS_LIVE_POLL_MS);
    expect(options.staleTime).toBe(INTEGRATIONS_STATUS_LIVE_POLL_MS);
  });
});

/** A snapshot query with one active observer and a counting fetcher. */
function observedSnapshot(dataUpdatedAt: number) {
  const client = new QueryClient();
  let fetches = 0;
  client.setQueryData(integrationsStatusKeys.snapshot(), {}, {
    updatedAt: dataUpdatedAt,
  });
  const observer = new QueryObserver(client, {
    queryKey: integrationsStatusKeys.snapshot(),
    queryFn: async () => {
      fetches += 1;
      return {};
    },
    staleTime: INTEGRATIONS_STATUS_PASSIVE_STALE_MS,
    refetchOnMount: false,
  });
  const unsubscribe = observer.subscribe(() => {});
  return {
    client,
    fetches: () => fetches,
    dispose: () => {
      unsubscribe();
      client.clear();
    },
  };
}

describe("refetchIntegrationsStatusIfStale", () => {
  const disposers: Array<() => void> = [];
  afterEach(() => {
    for (const dispose of disposers.splice(0)) dispose();
  });

  it("refetches once the snapshot is older than 15s", async () => {
    const snapshot = observedSnapshot(Date.now() - 16_000);
    disposers.push(snapshot.dispose);
    await refetchIntegrationsStatusIfStale(snapshot.client);
    expect(snapshot.fetches()).toBe(1);
  });

  it("leaves a fresh snapshot alone", async () => {
    const snapshot = observedSnapshot(Date.now() - 5_000);
    disposers.push(snapshot.dispose);
    await refetchIntegrationsStatusIfStale(snapshot.client);
    expect(snapshot.fetches()).toBe(0);
  });

  it("joins a fetch already in flight instead of starting another", async () => {
    const snapshot = observedSnapshot(Date.now() - 16_000);
    disposers.push(snapshot.dispose);
    await Promise.all([
      refetchIntegrationsStatusIfStale(snapshot.client),
      refetchIntegrationsStatusIfStale(snapshot.client),
    ]);
    expect(snapshot.fetches()).toBe(1);
  });
});

describe("passive mode window focus", () => {
  const globals = globalThis as Record<string, unknown>;
  const saved = {
    window: globals.window,
    document: globals.document,
    IS_REACT_ACT_ENVIRONMENT: globals.IS_REACT_ACT_ENVIRONMENT,
  };
  afterEach(() => {
    Object.assign(globals, saved);
  });

  function PassiveConsumer() {
    useIntegrationsStatus(PASSIVE_INTEGRATIONS_STATUS);
    return null;
  }

  function LiveConsumer() {
    useIntegrationsStatus(LIVE_INTEGRATIONS_STATUS);
    return null;
  }

  async function mount(Consumer: () => null, dataUpdatedAt: number) {
    const win = new Window();
    let ipcFetches = 0;
    Object.assign(win, {
      collabute: {
        integrations: {
          getAllStatuses: async () => {
            ipcFetches += 1;
            return {};
          },
        },
      },
    });
    let focusListeners = 0;
    const add = win.addEventListener.bind(win);
    const remove = win.removeEventListener.bind(win);
    win.addEventListener = ((type: string, ...rest: never[]) => {
      if (type === "focus") focusListeners += 1;
      return add(type, ...rest);
    }) as typeof win.addEventListener;
    win.removeEventListener = ((type: string, ...rest: never[]) => {
      if (type === "focus") focusListeners -= 1;
      return remove(type, ...rest);
    }) as typeof win.removeEventListener;
    Object.assign(globals, {
      window: win,
      document: win.document,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    const { act } = await import("react");
    const { createRoot } = await import("react-dom/client");
    const snapshot = observedSnapshot(dataUpdatedAt);
    const root = createRoot(win.document.createElement("div") as never);
    await act(async () => {
      root.render(
        <QueryClientProvider client={snapshot.client}>
          <Consumer />
        </QueryClientProvider>
      );
    });
    const focus = async () => {
      await act(async () => {
        win.dispatchEvent(new win.Event("focus"));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    const unmount = async () => {
      await act(async () => root.unmount());
      snapshot.dispose();
      await win.happyDOM.close();
    };
    return {
      fetches: () => snapshot.fetches() + ipcFetches,
      focusListeners: () => focusListeners,
      /** Ages the cached snapshot as if it was last fetched `ms` ago. */
      age: (ms: number) =>
        snapshot.client.setQueryData(integrationsStatusKeys.snapshot(), {}, {
          updatedAt: Date.now() - ms,
        }),
      focus,
      unmount,
    };
  }

  it("refetches a stale snapshot when the app window regains focus", async () => {
    const view = await mount(PassiveConsumer, Date.now() - 1_000);
    view.age(16_000);
    await view.focus();
    expect(view.fetches()).toBe(1);
    await view.unmount();
  });

  it("does not refetch a fresh snapshot on focus", async () => {
    const view = await mount(PassiveConsumer, Date.now() - 1_000);
    await view.focus();
    expect(view.fetches()).toBe(0);
    await view.unmount();
  });

  it("removes its focus listener on unmount", async () => {
    const view = await mount(PassiveConsumer, Date.now() - 1_000);
    expect(view.focusListeners()).toBe(1);
    await view.unmount();
    expect(view.focusListeners()).toBe(0);
  });

  it("live mode adds no focus listener of its own", async () => {
    const view = await mount(LiveConsumer, Date.now() - 1_000);
    expect(view.focusListeners()).toBe(0);
    await view.unmount();
  });
});

describe("invalidateAfterMcpConnectorDisconnect", () => {
  it("marks the integrations snapshot stale so @Linear drops out", async () => {
    const client = new QueryClient();
    client.setQueryData(integrationsStatusKeys.snapshot(), {});
    client.setQueryData(["mcp-connectors", "list"], []);
    await invalidateAfterMcpConnectorDisconnect(client);
    const cache = client.getQueryCache();
    expect(
      cache.find({ queryKey: integrationsStatusKeys.snapshot() })?.state
        .isInvalidated
    ).toBe(true);
    expect(
      cache.find({ queryKey: ["mcp-connectors", "list"] })?.state.isInvalidated
    ).toBe(true);
    client.clear();
  });
});

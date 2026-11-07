import { describe, expect, it } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { useConnectedIntegrationMentionOptions } from "./use-connected-integration-mentions";
import {
  getIntegrationsStatusQueryOptions,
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

  it("does not poll for passive consumers, refetches on focus once 5 min stale", () => {
    const options = getIntegrationsStatusQueryOptions(
      PASSIVE_INTEGRATIONS_STATUS
    );
    expect(options.refetchInterval).toBe(false);
    expect(options.staleTime).toBe(5 * 60 * 1000);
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

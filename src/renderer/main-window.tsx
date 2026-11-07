import { MotionConfig } from "framer-motion";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { App } from "./App";
import { ThemeProvider } from "@renderer/lib/theme/theme-provider";
import { NetworkOfflineError } from "@renderer/lib/api";
import { QUERY_CACHE_STORAGE_KEY } from "@renderer/lib/cache-keys";
import {
  createThrottledStoragePersister,
  flushPersisterOnPageHide,
} from "@renderer/lib/throttled-storage-persister";

// The main window's tree. index.tsx loads this module with a dynamic import,
// so the overlay windows (which share index.html) never download or parse
// App and everything it pulls in.

// Dev only. React Refresh would re-run this module in place on an edit here
// (or one that bubbles up to it), creating a second QueryClient (an empty
// cache) and a second set of flush listeners. Reload the page instead, as
// before App moved out of index.tsx. Holding the update keeps Vite from
// running the new module before the reload.
if (import.meta.hot) {
  const modulePath = new URL(import.meta.url).pathname;
  import.meta.hot.on("vite:beforeUpdate", (payload) => {
    if (!payload.updates.some((update) => update.path === modulePath)) {
      return;
    }
    window.location.reload();
    return new Promise<never>(() => undefined);
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute
      gcTime: 1000 * 60 * 60 * 24, // 24 hours — required for cache persistence
      networkMode: "online",
      retry: (failureCount, error) => {
        if (error instanceof NetworkOfflineError) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

// Persist React Query cache to localStorage so app restarts are instant.
// Writes are throttled to one every 5s and flushed when the page is hidden or
// unloads, so the latest state is still saved.
const persister = createThrottledStoragePersister({
  storage: localStorage,
  key: QUERY_CACHE_STORAGE_KEY,
});
flushPersisterOnPageHide(persister);

export function MainWindowRoot() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 12, // 12 hours
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            // Only persist successful queries with positive gcTime
            query.state.status === "success" && query.gcTime > 0,
        },
      }}
    >
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </MotionConfig>
    </PersistQueryClientProvider>
  );
}

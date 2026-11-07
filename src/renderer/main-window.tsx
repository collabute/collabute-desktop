import { MotionConfig } from "framer-motion";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { App } from "./App";
import { ThemeProvider } from "@renderer/lib/theme/theme-provider";
import { NetworkOfflineError } from "@renderer/lib/api";
import { QUERY_CACHE_STORAGE_KEY } from "@renderer/lib/cache-keys";

// The main window's tree. index.tsx loads this module with a dynamic import,
// so the overlay windows (which share index.html) never download or parse
// App and everything it pulls in.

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

// Persist React Query cache to localStorage so app restarts are instant
const persister = createSyncStoragePersister({
  storage: localStorage,
  key: QUERY_CACHE_STORAGE_KEY,
});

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

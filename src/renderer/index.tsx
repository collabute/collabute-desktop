import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { App } from "./App";
import { initPostHog } from "./lib/posthog";
import { trackEvent, trackError } from "./lib/analytics/tracker";
import { APP_EVENTS, ERROR_EVENTS } from "./lib/analytics/events";
import "./index.css";

// Global error handler
window.addEventListener("error", (event) => {
  trackError(event.error || new Error(event.message), {
    component: "global",
    action: "unhandled_error",
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
});

window.addEventListener("unhandledrejection", (event) => {
  trackError(
    event.reason instanceof Error
      ? event.reason
      : new Error(String(event.reason)),
    {
      component: "global",
      action: "unhandled_promise_rejection",
    }
  );
});

// Initialize PostHog analytics early, before React render
initPostHog();

// Track app launch
trackEvent(APP_EVENTS.LAUNCHED, {
  launchType: "normal",
  timestamp: Date.now(),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute
      retry: 1,
    },
  },
});

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root element not found");
}

const root = createRoot(container);

root.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster position="bottom-right" theme="dark" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>
);

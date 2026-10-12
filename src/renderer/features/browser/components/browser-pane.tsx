import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Refresh01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@renderer/lib/hugeicons";
import type { FillReviewResponse } from "@shared/types/browser";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { getBrowserApi } from "../lib/browser-api";
import { resolveAddressInput } from "../lib/address-input";
import { activeBrowserTab, useBrowserState } from "../hooks/use-browser-state";
import {
  clearFillReviews,
  pruneFillReviews,
  useFillReviewQueue,
} from "../hooks/use-fill-review-queue";
import { useNativeViewBounds } from "../hooks/use-native-view-bounds";
import { useNativeViewOcclusion } from "../hooks/use-native-view-occlusion";
import { BrowserAddressBar } from "./browser-address-bar";
import { BrowserAgentBanner } from "./browser-agent-banner";
import { BrowserEmptyState } from "./browser-empty-state";
import { BrowserTabStrip } from "./browser-tab-strip";
import { BrowserUserStepBar } from "./browser-user-step-bar";
import { FillReviewPanel } from "./fill-review-panel";

/** Pane width at which the review docks beside the page instead of below. */
const SIDE_DOCK_MIN_WIDTH = 1000;

function ignore(): undefined {
  return undefined;
}

interface BrowserPaneProps {
  /** Hide the native page while the split divider is dragged. */
  suspended?: boolean;
  onClose: () => void;
}

export function BrowserPane({ suspended = false, onClose }: BrowserPaneProps) {
  const state = useBrowserState();
  const activeTab = activeBrowserTab(state);
  const { current: review, waiting, respond } = useFillReviewQueue();
  const paneRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const [paneWidth, setPaneWidth] = useState(0);

  const hasTabs = state.tabs.length > 0;
  const occluded = useNativeViewOcclusion(pageRef, hasTabs);
  const pageVisible = hasTabs && !occluded && !suspended;
  useNativeViewBounds(pageRef, pageVisible);

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setPaneWidth(entry.contentRect.width);
    });
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  // A review whose tab closed, or whose run stopped, has nothing to fill.
  const tabIdsKey = state.tabs.map((tab) => tab.tabId).join("|");
  useEffect(() => {
    if (!hasTabs && !state.agent.active) return;
    pruneFillReviews(tabIdsKey ? tabIdsKey.split("|") : []);
  }, [hasTabs, state.agent.active, tabIdsKey]);

  const wasAgentActive = useRef(state.agent.active);
  useEffect(() => {
    if (wasAgentActive.current && !state.agent.active) clearFillReviews();
    wasAgentActive.current = state.agent.active;
  }, [state.agent.active]);

  const api = getBrowserApi();
  const activeTabId = activeTab?.tabId;

  const openAddress = useCallback(
    (text: string) => {
      const url = resolveAddressInput(text);
      if (!url || !api) return;
      if (activeTabId) {
        void api.navigate(url, activeTabId).catch(ignore);
      } else {
        void api.newTab(url).catch(ignore);
      }
    },
    [activeTabId, api]
  );

  const newTab = useCallback(() => {
    if (!api) return;
    void api
      .newTab()
      .then(() => addressRef.current?.focus())
      .catch(ignore);
  }, [api]);

  const stopAgent = useCallback(async () => {
    clearFillReviews();
    await api?.stopAgent().catch(ignore);
  }, [api]);

  const takeOver = useCallback(async () => {
    const tabId = state.agent.tabId ?? activeTabId;
    await stopAgent();
    // Activating the agent's tab hands it back to the user with focus.
    if (tabId) await api?.activateTab(tabId).catch(ignore);
  }, [activeTabId, api, state.agent.tabId, stopAgent]);

  const handleRespond = useCallback(
    (response: FillReviewResponse) => {
      void respond(response).catch((error: unknown) => {
        console.warn("[BrowserPane] Fill review response failed:", error);
      });
    },
    [respond]
  );

  const dock = paneWidth >= SIDE_DOCK_MIN_WIDTH ? "right" : "bottom";

  return (
    <section
      ref={paneRef}
      aria-label={t("Browser")}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-[14px] border border-border bg-background"
    >
      <div className="shrink-0 border-b border-border/70 bg-sidebar/60">
        <BrowserTabStrip
          tabs={state.tabs}
          activeTabId={state.activeTabId}
          agentTabId={state.agent.active ? state.agent.tabId : null}
          onActivate={(tabId) => void api?.activateTab(tabId).catch(ignore)}
          onClose={(tabId) => void api?.closeTab(tabId).catch(ignore)}
          onNewTab={newTab}
          onClosePane={onClose}
        />
        {hasTabs ? (
          <div className="flex items-center gap-1 px-1.5 pb-1.5">
            <ToolbarButton
              icon={ArrowLeft01Icon}
              label={t("Back")}
              mirrored
              disabled={!activeTab?.canGoBack}
              onClick={() => void api?.back(activeTabId).catch(ignore)}
            />
            <ToolbarButton
              icon={ArrowRight01Icon}
              label={t("Forward")}
              mirrored
              disabled={!activeTab?.canGoForward}
              onClick={() => void api?.forward(activeTabId).catch(ignore)}
            />
            <ToolbarButton
              icon={Refresh01Icon}
              label={t("Reload")}
              disabled={!activeTab}
              onClick={() => void api?.reload(activeTabId).catch(ignore)}
            />
            <BrowserAddressBar
              ref={addressRef}
              url={activeTab?.url ?? ""}
              onSubmit={openAddress}
              className="ms-1"
            />
          </div>
        ) : null}
        <div
          aria-hidden="true"
          className={cn(
            "h-px w-full origin-left rtl:origin-right bg-lavender/60 transition-opacity",
            activeTab?.loading ? "animate-pulse opacity-100" : "opacity-0"
          )}
        />
      </div>

      {state.agent.waitingForUser ? (
        <BrowserUserStepBar
          reason={state.agent.waitingForUser.reason}
          message={state.agent.waitingForUser.message}
          onDone={() => void api?.finishUserStep().catch(ignore)}
          onStop={() => void stopAgent()}
        />
      ) : state.agent.active ? (
        <BrowserAgentBanner
          action={state.agent.action}
          onStop={() => void stopAgent()}
          onTakeOver={() => void takeOver()}
        />
      ) : null}

      {hasTabs ? (
        <div
          className={cn(
            "flex min-h-0 flex-1",
            dock === "right" ? "flex-row" : "flex-col"
          )}
        >
          {/* Main draws the page (a native view) over this box. */}
          <div
            ref={pageRef}
            className="relative min-h-[120px] min-w-0 flex-1 bg-card"
          >
            {!pageVisible ? (
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                <p
                  dir="auto"
                  className="max-w-[280px] truncate text-meta text-muted-foreground"
                >
                  {activeTab?.title || activeTab?.url || t("Page")}
                </p>
              </div>
            ) : null}
          </div>
          {review ? (
            <FillReviewPanel
              key={review.reviewId}
              request={review}
              waiting={waiting}
              dock={dock}
              onRespond={handleRespond}
            />
          ) : null}
        </div>
      ) : (
        <BrowserEmptyState onOpen={openAddress} />
      )}
    </section>
  );
}

function ToolbarButton({
  icon,
  label,
  mirrored = false,
  disabled,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  /** Back/forward arrows point the other way in RTL. */
  mirrored?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-full text-muted-foreground"
    >
      <HugeiconsIcon
        icon={icon}
        size={16}
        className={mirrored ? "rtl:-scale-x-100" : undefined}
      />
    </Button>
  );
}

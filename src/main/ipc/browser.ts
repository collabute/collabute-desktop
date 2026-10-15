import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";
import type { BrowserService } from "../services/browser/browser-service";
import type { ClientToolExecutor } from "../services/browser/client-tool-executor";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  BrowserViewBounds,
  FillReviewResponse,
} from "../../shared/types/browser";

const optionalId = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value : undefined;

const requireId = (value: unknown): string => {
  if (typeof value !== "string" || !value) throw new Error("A tab id is required.");
  return value;
};

const parseBounds = (value: unknown): BrowserViewBounds | null => {
  if (value === null || value === undefined) return null;
  const b = value as Partial<BrowserViewBounds>;
  const values = [b.x, b.y, b.width, b.height];
  if (!values.every((n) => typeof n === "number" && Number.isFinite(n))) {
    throw new Error("Invalid browser bounds.");
  }
  return b as BrowserViewBounds;
};

export function registerBrowserHandlers(
  registry: IpcHandlerRegistry,
  service: BrowserService,
  executor: ClientToolExecutor
) {
  registry.registerHandler(IPC_CHANNELS.BROWSER_GET_STATE, () => service.getState());
  registry.registerHandler(IPC_CHANNELS.BROWSER_SET_BOUNDS, (_, bounds: unknown) => {
    service.setBounds(parseBounds(bounds));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_NAVIGATE, (_, url: unknown, tabId: unknown) => {
    if (typeof url !== "string") throw new Error("A URL is required.");
    service.navigate(url, optionalId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_NEW_TAB, (_, url: unknown) =>
    service.createTab(typeof url === "string" && url.trim() ? url : undefined, {
      userInitiated: true,
    })
  );
  registry.registerHandler(IPC_CHANNELS.BROWSER_CLOSE_TAB, (_, tabId: unknown) => {
    service.closeTab(requireId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_ACTIVATE_TAB, (_, tabId: unknown) => {
    service.activateTab(requireId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_BACK, (_, tabId: unknown) => {
    service.back(optionalId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_FORWARD, (_, tabId: unknown) => {
    service.forward(optionalId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_RELOAD, (_, tabId: unknown) => {
    service.reload(optionalId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_STOP_AGENT, () => {
    executor.stopAgent();
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_FINISH_USER_STEP, () => {
    executor.finishUserStep();
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_TAKE_OVER, (_, tabId: unknown) => {
    executor.takeOver(optionalId(tabId));
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_KEEP_CONTROL, () => {
    executor.keepControl();
  });
  registry.registerHandler(IPC_CHANNELS.BROWSER_GET_PENDING_FILL_REVIEWS, () =>
    executor.getPendingReviews()
  );
  registry.registerHandler(
    IPC_CHANNELS.BROWSER_RESPOND_FILL_REVIEW,
    (_, response: FillReviewResponse) => {
      if (!response || typeof response.reviewId !== "string") {
        throw new Error("Invalid fill review response.");
      }
      executor.respondFillReview(response);
    }
  );
}

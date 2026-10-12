import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@renderer/lib/utils";
import { isRtl, t } from "@renderer/lib/i18n";
import {
  clampBrowserFraction,
  DEFAULT_BROWSER_FRACTION,
  MIN_BROWSER_WIDTH,
  MIN_CHAT_WIDTH,
  setBrowserFraction,
  setBrowserPaneOpen,
  useBrowserFraction,
  useBrowserPaneOpen,
} from "../lib/browser-pane-store";
import { useBrowserAgentEnabled } from "../lib/browser-preference";
import { useBrowserReveal } from "../hooks/use-browser-state";
import { BrowserPane } from "./browser-pane";

const KEYBOARD_STEP = 0.02;

/**
 * Chat on the left, the built-in browser on the right (mirrored in RTL). With the browser
 * agent off or the pane closed, renders the chat alone in the same wrapper
 * so the thread and composer never remount when the pane toggles.
 */
export function BrowserSplitView({ children }: { children: ReactNode }) {
  const enabled = useBrowserAgentEnabled();
  const open = useBrowserPaneOpen();
  const fraction = useBrowserFraction();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  useBrowserReveal(enabled ? () => setBrowserPaneOpen(true) : null);

  const showPane = enabled && open;
  const containerWidth = () =>
    containerRef.current?.getBoundingClientRect().width ?? 0;
  const browserShare = showPane
    ? clampBrowserFraction(fraction, containerWidth())
    : 0;

  const fractionAt = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return DEFAULT_BROWSER_FRACTION;
    // The browser sits on the inline-end side: right in LTR, left in RTL.
    const browserWidth = isRtl() ? clientX - rect.left : rect.right - clientX;
    return clampBrowserFraction(browserWidth / rect.width, rect.width);
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setBrowserFraction(fractionAt(event.clientX));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
    setBrowserFraction(fractionAt(event.clientX), true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Moving the divider toward the chat grows the browser.
    const growKey = isRtl() ? "ArrowRight" : "ArrowLeft";
    const shrinkKey = isRtl() ? "ArrowLeft" : "ArrowRight";
    const step =
      event.key === growKey
        ? KEYBOARD_STEP
        : event.key === shrinkKey
          ? -KEYBOARD_STEP
          : 0;
    if (!step) return;
    event.preventDefault();
    setBrowserFraction(
      clampBrowserFraction(browserShare + step, containerWidth()),
      true
    );
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex h-full min-h-0 w-full overflow-hidden",
        dragging && "cursor-col-resize select-none"
      )}
    >
      <div
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-col",
          showPane ? "shrink-0" : "flex-1"
        )}
        style={
          showPane
            ? {
                width: `${(1 - browserShare) * 100}%`,
                minWidth: MIN_CHAT_WIDTH,
              }
            : undefined
        }
      >
        {children}
      </div>

      {showPane ? (
        <>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t("Resize browser")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(browserShare * 100)}
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={() =>
              setBrowserFraction(
                clampBrowserFraction(
                  DEFAULT_BROWSER_FRACTION,
                  containerWidth()
                ),
                true
              )
            }
            onKeyDown={handleKeyDown}
            className="group/divider relative z-10 flex w-2 shrink-0 cursor-col-resize justify-center outline-none"
          >
            <span
              className={cn(
                "my-3 w-px rounded-full bg-transparent transition-colors group-hover/divider:bg-border group-focus-visible/divider:bg-ring",
                dragging && "bg-ring"
              )}
            />
          </div>
          <div
            className="h-full min-h-0 min-w-0 flex-1"
            style={{ minWidth: MIN_BROWSER_WIDTH }}
          >
            <BrowserPane
              suspended={dragging}
              onClose={() => setBrowserPaneOpen(false)}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

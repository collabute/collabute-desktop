import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { ChatAction } from "./action-tray/types";

/**
 * Approvals live in the thread, next to the answer that proposed them. The
 * composer only carries this pointer so a pending action is never missed.
 * Mirrors collabute-landing features/dashboard/assistant/chat-pending-bar.tsx.
 */
export function ChatPendingBar({
  actions,
  className,
}: {
  actions: ChatAction[];
  className?: string;
}) {
  const first = actions[0];
  if (!first) return null;

  const isChoice = first.kind === "single_select";
  const lead =
    actions.length > 1
      ? t("{count} actions need your review", { count: actions.length })
      : isChoice
        ? t("Waiting for your choice")
        : t("Waiting for your approval");

  const review = () => {
    const card = document.getElementById(`agent-action-${first.pendingId}`);
    if (!card) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    card.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
    card.setAttribute("data-attention", "true");
    window.setTimeout(() => card.removeAttribute("data-attention"), 1400);
    card
      .querySelector<HTMLElement>("footer button:last-of-type, li button")
      ?.focus({ preventScroll: true });
  };

  return (
    <div
      data-slot="chat-pending-bar"
      className={cn(
        "mb-2 flex h-[34px] min-w-0 items-center gap-2 rounded-[10px] bg-accent/12 ps-3 pe-1 text-small leading-5",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-accent"
      />
      <span
        role="status"
        className="shrink-0 whitespace-nowrap text-foreground"
      >
        {lead}
      </span>
      {actions.length === 1 ? (
        <span
          dir="auto"
          className="hidden min-w-0 truncate text-muted-foreground sm:block"
        >
          {first.title}
        </span>
      ) : null}
      <button
        type="button"
        onClick={review}
        className="ms-auto h-[26px] shrink-0 rounded-md px-2.5 font-medium text-accent outline-none transition-colors hover:bg-accent/12 focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {t("Review")}
      </button>
    </div>
  );
}

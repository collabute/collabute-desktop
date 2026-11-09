import { useState } from "react";
import { Link01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@renderer/components/ui/popover";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { ObveeShareRequest } from "@shared/obvee-share";

type ShareState = "idle" | "working" | "copied" | "failed";

/**
 * Makes a public link to an Obvee answer or finished task and copies it.
 * Asks first: anyone with the link can read it, with no login.
 */
export function ObveeShareButton({
  request,
  className,
}: {
  request: ObveeShareRequest;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ShareState>("idle");
  const [error, setError] = useState<string | null>(null);

  async function share() {
    setState("working");
    setError(null);
    const result = await window.collabute.obvee
      .share(request)
      .catch(() => ({ ok: false as const, error: "" }));
    if (!result.ok) {
      setState("failed");
      setError(result.error || t("The link couldn't be made. Try again in a moment."));
      return;
    }
    try {
      await navigator.clipboard.writeText(result.url);
      setState("copied");
    } catch {
      setState("failed");
      setError(t("The link was made but couldn't be copied."));
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setState("idle");
          setError(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "grid size-7 cursor-pointer place-items-center rounded-lg text-chat-faint transition-[color,background-color] duration-150 ease-out hover:bg-chat-raised hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className
          )}
          aria-label={t("Share a link")}
        >
          <HugeiconsIcon icon={Link01Icon} size={15} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[280px] p-3.5">
        {state === "copied" ? (
          <p className="text-small leading-5">
            {t("Link copied. Anyone with it can read this, without signing in.")}
          </p>
        ) : (
          <>
            <p className="text-small leading-5">
              {request.kind === "answer"
                ? t("Anyone with the link can read this answer and your question, without signing in.")
                : t("Anyone with the link can read this task's result, without signing in.")}
            </p>
            {error ? (
              <p role="alert" className="mt-2 text-small leading-5 text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              size="sm"
              className="mt-3"
              disabled={state === "working"}
              onClick={() => void share()}
            >
              {state === "working" ? t("Making link…") : t("Copy link")}
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

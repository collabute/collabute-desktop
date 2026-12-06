import { useCallback, useEffect, useState } from "react";
import type { LinkSafetyConfig, LinkSafetyModalProps } from "streamdown";
import { HugeiconsIcon } from "./hugeicons";
import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Copy01Icon,
  Link01Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "./utils";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";

function ElectronLinkSafetyModal({
  url,
  isOpen,
  onClose,
}: LinkSafetyModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can fail in some Electron contexts.
    }
  }, [url]);

  const handleOpen = useCallback(() => {
    void window.collabute.shell.openExternal(url);
    onClose();
  }, [onClose, url]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/50 backdrop-blur-sm"
      data-streamdown="link-safety-modal"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      role="button"
      tabIndex={0}
      data-press="none"
    >
      <div
        className="relative mx-4 flex w-full max-w-md select-text flex-col gap-4 rounded-xl border bg-background p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="presentation"
      >
        <button
          className="absolute end-4 top-4 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={onClose}
          title={t("Close")}
          aria-label={t("Close")}
          type="button"
        >
          <HugeiconsIcon icon={Cancel01Icon} className="h-4 w-4" />
        </button>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <HugeiconsIcon icon={Link01Icon} className="h-5 w-5" />
            <span>{t("Open external link?")}</span>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("You’re about to visit an external website.")}
          </p>
        </div>

        <div
          className={cn(
            "break-all rounded-md bg-muted p-3 font-mono text-sm",
            url.length > 100 && "max-h-32 overflow-y-auto"
          )}
          dir="ltr"
        >
          {url}
        </div>

        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={() => void handleCopy()}
            type="button"
            variant="outline"
          >
            {copied ? (
              <>
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  className="h-3.5 w-3.5"
                />
                {t("Copied")}
              </>
            ) : (
              <>
                <HugeiconsIcon icon={Copy01Icon} className="h-3.5 w-3.5" />
                {t("Copy link")}
              </>
            )}
          </Button>
          <Button className="flex-1" onClick={handleOpen} type="button">
            <HugeiconsIcon icon={Link01Icon} className="h-3.5 w-3.5" />
            {t("Open link")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export const STREAMDOWN_LINK_SAFETY: LinkSafetyConfig = {
  enabled: true,
  renderModal: (props) => <ElectronLinkSafetyModal {...props} />,
};

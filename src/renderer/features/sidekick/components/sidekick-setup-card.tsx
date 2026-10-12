import { t } from "@renderer/lib/i18n";
import { useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import {
  formatCountdown,
  type StoredSidekickSetup,
} from "../lib/sidekick-state";

function CopyButton({
  value,
  label,
  onErrorChange,
}: {
  value: string;
  label: string;
  onErrorChange: (message: string | null) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void window.collabute.clipboard
      .writeText(value)
      .then(() => {
        onErrorChange(null);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() =>
        onErrorChange("Couldn't copy this value. Select it manually.")
      );
  };

  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      onClick={handleCopy}
    >
      <HugeiconsIcon icon={copied ? CheckmarkCircle01Icon : Copy01Icon} />
    </Button>
  );
}

interface SidekickSetupCardProps {
  setup: StoredSidekickSetup | null;
  isExpired: boolean;
  secondsRemaining: number | null;
  onGenerate: () => void;
  isGenerating: boolean;
  onCancelSetup: () => void;
  isCancelling: boolean;
}

/**
 * The "waiting for your text" step. The one-click deep link leads; manual
 * copy is the fallback. The code never truncates, expiry is a live countdown,
 * and the card says out loud that it updates on its own.
 */
export function SidekickSetupCard({
  setup,
  isExpired,
  secondsRemaining,
  onGenerate,
  isGenerating,
  onCancelSetup,
  isCancelling,
}: SidekickSetupCardProps) {
  const hasUsableCode = Boolean(setup) && !isExpired;
  const [actionError, setActionError] = useState<string | null>(null);

  return (
    <div className="space-y-4 rounded-[20px] border border-border bg-card p-5">
      {hasUsableCode && setup ? (
        <>
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-foreground">
              {t("One text and you're set")}
            </h4>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t(
                "Your sidekick is standing by. Send it the code below and it'll text you right back."
              )}
            </p>
          </div>

          {setup.setupUrl ? (
            <Button
              type="button"
              size="sm"
              className="w-full"
              onClick={async () => {
                if (setup.setupUrl) {
                  setActionError(null);
                  const result = await window.collabute.shell.openExternal(
                    setup.setupUrl
                  );
                  if (!result.success) {
                    setActionError(
                      t("Couldn't open Messages. Copy the code below instead.")
                    );
                  }
                }
              }}
            >
              {t("Open Messages with your code")}
            </Button>
          ) : null}

          <div className="space-y-2 rounded-lg border border-border bg-muted/15 p-3">
            <p className="text-caption font-medium uppercase tracking-wide text-muted-foreground">
              {setup.setupUrl
                ? t("Or send it yourself")
                : t("Send it from Messages")}
            </p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xl font-semibold tracking-[0.2em] text-foreground">
                {setup.code}
              </code>
              <CopyButton
                value={setup.code}
                label={t("Copy setup code")}
                onErrorChange={setActionError}
              />
            </div>
            {setup.setupPhoneNumber ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="min-w-0">
                  to{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {setup.setupPhoneNumber}
                  </span>
                </span>
                <CopyButton
                  value={setup.setupPhoneNumber}
                  label={t("Copy setup phone number")}
                  onErrorChange={setActionError}
                />
              </div>
            ) : null}
          </div>

          {actionError ? (
            <InlineNotice tone="error">{actionError}</InlineNotice>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--tone-mint)]/60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--tone-mint)]" />
              </span>
              {t("Waiting for your text — this updates on its own")}
            </span>
            {secondsRemaining !== null ? (
              <span
                className={cn(
                  "shrink-0 text-xs tabular-nums",
                  secondsRemaining < 60
                    ? "font-medium text-[var(--tone-sand)]"
                    : "text-muted-foreground"
                )}
              >
                {t("Code expires in {time}", {
                  time: formatCountdown(secondsRemaining),
                })}
              </span>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-foreground">
              {isExpired
                ? t("That code expired")
                : t("Pick up where you left off")}
            </h4>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {isExpired
                ? t("No harm done — grab a fresh one. It only takes a second.")
                : t(
                    "Your setup is still pending, but the code isn't on this device. Get a fresh one to finish."
                  )}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="w-full"
            onClick={onGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? t("Getting your code…") : t("Get a new code")}
          </Button>
        </>
      )}

      <div className="flex justify-center border-t border-border/60 pt-3">
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="text-muted-foreground hover:text-foreground"
          onClick={onCancelSetup}
          disabled={isCancelling}
        >
          {isCancelling ? t("Cancelling…") : t("Cancel setup")}
        </Button>
      </div>
    </div>
  );
}

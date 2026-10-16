import { useEffect, useId, useState, type FormEvent } from "react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { IntegrationProviderLogo } from "@renderer/features/integrations/components";
import { useReauthCaldav } from "@renderer/features/integrations/hooks/use-caldav-queries";
import {
  caldavAccountLabel,
  caldavErrorMessage,
  normalizeAppPassword,
  type CaldavFieldError,
} from "@renderer/features/integrations/lib/caldav-form";
import { caldavPresetCopy } from "@renderer/features/integrations/lib/caldav-presets";
import type { CaldavAccount } from "@shared/types";
import { CaldavPasswordField } from "./caldav-password-field";

interface CaldavReauthDialogProps {
  account: CaldavAccount | null;
  onOpenChange: (open: boolean) => void;
}

/** One field: a fresh app password for an account whose saved one stopped working. */
export function CaldavReauthDialog({
  account,
  onOpenChange,
}: CaldavReauthDialogProps) {
  const reauth = useReauthCaldav();
  const passwordId = useId();
  const helpId = useId();
  const formId = useId();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<CaldavFieldError | null>(null);
  const open = account !== null;
  const preset = account?.preset ?? "generic";
  const copy = caldavPresetCopy(preset);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setError(null);
  }, [open, account?.id]);

  const close = (next: boolean) => {
    if (!next && reauth.isPending) return;
    if (!next) setPassword("");
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!account || reauth.isPending) return;
    const normalized = normalizeAppPassword(preset, password);
    if (!normalized) {
      setError({
        field: "password",
        message: t("Paste the password to connect."),
        retryable: false,
      });
      document.getElementById(passwordId)?.focus();
      return;
    }
    setError(null);
    try {
      const result = await reauth.mutateAsync({
        accountId: account.id,
        password: normalized,
      });
      if (result.success) {
        setPassword("");
        onOpenChange(false);
        return;
      }
      const next = caldavErrorMessage(preset, result.error);
      setError(next);
      if (next.field === "password") {
        document.getElementById(passwordId)?.focus();
      }
    } catch {
      setError(caldavErrorMessage(preset, { code: "unknown" }));
    }
  };

  const fieldError = error && error.field !== "form" ? error.message : null;
  const formError = error?.field === "form" ? error.message : null;
  const helpText = fieldError ?? copy.passwordHint;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-[420px] gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-4 pt-5">
          <div className="flex items-start gap-3 pe-8">
            <IntegrationProviderLogo
              src={copy.logoSrc}
              alt=""
              className="mb-0 mt-0.5"
            />
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-[15px] font-semibold tracking-tight">
                {t("Reconnect {name}", {
                  name: account ? caldavAccountLabel(account) : copy.label,
                })}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                {preset === "icloud"
                  ? t(
                      "Apple stopped accepting the saved password. Create a new app-specific password and paste it here."
                    )
                  : t(
                      "{provider} stopped accepting the saved password. Paste a new one to keep your calendars syncing.",
                      { provider: copy.provider }
                    )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <form
          id={formId}
          onSubmit={handleSubmit}
          className="space-y-3 border-t border-border px-5 py-5"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={passwordId}
              className="text-xs font-medium text-muted-foreground"
            >
              {copy.passwordLabel}
            </label>
            <CaldavPasswordField
              id={passwordId}
              preset={preset}
              value={password}
              onChange={(value) => {
                setPassword(value);
                if (error) setError(null);
              }}
              placeholder={copy.passwordPlaceholder || undefined}
              invalid={Boolean(fieldError)}
              describedBy={helpText ? helpId : undefined}
              disabled={reauth.isPending}
              autoFocus
            />
            {helpText ? (
              <p
                id={helpId}
                role={fieldError ? "alert" : undefined}
                className={cn(
                  "text-xs leading-relaxed",
                  fieldError ? "text-destructive" : "text-muted-foreground"
                )}
              >
                {helpText}
              </p>
            ) : null}
          </div>
          {copy.helpUrl ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline"
              onClick={() =>
                copy.helpUrl &&
                void window.collabute.shell.openExternal(copy.helpUrl)
              }
            >
              {copy.helpLabel}
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className="size-3 rtl:-scale-x-100"
                aria-hidden="true"
              />
            </button>
          ) : null}
          {formError ? (
            <InlineNotice tone="error">{formError}</InlineNotice>
          ) : null}
        </form>
        <DialogFooter className="border-t border-border px-5 py-3.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => close(false)}
            disabled={reauth.isPending}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            size="sm"
            disabled={reauth.isPending}
            aria-busy={reauth.isPending}
          >
            {reauth.isPending ? (
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-e-transparent motion-reduce:animate-none"
              />
            ) : null}
            {reauth.isPending ? t("Reconnecting…") : t("Reconnect")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

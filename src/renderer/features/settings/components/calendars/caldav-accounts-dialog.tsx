import { useEffect, useState } from "react";
import { Add01Icon, Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  IntegrationManageDialog,
  IntegrationProviderLogo,
} from "@renderer/features/integrations/components";
import { useDisconnectCaldav } from "@renderer/features/integrations/hooks/use-caldav-queries";
import {
  caldavAccountLabel,
  caldavErrorMessage,
  syncingCalendarCount,
} from "@renderer/features/integrations/lib/caldav-form";
import { caldavPresetCopy } from "@renderer/features/integrations/lib/caldav-presets";
import type { CaldavAccount } from "@shared/types";
import { formatRelativeTime } from "./format-relative-time";

interface CaldavAccountsDialogProps {
  open: boolean;
  title: string;
  logoSrc: string;
  accounts: CaldavAccount[];
  onOpenChange: (open: boolean) => void;
  onManageCalendars: (account: CaldavAccount) => void;
  onReconnect: (account: CaldavAccount) => void;
  onAddAccount: () => void;
}

/** Every connected account of one kind (iCloud, or the other CalDAV hosts). */
export function CaldavAccountsDialog({
  open,
  title,
  logoSrc,
  accounts,
  onOpenChange,
  onManageCalendars,
  onReconnect,
  onAddAccount,
}: CaldavAccountsDialogProps) {
  const disconnect = useDisconnectCaldav();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmingId(null);
    setError(null);
  }, [open]);

  const handleDisconnect = async (account: CaldavAccount) => {
    setError(null);
    try {
      const result = await disconnect.mutateAsync(account.id);
      if (!result.success) {
        setError(caldavErrorMessage(account.preset, result.error).message);
        return;
      }
      setConfirmingId(null);
      if (accounts.length <= 1) onOpenChange(false);
    } catch {
      setError(t("Failed to disconnect"));
    }
  };

  return (
    <IntegrationManageDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      logo={
        <IntegrationProviderLogo
          src={logoSrc}
          alt=""
          className="mb-0 mt-0 h-8 w-8"
        />
      }
      feedback={error ? <InlineNotice tone="error">{error}</InlineNotice> : null}
    >
      <ul className="space-y-2.5">
        {accounts.map((account) => {
          const copy = caldavPresetCopy(account.preset);
          const label = caldavAccountLabel(account);
          const syncing = syncingCalendarCount(account);
          const synced = formatRelativeTime(account.lastSyncAt);
          const needsReauth = account.status === "needs_reauth";
          const confirming = confirmingId === account.id;
          const disconnecting =
            disconnect.isPending && disconnect.variables === account.id;

          return (
            <li
              key={account.id}
              className="rounded-[14px] border border-border bg-card px-3.5 py-3"
            >
              <div className="flex items-center gap-3">
                <IntegrationProviderLogo
                  src={copy.logoSrc}
                  alt={copy.label}
                  className="mb-0 mt-0 h-7 w-7 rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <p
                    dir="auto"
                    className="truncate text-[13px] font-medium text-foreground"
                  >
                    {label}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {[
                      syncing === 1
                        ? t("1 calendar syncing")
                        : t("{count} calendars syncing", {
                            count: formatNumber(syncing),
                          }),
                      synced ? t("Synced {when}", { when: synced }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>

              {needsReauth ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--tone-sand)_12%,transparent)] px-3 py-2">
                  <HugeiconsIcon
                    icon={Alert02Icon}
                    className="size-3.5 shrink-0 text-[var(--tone-sand)]"
                    aria-hidden="true"
                  />
                  <p className="min-w-0 flex-1 text-xs leading-snug text-foreground">
                    {t("{provider} stopped accepting the saved password.", {
                      provider: copy.provider,
                    })}
                  </p>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    className="shrink-0 rounded-full"
                    onClick={() => onReconnect(account)}
                  >
                    {t("Reconnect")}
                  </Button>
                </div>
              ) : account.status === "error" && account.lastError ? (
                <p className="mt-2 text-xs leading-snug text-[var(--tone-sand)]">
                  {t("Last sync had a problem. We'll keep retrying.")}
                </p>
              ) : null}

              {confirming ? (
                <div
                  role="group"
                  aria-label={t("Disconnect {name}?", { name: label })}
                  className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
                >
                  <p className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
                    {t("Events from this account stop syncing to Collabute.")}
                  </p>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setConfirmingId(null)}
                    disabled={disconnecting}
                    autoFocus
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    onClick={() => void handleDisconnect(account)}
                    disabled={disconnecting}
                    aria-busy={disconnecting}
                  >
                    {disconnecting ? t("Disconnecting…") : t("Disconnect")}
                  </Button>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-3">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => onManageCalendars(account)}
                    disabled={account.calendars.length === 0}
                  >
                    {t("Manage calendars")}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="ms-auto text-muted-foreground hover:text-destructive"
                    onClick={() => setConfirmingId(account.id)}
                  >
                    {t("Disconnect")}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-center gap-1.5 border border-dashed border-border text-muted-foreground hover:text-foreground"
        onClick={onAddAccount}
      >
        <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
        {t("Add another account")}
      </Button>
    </IntegrationManageDialog>
  );
}

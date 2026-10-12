import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowUp01Icon,
  CheckmarkCircle01Icon,
  LinerIcon,
} from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { IntegrationSettingsIconButton } from "./integration-settings-icon";
import type { IntegrationProviderCardProps } from "./types";

export function IntegrationProviderCard({
  name,
  description,
  subtitle,
  logo,
  status,
  onConnect,
  onManage,
  onReconnect,
  onSetup,
  className,
  "data-tour": dataTour,
}: IntegrationProviderCardProps) {
  const handleSettingsClick = () => {
    if (status.kind === "connected") onManage?.();
    if (status.kind === "needs_setup") onSetup?.();
    if (status.kind === "needs_reauth") onReconnect?.();
  };

  const detailLine = (() => {
    if (status.kind === "connected") return subtitle ?? description;
    if (status.kind === "needs_setup") {
      return subtitle ?? status.label ?? t("Setup required");
    }
    if (status.kind === "needs_reauth") {
      return status.label ?? t("Reconnect to restore access");
    }
    if (status.kind === "disabled") {
      return status.onUpgrade ? description : status.reason;
    }
    return description;
  })();

  const isInteractive =
    status.kind === "disconnected" ||
    status.kind === "needs_setup" ||
    status.kind === "needs_reauth" ||
    (status.kind === "disabled" && Boolean(status.onUpgrade));

  return (
    <div
      data-tour={dataTour}
      className={cn(
        "group/card flex min-h-[68px] items-center gap-3.5 rounded-[18px] border border-border bg-card px-4 py-3 transition-colors",
        isInteractive && "hover:border-foreground/20",
        className
      )}
      title={status.kind === "disabled" ? status.reason : undefined}
    >
      {logo}

      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium leading-tight text-foreground">
          {name}
        </p>
        {detailLine ? (
          <p
            title={status.kind === "needs_reauth" ? detailLine : undefined}
            className={cn(
              "mt-1 truncate text-meta leading-tight",
              status.kind === "disabled"
                ? "text-muted-foreground"
                : status.kind === "needs_setup" ||
                    status.kind === "needs_reauth"
                  ? "text-[var(--tone-sand)]"
                  : "text-muted-foreground"
            )}
          >
            {detailLine}
          </p>
        ) : null}
      </div>

      <div className="relative flex h-8 shrink-0 items-center justify-end gap-1.5">
        {status.kind === "pending" ? (
          <HugeiconsIcon
            icon={LinerIcon}
            className="animate-spin text-muted-foreground"
          />
        ) : status.kind === "connected" ? (
          <>
            <HugeiconsIcon
              icon={CheckmarkCircle01Icon}
              className="size-4 text-[var(--tone-mint)]"
            />
            <IntegrationSettingsIconButton
              onClick={handleSettingsClick}
              aria-label={t("{name} settings", { name })}
            />
          </>
        ) : status.kind === "needs_setup" ? (
          <>
            <span className="text-caption font-medium text-[var(--tone-sand)] transition-opacity group-hover/card:opacity-0 group-focus-within/card:opacity-0">
              {t("Setup")}
            </span>
            <div className="absolute inset-y-0 end-0 flex items-center gap-1.5 opacity-0 transition-opacity group-hover/card:opacity-100 group-focus-within/card:opacity-100">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onSetup?.();
                }}
                className="h-7 rounded-full text-caption"
              >
                {t("Setup")}
              </Button>
              <IntegrationSettingsIconButton
                onClick={handleSettingsClick}
                aria-label={t("{name} settings", { name })}
              />
            </div>
          </>
        ) : status.kind === "needs_reauth" ? (
          <>
            <span className="text-caption font-medium text-[var(--tone-sand)] transition-opacity group-hover/card:opacity-0 group-focus-within/card:opacity-0">
              {status.actionLabel ?? t("Reconnect")}
            </span>
            <div className="absolute inset-y-0 end-0 flex items-center gap-1.5 opacity-0 transition-opacity group-hover/card:opacity-100 group-focus-within/card:opacity-100">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onReconnect?.();
                }}
                className="h-7 rounded-full text-caption"
              >
                {status.actionLabel ?? t("Reconnect")}
              </Button>
              <IntegrationSettingsIconButton
                onClick={handleSettingsClick}
                aria-label={t("{name} settings", { name })}
              />
            </div>
          </>
        ) : status.kind === "disabled" ? (
          status.onUpgrade ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={status.onUpgrade}
              className="h-7 gap-1 rounded-full text-caption font-medium"
            >
              <HugeiconsIcon icon={ArrowUp01Icon} className="h-3 w-3" />
              {t("Upgrade")}
            </Button>
          ) : (
            <HugeiconsIcon
              icon={ArrowUp01Icon}
              className="h-4 w-4 text-muted-foreground"
            />
          )
        ) : (
          // Always visible: hover-only reveal hides the primary action from
          // keyboard and touch users.
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onConnect}
            className="h-7 rounded-full px-3 text-caption font-medium"
          >
            {t("Connect")}
          </Button>
        )}
      </div>
    </div>
  );
}

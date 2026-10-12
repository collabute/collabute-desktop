import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Delete02Icon,
  HashtagIcon,
  LinerIcon,
  LockIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { Switch } from "@renderer/components/ui/switch";
import {
  useSlackChannels,
  useSlackMonitors,
  useCreateSlackMonitor,
  useUpdateSlackMonitor,
  useDeleteSlackMonitor,
} from "@renderer/features/integrations/hooks/use-slack-queries";
import type { ChannelMonitor } from "@shared/types";

interface SlackChannelPickerProps {
  compact?: boolean;
}

export function SlackChannelPicker({ compact }: SlackChannelPickerProps) {
  const { data: channels, isLoading: channelsLoading } = useSlackChannels();
  const { data: monitors, isLoading: monitorsLoading } = useSlackMonitors();
  const createMonitor = useCreateSlackMonitor();
  const updateMonitor = useUpdateSlackMonitor();
  const deleteMonitor = useDeleteSlackMonitor();

  const [adding, setAdding] = useState(false);
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [isSavingSelection, setIsSavingSelection] = useState(false);

  const monitoredChannelIds = new Set(
    monitors?.map((monitor: ChannelMonitor) => monitor.channelId) ?? []
  );

  const channelById = new Map(
    channels?.map((channel) => [channel.id, channel]) ?? []
  );

  const unmonitoredChannels =
    channels?.filter((ch) => !monitoredChannelIds.has(ch.id)) ?? [];

  const readableUnmonitoredChannelIds = new Set(
    unmonitoredChannels
      .filter((channel) => channel.isMember)
      .map((channel) => channel.id)
  );

  const handleAddChannel = async (channelId: string, channelName: string) => {
    await createMonitor.mutateAsync({ channelId, channelName });
  };

  const handleToggle = async (monitorId: string, isActive: boolean) => {
    await updateMonitor.mutateAsync({
      id: monitorId,
      input: { isActive },
    });
  };

  const handleRemove = async (monitorId: string) => {
    await deleteMonitor.mutateAsync(monitorId);
  };

  const handleToggleSelection = (channelId: string) => {
    if (!readableUnmonitoredChannelIds.has(channelId)) {
      return;
    }

    setSelectedChannelIds((current) =>
      current.includes(channelId)
        ? current.filter((id) => id !== channelId)
        : [...current, channelId]
    );
  };

  const handleDoneAdding = async () => {
    if (selectedChannelIds.length === 0) {
      setAdding(false);
      return;
    }

    setIsSavingSelection(true);

    try {
      const channelsToAdd = unmonitoredChannels.filter(
        (channel) => channel.isMember && selectedChannelIds.includes(channel.id)
      );

      for (const channel of channelsToAdd) {
        await handleAddChannel(channel.id, channel.name);
      }

      setSelectedChannelIds([]);
      setAdding(false);
    } finally {
      setIsSavingSelection(false);
    }
  };

  if (channelsLoading || monitorsLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="h-4 w-4 animate-spin" />
        {t("Loading channels...")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Monitored channels */}
      {monitors && monitors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("Monitored channels")}
          </span>
          {monitors.map((monitor: ChannelMonitor) => {
            const channel = channelById.get(monitor.channelId);
            const isReadable = channel?.isMember ?? true;

            return (
              <div
                key={monitor.id}
                className={cn(
                  "flex items-center justify-between px-3 py-2 rounded-md border border-border bg-muted/30",
                  !isReadable &&
                    "border-[var(--tone-sand)]/40 bg-[var(--tone-sand)]/10"
                )}
              >
                <div className="flex items-center gap-2">
                  <HugeiconsIcon
                    icon={channel?.isPrivate ? LockIcon : HashtagIcon}
                    className="h-3.5 w-3.5 text-muted-foreground"
                  />
                  <span className="text-sm">
                    {monitor.channelName ?? monitor.channelId}
                  </span>
                  {monitor.filterKeywords &&
                    monitor.filterKeywords.length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {t("({count} keywords)", {
                          count: monitor.filterKeywords.length,
                        })}
                      </span>
                    )}
                  {!isReadable && (
                    <span className="text-xs text-[var(--tone-sand)]">
                      {t("Invite bot first")}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={monitor.isActive}
                    onCheckedChange={(checked) => {
                      void handleToggle(monitor.id, checked);
                    }}
                    disabled={
                      !isReadable ||
                      updateMonitor.isPending ||
                      deleteMonitor.isPending
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      void handleRemove(monitor.id);
                    }}
                    disabled={
                      updateMonitor.isPending || deleteMonitor.isPending
                    }
                    aria-label={`Remove ${monitor.channelName ?? monitor.channelId}`}
                    title={t("Remove channel")}
                  >
                    <HugeiconsIcon
                      icon={Delete02Icon}
                      className="h-3.5 w-3.5"
                    />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add channel selector */}
      {adding ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("Select channels to monitor")}
          </span>
          <div className="max-h-48 overflow-y-auto rounded-md border border-border">
            {unmonitoredChannels.length > 0 ? (
              unmonitoredChannels.map((channel) => {
                const isReadable = channel.isMember;

                return (
                  <label
                    key={channel.id}
                    htmlFor={`slack-channel-${channel.id}`}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-sm text-start transition-colors hover:bg-muted/50",
                      selectedChannelIds.includes(channel.id) && "bg-muted/50",
                      isSavingSelection && "cursor-not-allowed opacity-70",
                      !isReadable &&
                        "cursor-not-allowed text-muted-foreground opacity-70 hover:bg-transparent"
                    )}
                  >
                    <input
                      id={`slack-channel-${channel.id}`}
                      type="checkbox"
                      checked={selectedChannelIds.includes(channel.id)}
                      onChange={() => handleToggleSelection(channel.id)}
                      disabled={isSavingSelection || !isReadable}
                      className="h-4 w-4 rounded border-input bg-background accent-accent"
                    />
                    <span className="flex flex-1 items-center gap-2">
                      <span className="min-w-0 truncate">{channel.name}</span>
                      {channel.isPrivate ? (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          private
                        </span>
                      ) : null}
                      {!isReadable ? (
                        <span className="ms-auto shrink-0 text-xs text-[var(--tone-sand)]">
                          {t("Invite bot first")}
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })
            ) : (
              <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                {t("All available channels are monitored")}
              </div>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void handleDoneAdding();
            }}
            className="self-start"
            disabled={isSavingSelection}
          >
            {isSavingSelection
              ? t("Saving…")
              : selectedChannelIds.length === 1
                ? t("Add 1 channel")
                : selectedChannelIds.length > 1
                  ? t("Add {count} channels", {
                      count: selectedChannelIds.length,
                    })
                  : t("Apply")}
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedChannelIds([]);
            setAdding(true);
          }}
          className={compact ? "self-start" : ""}
        >
          {t("Add channels")}
        </Button>
      )}

      {/* Guidance text */}
      <p className="text-xs text-muted-foreground">
        {t("The bot must be a member of a channel before it can be monitored.")}
      </p>
    </div>
  );
}

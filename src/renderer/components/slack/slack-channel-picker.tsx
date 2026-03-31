import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Delete02Icon,
  HashtagIcon,
  LinerIcon,
  LockIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import {
  useSlackChannels,
  useSlackMonitors,
  useCreateSlackMonitor,
  useUpdateSlackMonitor,
  useDeleteSlackMonitor,
} from "../../hooks/use-slack-queries";
import type { ChannelMonitor } from "../../../shared/types";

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
      const channelsToAdd = unmonitoredChannels.filter((channel) =>
        selectedChannelIds.includes(channel.id)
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
        Loading channels...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Monitored channels */}
      {monitors && monitors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Monitored channels
          </span>
          {monitors.map((monitor: ChannelMonitor) => (
            <div
              key={monitor.id}
              className="flex items-center justify-between px-3 py-2 rounded-md border border-border bg-muted/30"
            >
              <div className="flex items-center gap-2">
                <HugeiconsIcon
                  icon={
                    channelById.get(monitor.channelId)?.isPrivate
                      ? LockIcon
                      : HashtagIcon
                  }
                  className="h-3.5 w-3.5 text-muted-foreground"
                />
                <span className="text-sm">
                  {monitor.channelName ?? monitor.channelId}
                </span>
                {monitor.filterKeywords &&
                  monitor.filterKeywords.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      ({monitor.filterKeywords.length} keywords)
                    </span>
                  )}
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={monitor.isActive}
                  onCheckedChange={(checked) => {
                    void handleToggle(monitor.id, checked);
                  }}
                  disabled={updateMonitor.isPending || deleteMonitor.isPending}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    void handleRemove(monitor.id);
                  }}
                  disabled={updateMonitor.isPending || deleteMonitor.isPending}
                  aria-label={`Remove ${monitor.channelName ?? monitor.channelId}`}
                  title="Remove channel"
                >
                  <HugeiconsIcon icon={Delete02Icon} className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add channel selector */}
      {adding ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Select channels to monitor
          </span>
          <div className="max-h-48 overflow-y-auto rounded-md border border-border">
            {unmonitoredChannels.length > 0 ? (
              unmonitoredChannels.map((channel) => (
                <label
                  key={channel.id}
                  htmlFor={`slack-channel-${channel.id}`}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-sm text-left transition-colors hover:bg-muted/50",
                    selectedChannelIds.includes(channel.id) && "bg-muted/50",
                    isSavingSelection && "cursor-not-allowed opacity-70"
                  )}
                >
                  <input
                    id={`slack-channel-${channel.id}`}
                    type="checkbox"
                    checked={selectedChannelIds.includes(channel.id)}
                    onChange={() => handleToggleSelection(channel.id)}
                    disabled={isSavingSelection}
                    className="h-4 w-4 rounded border-input bg-background accent-accent"
                  />
                  <span className="flex items-center gap-2">
                    <span>{channel.name}</span>
                    {channel.isPrivate ? (
                      <span className="text-xs text-muted-foreground">
                        (private)
                      </span>
                    ) : null}
                  </span>
                </label>
              ))
            ) : (
              <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                All available channels are monitored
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
              ? "Saving..."
              : selectedChannelIds.length > 0
                ? `Add ${selectedChannelIds.length} channel${
                    selectedChannelIds.length === 1 ? "" : "s"
                  }`
                : "Apply"}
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
          Add channels
        </Button>
      )}

      {/* Guidance text */}
      <p className="text-xs text-muted-foreground">
        The bot must be added to private channels manually before they can be
        monitored.
      </p>
    </div>
  );
}

import { useState } from "react";
import {
  HashIcon,
  LockIcon,
  SpinnerIcon,
  TrashIcon,
} from "@phosphor-icons/react";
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

  const monitoredChannelIds = new Set(
    monitors?.map((monitor: ChannelMonitor) => monitor.channelId) ?? []
  );

  const unmonitoredChannels = channels?.filter(
    (ch) => !monitoredChannelIds.has(ch.id)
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

  if (channelsLoading || monitorsLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
        <SpinnerIcon className="h-4 w-4 animate-spin" />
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
                <HashIcon
                  weight="fill"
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
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    void handleRemove(monitor.id);
                  }}
                >
                  <TrashIcon weight="fill" className="h-3.5 w-3.5" />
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
            {unmonitoredChannels && unmonitoredChannels.length > 0 ? (
              unmonitoredChannels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted/50 transition-colors text-left"
                  onClick={() => {
                    void handleAddChannel(channel.id, channel.name);
                  }}
                  disabled={createMonitor.isPending}
                >
                  {channel.isPrivate ? (
                    <LockIcon
                      weight="fill"
                      className="h-3.5 w-3.5 text-muted-foreground"
                    />
                  ) : (
                    <HashIcon
                      weight="fill"
                      className="h-3.5 w-3.5 text-muted-foreground"
                    />
                  )}
                  {channel.name}
                </button>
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
            onClick={() => setAdding(false)}
            className="self-start"
          >
            Done
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAdding(true)}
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

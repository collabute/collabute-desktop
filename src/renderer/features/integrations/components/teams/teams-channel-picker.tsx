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
  useTeamsTeams,
  useTeamsChannels,
  useTeamsMonitors,
  useCreateTeamsMonitor,
  useUpdateTeamsMonitor,
  useDeleteTeamsMonitor,
} from "@renderer/features/integrations/hooks/use-teams-queries";
import type { TeamsChannelMonitor } from "@shared/types";

interface TeamsChannelPickerProps {
  compact?: boolean;
}

export function TeamsChannelPicker({ compact }: TeamsChannelPickerProps) {
  const { data: teams, isLoading: teamsLoading } = useTeamsTeams();
  const { data: monitors, isLoading: monitorsLoading } = useTeamsMonitors();
  const createMonitor = useCreateTeamsMonitor();
  const updateMonitor = useUpdateTeamsMonitor();
  const deleteMonitor = useDeleteTeamsMonitor();

  const [adding, setAdding] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [isSavingSelection, setIsSavingSelection] = useState(false);

  const { data: teamChannels, isLoading: channelsLoading } = useTeamsChannels(
    selectedTeamId ?? undefined
  );

  const monitoredChannelIds = new Set(
    monitors?.map((monitor: TeamsChannelMonitor) => monitor.channelId) ?? []
  );

  const unmonitoredChannels =
    teamChannels?.filter((ch) => !monitoredChannelIds.has(ch.id)) ?? [];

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
    if (selectedChannelIds.length === 0 || !selectedTeamId) {
      setAdding(false);
      setSelectedTeamId(null);
      return;
    }

    setIsSavingSelection(true);

    try {
      const teamName = teams?.find((team) => team.id === selectedTeamId)?.name;
      const channelsToAdd = unmonitoredChannels.filter((channel) =>
        selectedChannelIds.includes(channel.id)
      );

      for (const channel of channelsToAdd) {
        await createMonitor.mutateAsync({
          teamId: selectedTeamId,
          teamName,
          channelId: channel.id,
          channelName: channel.name,
        });
      }

      setSelectedChannelIds([]);
      setSelectedTeamId(null);
      setAdding(false);
    } finally {
      setIsSavingSelection(false);
    }
  };

  if (teamsLoading || monitorsLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="h-4 w-4 animate-spin" />
        {t("Loading teams...")}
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
          {monitors.map((monitor: TeamsChannelMonitor) => (
            <div
              key={monitor.id}
              className="flex items-center justify-between px-3 py-2 rounded-md border border-border bg-muted/30"
            >
              <div className="flex items-center gap-2 min-w-0">
                <HugeiconsIcon
                  icon={HashtagIcon}
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                />
                <span className="text-sm truncate">
                  {monitor.channelName ?? monitor.channelId}
                </span>
                {monitor.teamName && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {monitor.teamName}
                  </span>
                )}
                {monitor.filterKeywords &&
                  monitor.filterKeywords.length > 0 && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t("({count} keywords)", {
                        count: monitor.filterKeywords.length,
                      })}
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
                  title={t("Remove channel")}
                >
                  <HugeiconsIcon icon={Delete02Icon} className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add channel selector: team first, then channels */}
      {adding ? (
        <div className="flex flex-col gap-1.5">
          {!selectedTeamId ? (
            <>
              <span className="text-xs font-medium text-muted-foreground">
                {t("Select a team")}
              </span>
              <div className="max-h-48 overflow-y-auto rounded-md border border-border">
                {teams && teams.length > 0 ? (
                  teams.map((team) => (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => {
                        setSelectedChannelIds([]);
                        setSelectedTeamId(team.id);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-start transition-colors hover:bg-muted/50"
                    >
                      <span className="min-w-0 truncate">{team.name}</span>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                    {t(
                      "No teams found. Make sure the Collabute app is installed in at least one team."
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <span className="text-xs font-medium text-muted-foreground">
                {t("Select channels to monitor")}
              </span>
              {channelsLoading ? (
                <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                  <HugeiconsIcon
                    icon={LinerIcon}
                    className="h-4 w-4 animate-spin"
                  />
                  {t("Loading channels...")}
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto rounded-md border border-border">
                  {unmonitoredChannels.length > 0 ? (
                    unmonitoredChannels.map((channel) => {
                      const installable = channel.appInstalled;

                      return (
                        <label
                          key={channel.id}
                          htmlFor={`teams-channel-${channel.id}`}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-sm text-start transition-colors hover:bg-muted/50",
                            selectedChannelIds.includes(channel.id) &&
                              "bg-muted/50",
                            isSavingSelection && "cursor-not-allowed opacity-70"
                          )}
                        >
                          <input
                            id={`teams-channel-${channel.id}`}
                            type="checkbox"
                            checked={selectedChannelIds.includes(channel.id)}
                            onChange={() => handleToggleSelection(channel.id)}
                            disabled={isSavingSelection}
                            className="h-4 w-4 rounded border-input bg-background accent-accent"
                          />
                          <span className="flex flex-1 items-center gap-2">
                            <HugeiconsIcon
                              icon={
                                channel.channelType === "private"
                                  ? LockIcon
                                  : HashtagIcon
                              }
                              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            />
                            <span className="min-w-0 truncate">
                              {channel.name}
                            </span>
                            {channel.channelType !== "standard" ? (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {channel.channelType}
                              </span>
                            ) : null}
                            {!installable ? (
                              <span className="ms-auto shrink-0 text-xs text-[var(--tone-sand)]">
                                {t("Install app in team first")}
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
              )}
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedChannelIds([]);
                    setSelectedTeamId(null);
                  }}
                  disabled={isSavingSelection}
                >
                  {t("Back")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void handleDoneAdding();
                  }}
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
            </>
          )}
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedChannelIds([]);
            setSelectedTeamId(null);
            setAdding(true);
          }}
          className={compact ? "self-start" : ""}
        >
          {t("Add channels")}
        </Button>
      )}

      {/* Guidance text */}
      <p className="text-xs text-muted-foreground">
        {t(
          "The Collabute app must be installed in a team before its channels can be monitored."
        )}
      </p>
    </div>
  );
}

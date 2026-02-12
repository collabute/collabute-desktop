import { useState, useEffect } from "react";
import {
  CheckIcon,
  SpinnerIcon,
  ChatIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import {
  useSlackStatus,
  useConnectSlack,
  slackKeys,
} from "../../hooks/use-slack-queries";
import { useQueryClient } from "@tanstack/react-query";
import { SlackChannelPicker } from "../slack/slack-channel-picker";
import { toast } from "../../lib/toast";
import { useMyPermissions } from "../../hooks/use-org-settings";

interface SlackSetupStepProps {
  onComplete: () => void;
  onSkip: () => void;
}

export function SlackSetupStep({ onComplete, onSkip }: SlackSetupStepProps) {
  const { data: slackStatus, isLoading } = useSlackStatus();
  const queryClient = useQueryClient();
  const connectSlack = useConnectSlack();
  const [showChannels, setShowChannels] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const { data: permissions } = useMyPermissions();
  const canConnectOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";

  const isConnected = slackStatus?.connected ?? false;

  // After connecting, show channel picker (moved to useEffect to fix React warning)
  useEffect(() => {
    if (isConnected && !showChannels) {
      setShowChannels(true);
      // Refetch to ensure we have latest data
      queryClient.refetchQueries({ queryKey: slackKeys.status() });
    }
  }, [isConnected, showChannels, queryClient]);

  const handleConnect = () => {
    setIsConnecting(true);
    connectSlack.mutate(undefined, {
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Failed to connect Slack"),
    });
    setTimeout(() => setIsConnecting(false), 2500);
  };

  return (
    <div className="flex flex-col gap-6 max-w-md mx-auto w-full">
      <div className="mb-2">
        <h2 className="text-xl font-semibold text-foreground mb-1">
          Connect Slack
        </h2>
        <p className="text-sm text-muted-foreground">
          Collabute monitors your Slack channels to suggest tasks and surface
          important decisions from conversations.
        </p>
      </div>

      <Card className="border-border">
        <CardContent className="p-4">
          <div className="flex items-center gap-4 mb-4">
            <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center shadow-sm">
              <img
                src="/slack-logo.png"
                alt="Slack"
                className="h-6 w-6 object-contain"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Slack Workspace</span>
              <span className="text-xs text-muted-foreground">
                {isConnected
                  ? `Connected to ${slackStatus?.workspaceName}`
                  : "Not connected"}
              </span>
            </div>
            {isConnected && (
              <CheckIcon />
            )}
          </div>

          {!isConnected &&
            (canConnectOrgIntegrations ? (
              <Button
                onClick={handleConnect}
                disabled={isConnecting || isLoading}
                className="w-full"
              >
                {isConnecting || isLoading ? (
                  <>
                    <SpinnerIcon className="animate-spin mr-2" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <ChatIcon className="h-4 w-4 mr-2" />
                    Connect Slack
                  </>
                )}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ask your admin to connect Slack for your organization.
              </p>
            ))}

          {showChannels && (
            <div className="mt-4 pt-4 border-t border-border">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Choose channels to monitor{" "}
                <span className="text-muted-foreground/60">(optional)</span>
              </label>
              <p className="text-xs text-muted-foreground mb-3">
                Collabute will watch these channels for tasks, decisions, and
                action items. You can skip this and set it up later.
              </p>
              <SlackChannelPicker />
            </div>
          )}
        </CardContent>
      </Card>

      {/* What Collabute does with Slack data */}
      <div className="flex flex-col gap-2 text-xs text-muted-foreground">
        <p className="font-medium text-foreground text-xs">
          What Collabute does with your Slack data:
        </p>
        <ul className="list-disc pl-4 space-y-1">
          <li>Monitors selected channels for task-related messages</li>
          <li>Suggests actions based on conversation context</li>
          <li>Provides an AI assistant in Slack DMs</li>
          <li>Never stores full message history</li>
        </ul>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between pt-2">
        <Button variant="ghost" size="sm" onClick={onSkip}>
          Skip for now
        </Button>
        <Button onClick={onComplete}>
          Continue
          <ArrowRightIcon  className="h-4 w-4 ml-1.5" />
        </Button>
      </div>
    </div>
  );
}

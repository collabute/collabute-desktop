import { useState } from "react";
import { Check, Loader2, MessageSquare, ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import {
  useSlackStatus,
  useConnectSlack,
} from "../../hooks/use-slack-queries";
import { SlackChannelPicker } from "../slack/slack-channel-picker";

interface SlackSetupStepProps {
  onComplete: () => void;
  onSkip: () => void;
}

export function SlackSetupStep({ onComplete, onSkip }: SlackSetupStepProps) {
  const { data: slackStatus, isLoading } = useSlackStatus();
  const connectSlack = useConnectSlack();
  const [showChannels, setShowChannels] = useState(false);

  const isConnected = slackStatus?.connected ?? false;

  // After connecting, show channel picker
  if (isConnected && !showChannels) {
    setShowChannels(true);
  }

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
            {isConnected && <Check className="h-5 w-5 text-primary ml-auto" />}
          </div>

          {!isConnected && (
            <Button
              onClick={() => connectSlack.mutate()}
              disabled={connectSlack.isPending || isLoading}
              className="w-full"
            >
              {connectSlack.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Connecting...
                </>
              ) : (
                <>
                  <MessageSquare className="h-4 w-4 mr-2" />
                  Connect Slack
                </>
              )}
            </Button>
          )}

          {showChannels && (
            <div className="mt-4 pt-4 border-t border-border">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">
                Choose channels to monitor
              </label>
              <p className="text-xs text-muted-foreground mb-3">
                Collabute will watch these channels for tasks, decisions, and
                action items.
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
        <Button onClick={onComplete} disabled={!isConnected}>
          Continue
          <ArrowRight className="h-4 w-4 ml-1.5" />
        </Button>
      </div>
    </div>
  );
}

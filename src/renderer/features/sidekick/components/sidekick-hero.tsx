import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import type { ImessageAgentStatus } from "@shared/types";
import {
  SidekickConversationPreview,
  SidekickLogo,
} from "./message-bubble-preview";

function formatRelativeTimestamp(timestamp: string | null): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
}

/**
 * The pre-setup pitch: what the sidekick actually texts you, shown as a
 * conversation — plus the one thing to do next. No settings in sight.
 */
export function SidekickPitch({
  onSetUp,
  isSettingUp,
}: {
  onSetUp: () => void;
  isSettingUp: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <SidekickLogo />
          <h4 className="text-base font-semibold text-foreground">
            Meet your sidekick
          </h4>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          It preps you before meetings, chases follow-ups, and recaps what you
          missed — over iMessage, so it's with you wherever your phone is.
        </p>
      </div>

      <SidekickConversationPreview />

      <div className="space-y-3">
        <Button
          type="button"
          size="sm"
          onClick={onSetUp}
          disabled={isSettingUp}
        >
          {isSettingUp ? "Getting your code…" : "Set it up — takes 2 minutes"}
        </Button>
        <p className="text-xs text-muted-foreground">
          It texts only you, from a single number. Quiet hours keep your
          evenings to yourself.
        </p>
      </div>
    </div>
  );
}

interface SidekickStatusHeroProps {
  status: ImessageAgentStatus;
  justConnected: boolean;
}

/** The connected-state hero: who it texts, when it was last seen. */
export function SidekickStatusHero({
  status,
  justConnected,
}: SidekickStatusHeroProps) {
  const reachedAt = status.phoneNumber ?? status.deviceName;
  const lastSeen = formatRelativeTimestamp(status.lastSeenAt);

  if (justConnected) {
    return (
      <div className="flex items-start gap-3 rounded-[20px] border border-[var(--tone-mint)]/30 bg-[var(--tone-mint)]/10 p-4 motion-safe:animate-fade-in">
        <HugeiconsIcon
          icon={CheckmarkCircle01Icon}
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tone-mint)]"
        />
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold text-foreground">
            Your sidekick just texted you back 🎉
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Check Messages and say hi. From here on it has you covered before,
            during, and after meetings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-[20px] border border-border bg-card p-4">
      <SidekickLogo />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="relative inline-flex h-2 w-2 shrink-0 rounded-full bg-[var(--tone-mint)]" />
          Your sidekick is on the job
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {reachedAt ? `Texting you at ${reachedAt}` : "Connected over iMessage"}
          {lastSeen ? ` · Last seen ${lastSeen}` : ""}
        </p>
      </div>
    </div>
  );
}

/** Error state: plain words, one recovery action. */
export function SidekickNeedsAttention({
  status,
  onReconnect,
  isReconnecting,
}: {
  status: ImessageAgentStatus;
  onReconnect: () => void;
  isReconnecting: boolean;
}) {
  return (
    <div
      className={cn(
        "space-y-3 rounded-[20px] border border-[var(--tone-sand)]/40 bg-[var(--tone-sand)]/10 p-4"
      )}
    >
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="relative inline-flex h-2 w-2 shrink-0 rounded-full bg-[var(--tone-sand)]" />
          Your sidekick hit a snag
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {status.error ??
            "It lost its connection to iMessage. Reconnect with a fresh code and you're back."}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onReconnect}
        disabled={isReconnecting}
      >
        {isReconnecting ? "Getting your code…" : "Reconnect"}
      </Button>
    </div>
  );
}

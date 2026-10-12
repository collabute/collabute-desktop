import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { IntegrationProviderLogo } from "@renderer/features/integrations/components";
import { SIDEKICK_PITCH_MESSAGES } from "../lib/sidekick-state";

export function SidekickLogo({ className }: { className?: string }) {
  return (
    <IntegrationProviderLogo
      src="/imessage-logo.png"
      alt={t("Sidekick over iMessage")}
      className={className}
    />
  );
}

/**
 * An incoming iMessage-style bubble — gray, left-aligned, with the
 * characteristic tight corner. Used for the pitch conversation and the
 * live voice preview so people see real texts, not feature descriptions.
 */
export function MessageBubble({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-fit max-w-[320px] rounded-2xl rounded-es-[6px] bg-muted px-3.5 py-2 text-small leading-relaxed text-foreground",
        className
      )}
    >
      {children}
    </div>
  );
}

/** The three-moment pitch: prep, nudge, recap — each as a real sample text. */
export function SidekickConversationPreview() {
  return (
    <div className="space-y-4">
      {SIDEKICK_PITCH_MESSAGES.map((message, index) => (
        <div
          key={message.moment}
          className="space-y-1.5 motion-safe:animate-fade-in"
          style={{ animationDelay: `${index * 120}ms` }}
        >
          <p className="text-caption font-medium uppercase tracking-wide text-muted-foreground">
            {message.moment}
          </p>
          <MessageBubble>{message.text}</MessageBubble>
        </div>
      ))}
    </div>
  );
}

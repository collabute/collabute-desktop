import {
  BrainIcon,
  ChatCircleIcon,
  FileTextIcon,
} from "@renderer/lib/hugeicons";
import type { ProactiveCard } from "@shared/types";

export function getSourceType(card: ProactiveCard): string {
  return card.sourceTypes[0] ?? card.sources[0]?.type ?? "memory";
}

export function SourceIcon({
  card,
  className,
}: {
  card: ProactiveCard;
  className?: string;
}) {
  const iconClassName = className ?? "h-5 w-5";

  switch (getSourceType(card)) {
    case "calendar":
    case "meeting":
      return (
        <img
          src="/google-calendar-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "slack":
      return (
        <img
          src="/slack-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "linear":
      return (
        <>
          <img
            src="/linear-icon.png"
            alt=""
            className={`${iconClassName} object-contain dark:hidden`}
          />
          <img
            src="/linear-dark.webp"
            alt=""
            className={`${iconClassName} hidden object-contain dark:block`}
          />
        </>
      );
    case "jira":
      return (
        <img
          src="/jira-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "mcp":
      return (
        <img
          src="/logo.png"
          alt=""
          className={`${iconClassName} rounded-full object-contain`}
        />
      );
    case "chat":
      return (
        <ChatCircleIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
    case "memory":
      return (
        <BrainIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
    default:
      return (
        <FileTextIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
  }
}

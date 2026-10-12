import type { ReactNode } from "react";
import {
  AlertCircleIcon,
  Cancel01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  CHAT_STATE_PILL,
  ChatCard,
  ChatCardBody,
  ChatCardFooter,
  ChatCardHeader,
  ChatCardNotice,
  ChatCardTitle,
  ServiceLogo,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";

/** Who the card acts on: drives the logo, verb and target in the header. */
export interface ActionHeaderInfo {
  provider?: string | null;
  icon?: IconSvgElement;
  verb: string;
  target?: string;
}

export type ActionOutcomeState =
  | "executing"
  | "succeeded"
  | "failed"
  | "cancelled";

const OUTCOME_CARD_STATE = {
  executing: "running",
  succeeded: "done",
  failed: "failed",
  cancelled: "cancelled",
} as const;

export function ActionCardHeader({
  header,
  status,
}: {
  header: ActionHeaderInfo;
  status?: ReactNode;
}) {
  return (
    <ChatCardHeader
      logo={<ServiceLogo provider={header.provider} icon={header.icon} />}
      verb={header.verb}
      target={header.target}
      status={status}
    />
  );
}

/** The single status line a card shows once it leaves "needs approval". */
export function ActionOutcomeLine({
  state,
  message,
  detail,
}: {
  state: ActionOutcomeState;
  message: string;
  detail?: ReactNode;
}) {
  const running = state === "executing";
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy={running ? true : undefined}
      data-confirmation-state={state}
      className="flex min-w-0 items-start gap-2 text-small leading-5"
    >
      {running ? (
        <span
          aria-hidden="true"
          className="mt-[3px] inline-block size-3.5 shrink-0 rounded-full border-[1.6px] border-chat-border-strong border-t-muted-foreground motion-safe:animate-spin motion-reduce:animate-none"
        />
      ) : (
        <HugeiconsIcon
          icon={
            state === "succeeded"
              ? Tick02Icon
              : state === "failed"
                ? AlertCircleIcon
                : Cancel01Icon
          }
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0",
            state === "succeeded" && "text-success",
            state === "failed" && "text-destructive",
            state === "cancelled" && "text-chat-faint"
          )}
        />
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span
          className={
            running || state === "cancelled"
              ? "text-muted-foreground"
              : "text-foreground"
          }
        >
          {message}
        </span>
        {detail ? (
          <span className="block text-xs text-chat-faint">{detail}</span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * A card after the user has acted on it: same shell as the approval, with the
 * outcome in place of the buttons.
 */
export function ActionStateCard({
  header,
  state,
  title,
  message,
  detail,
  children,
  actions,
}: {
  header: ActionHeaderInfo;
  state: ActionOutcomeState;
  title?: ReactNode;
  message: string;
  detail?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const cardState = OUTCOME_CARD_STATE[state];
  const pill = CHAT_STATE_PILL[cardState];
  const outcome = (
    <ActionOutcomeLine state={state} message={message} detail={detail} />
  );
  return (
    <ChatCard
      state={cardState}
      className={cn(
        "motion-reduce:transition-none",
        state === "failed" && "border-destructive/30"
      )}
    >
      <ActionCardHeader
        header={header}
        status={
          pill ? <StatusPill tone={pill.tone}>{pill.label}</StatusPill> : null
        }
      />
      {title || children || state === "failed" ? (
        <ChatCardBody>
          {title ? <ChatCardTitle dir="auto">{title}</ChatCardTitle> : null}
          {children}
          {state === "failed" ? (
            <ChatCardNotice tone="danger" className="[&>svg]:hidden">
              {outcome}
            </ChatCardNotice>
          ) : null}
        </ChatCardBody>
      ) : (
        <div className="h-2.5" />
      )}
      {state !== "failed" || actions ? (
        <ChatCardFooter hint={state === "failed" ? null : outcome}>
          {actions}
        </ChatCardFooter>
      ) : null}
    </ChatCard>
  );
}

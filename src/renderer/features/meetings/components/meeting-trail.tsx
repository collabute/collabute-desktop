import { t } from "@renderer/lib/i18n";
import { useMemo, useState } from "react";
import {
  Calendar03Icon,
  Chat01Icon,
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestIcon,
  Link01Icon,
  Mic02Icon,
  QuoteUpIcon,
  SourceCodeIcon,
  TaskDaily02Icon,
  Ticket01Icon,
} from "@hugeicons/core-free-icons";
import type {
  MeetingTrailOrigin,
  MeetingTrailResponse,
  MeetingTrailThread,
} from "@shared/types";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  integrationLogoSrc,
  integrationLogoTile,
} from "@renderer/features/chat/components/integration-logos";
import {
  stepNode,
  threadNodes,
  threadSummary,
  type TrailIcon,
  type TrailNode,
  type TrailTone,
} from "@renderer/features/meetings/lib/meeting-trail-presenter";

interface MeetingTrailProps {
  trail: MeetingTrailResponse;
  /** ISO start of the meeting, so steps can read "+12 min" from the moment. */
  meetingStartAt?: string | null;
  /** Jump to the moment in the transcript. */
  onViewMoment?: (origin: MeetingTrailOrigin) => void;
  /** Open a ticket's task detail in the app. */
  onViewTask?: (taskId: string) => void;
  className?: string;
}

const ICONS: Record<TrailIcon, IconSvgElement> = {
  decision: QuoteUpIcon,
  follow_up: TaskDaily02Icon,
  action: Mic02Icon,
  ticket: Ticket01Icon,
  message: Chat01Icon,
  link: Link01Icon,
  schedule: Calendar03Icon,
  agent: SourceCodeIcon,
  pr_open: GitPullRequestIcon,
  pr_merged: GitMergeIcon,
  pr_closed: GitPullRequestClosedIcon,
};

const TONE_TEXT: Record<TrailTone, string> = {
  lavender: "text-lavender",
  mint: "text-[var(--tone-mint)]",
  muted: "text-muted-foreground",
  rose: "text-[var(--tone-rose)]",
};

const TONE_RING: Record<TrailTone, string> = {
  lavender: "border-lavender/45",
  mint: "border-[var(--tone-mint)]/70",
  muted: "border-border",
  rose: "border-[var(--tone-rose)]/60",
};

/**
 * The meeting trail: one moment from the meeting followed to everything that
 * came of it, ticket to merged pull request. The furthest-along thread is
 * open; the rest sit underneath, one line each.
 */
export function MeetingTrail({
  trail,
  meetingStartAt,
  onViewMoment,
  onViewTask,
  className,
}: MeetingTrailProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    trail.threads.find((thread) => thread.id === selectedId) ??
    trail.threads[0];
  const others = trail.threads.filter((thread) => thread !== selected);
  const nodes = useMemo(
    () => (selected ? threadNodes(selected, meetingStartAt) : []),
    [selected, meetingStartAt]
  );

  return (
    <section
      aria-label={t("Meeting trail")}
      className={cn(
        "rounded-[22px] border border-border bg-card px-5 pb-5 pt-5",
        className
      )}
    >
      <h2 className="text-eyebrow mb-5">{t("Trail")}</h2>

      {selected ? (
        <ol className="relative space-y-5">
          {nodes.map((node, index) => (
            <TrailNodeRow
              key={node.key}
              node={node}
              isLast={index === nodes.length - 1}
              onActivate={
                index === 0 && onViewMoment
                  ? () => onViewMoment(selected.origin)
                  : node.taskId && onViewTask
                    ? () => onViewTask(node.taskId as string)
                    : node.href
                      ? () =>
                          void window.collabute.shell.openExternal(
                            node.href as string
                          )
                      : undefined
              }
              activateLabel={
                index === 0
                  ? t("Show this moment in the transcript")
                  : node.taskId && onViewTask
                    ? t("Open task")
                    : node.href
                      ? "Open"
                      : undefined
              }
            />
          ))}
        </ol>
      ) : null}

      {others.length > 0 ? (
        <div className={cn(selected && "mt-6 border-t border-border pt-4")}>
          <h3 className="text-eyebrow mb-2">{t("Also from this meeting")}</h3>
          <ul className="-mx-2 space-y-0.5">
            {others.map((thread) => (
              <li key={thread.id}>
                <OtherThreadButton
                  thread={thread}
                  onSelect={() => setSelectedId(thread.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {trail.meetingSteps.length > 0 ? (
        <div
          className={cn(
            (selected || others.length > 0) &&
              "mt-5 border-t border-border pt-4"
          )}
        >
          <h3 className="text-eyebrow mb-2">{t("Sent about the meeting")}</h3>
          <ul className="space-y-2">
            {trail.meetingSteps.map((step, index) => {
              const node = stepNode(step, index);
              return (
                <li
                  key={node.key}
                  className="flex items-center gap-2.5 text-small"
                >
                  <NodeMark node={node} size="sm" />
                  {node.href ? (
                    <button
                      type="button"
                      onClick={() =>
                        void window.collabute.shell.openExternal(
                          node.href as string
                        )
                      }
                      className="min-w-0 truncate text-start text-foreground underline-offset-4 hover:underline"
                    >
                      {node.title}
                    </button>
                  ) : (
                    <span className="min-w-0 truncate text-foreground">
                      {node.title}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {!trail.decisionsAvailable ? (
        <p className="mt-4 text-caption leading-relaxed text-muted-foreground">
          {t(
            "Decisions from memory couldn't load just now, so some moments may be missing."
          )}
        </p>
      ) : null}
    </section>
  );
}

function TrailNodeRow({
  node,
  isLast,
  onActivate,
  activateLabel,
}: {
  node: TrailNode;
  isLast: boolean;
  onActivate?: () => void;
  activateLabel?: string;
}) {
  const body = (
    <>
      <p className="flex items-baseline gap-1.5 text-caption leading-none">
        <span
          className={cn(
            "font-semibold uppercase tracking-[0.14em]",
            TONE_TEXT[node.tone]
          )}
        >
          {node.label}
        </span>
        {node.when ? (
          <span className="font-mono uppercase text-muted-foreground">
            · {node.when}
          </span>
        ) : null}
      </p>
      {node.quote ? (
        <p className="font-display mt-2 line-clamp-3 text-[15px] italic leading-snug text-foreground">
          “{node.quote}”
        </p>
      ) : (
        <p className="mt-1.5 text-[14px] leading-snug text-foreground">
          {node.title}
        </p>
      )}
      {node.meta ? (
        <p
          className={cn(
            "font-mono mt-1 truncate text-meta",
            node.tone === "mint" ? TONE_TEXT.mint : "text-muted-foreground"
          )}
        >
          {node.meta}
        </p>
      ) : null}
    </>
  );

  return (
    <li className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-3">
      {!isLast ? (
        <span
          aria-hidden="true"
          className="absolute bottom-[-20px] start-[13.5px] top-8 w-px bg-border"
        />
      ) : null}
      <NodeMark node={node} />
      {onActivate ? (
        <button
          type="button"
          onClick={onActivate}
          aria-label={
            activateLabel ? `${activateLabel}: ${node.title}` : undefined
          }
          className="-mx-2 -my-1 min-w-0 rounded-xl px-2 py-1 text-start transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {body}
        </button>
      ) : (
        <div className="min-w-0">{body}</div>
      )}
    </li>
  );
}

function NodeMark({
  node,
  size = "md",
}: {
  node: TrailNode;
  size?: "md" | "sm";
}) {
  const logo = integrationLogoSrc(node.logo);
  const tile = integrationLogoTile(node.logo);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full border bg-card",
        size === "md" ? "size-7" : "size-5",
        TONE_RING[node.tone],
        TONE_TEXT[node.tone]
      )}
    >
      {node.live ? (
        <span className="absolute inset-[-3px] rounded-full border border-lavender/40 motion-safe:animate-ping" />
      ) : null}
      {logo ? (
        <span
          className={cn(
            "grid place-items-center overflow-hidden rounded-[5px]",
            size === "md" ? "size-3.5" : "size-3",
            tile === "light" && "bg-white",
            tile === "linear" && "bg-[#5e6ad2]"
          )}
        >
          <img
            src={logo}
            alt=""
            className={cn(
              "object-contain",
              tile ? "size-2.5" : "size-full",
              tile === "linear" && "brightness-0 invert"
            )}
          />
        </span>
      ) : (
        <HugeiconsIcon icon={ICONS[node.icon]} size={size === "md" ? 14 : 11} />
      )}
    </span>
  );
}

function OtherThreadButton({
  thread,
  onSelect,
}: {
  thread: MeetingTrailThread;
  onSelect: () => void;
}) {
  const last = thread.steps[thread.steps.length - 1];
  const tone = last ? stepNode(last, 0).tone : "muted";
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full min-w-0 items-start gap-2.5 rounded-xl px-2 py-1.5 text-start transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-[7px] size-1.5 shrink-0 rounded-full",
          tone === "mint"
            ? "bg-[var(--tone-mint)]"
            : tone === "rose"
              ? "bg-[var(--tone-rose)]"
              : "bg-lavender"
        )}
      />
      <span className="min-w-0">
        <span className="block truncate text-small text-foreground">
          {thread.origin.title}
        </span>
        <span className="font-mono block truncate text-caption text-muted-foreground">
          {threadSummary(thread)}
        </span>
      </span>
    </button>
  );
}

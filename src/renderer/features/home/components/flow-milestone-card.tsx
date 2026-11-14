import { useEffect, useState } from "react";
import { Award01Icon, Cancel01Icon, FireIcon, Share03Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, getIntlLocale, isRtl, t } from "@renderer/lib/i18n";
import { renderShareCard } from "@renderer/features/dictation/lib/flow-share-card";
import { useReferralGift } from "@renderer/features/settings/hooks/use-referral-queries";
import { SPEAKING_WORDS_PER_MINUTE, TYPING_WORDS_PER_MINUTE } from "@shared/dictation-stats";
import { referralMessage } from "@shared/flow-milestones";
import { useFlowMilestone, type FlowMilestoneNudge } from "../hooks/use-flow-milestone";

function timeSaved(words: number): string {
  const minutes = Math.round(Math.max(0, words / TYPING_WORDS_PER_MINUTE - words / SPEAKING_WORDS_PER_MINUTE));
  if (minutes < 60) return t("{count} min", { count: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 100 || rest === 0) return t("{hours} h", { hours });
  return t("{hours} h {minutes} min", { hours, minutes: rest });
}

/**
 * The referral line at 2,000 words. It refetches the referral state first and
 * says "unlocked" only when the gateway has granted the user's own gift, the
 * same gift the card below shows; otherwise it says how inviting works.
 */
function useReferralLine(needed: boolean): string | null {
  const { data, refetch } = useReferralGift();
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    void refetch().finally(() => {
      if (active) setFresh(true);
    });
    return () => {
      active = false;
    };
  }, [needed, refetch]);
  const message = referralMessage(data, fresh);
  if (message === "wait") return null;
  if (message === "invite") {
    return t("Invite a friend. When they dictate 2,000 words, you both get a month of Pro.");
  }
  const friendName = data?.gifts.find((gift) => gift.role === "referred")?.friendName;
  return friendName
    ? t("Your invite reward is unlocked: you and {name} both get a month of Pro.", { name: friendName })
    : t("Your invite reward is unlocked: you and your friend both get a month of Pro.");
}

function ShareButton({ nudge }: { nudge: FlowMilestoneNudge }) {
  const [status, setStatus] = useState<"idle" | "busy" | "copied" | "failed">("idle");
  const share = async () => {
    setStatus("busy");
    try {
      const png = await renderShareCard({
        rtl: isRtl(),
        title:
          nudge.milestone.kind === "words"
            ? t("{count} words with Flow dictation", { count: formatNumber(nudge.milestone.value) })
            : t("Day {count} of my Flow dictation streak", { count: formatNumber(nudge.milestone.value) }),
        stats: [
          { label: t("Total words"), value: formatNumber(nudge.totalWords) },
          { label: t("Day streak"), value: formatNumber(nudge.streak) },
        ],
        footer: t("Talk, and it types. collabute.ai"),
      });
      const done = await window.collabute.flow.shareCard(png, "copy");
      setStatus(done ? "copied" : "idle");
    } catch {
      setStatus("failed");
    }
  };
  return (
    <>
      <span className="pe-1 text-caption text-muted-foreground" aria-live="polite">
        {status === "copied" ? t("Image copied") : status === "failed" ? t("Couldn't make the image") : ""}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("Copy share image")}
        title={t("Copy share image")}
        disabled={status === "busy"}
        onClick={() => void share()}
      >
        <HugeiconsIcon icon={Share03Icon} size={14} />
      </Button>
    </>
  );
}

/** The last seven days, today last, with the days the streak covers filled in. */
function StreakWeek({ streak, dictatedToday }: { streak: number; dictatedToday: boolean }) {
  const today = new Date();
  const weekday = new Intl.DateTimeFormat(getIntlLocale(), { weekday: "narrow" });
  const lastActive = dictatedToday ? 6 : 5;
  return (
    <ol aria-hidden="true" className="mt-2.5 flex gap-1.5">
      {Array.from({ length: 7 }, (_, index) => {
        const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index));
        const done = index <= lastActive && index > lastActive - streak;
        const pending = index === 6 && !done;
        return (
          <li key={index} className="flex flex-col items-center gap-1 text-[10.5px] leading-none text-muted-foreground">
            <span
              className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border ${
                done
                  ? "border-lavender bg-lavender text-accent-foreground"
                  : pending
                    ? "border-[1.5px] border-dashed border-lavender"
                    : "border-border"
              }`}
            >
              {done ? <HugeiconsIcon icon={FireIcon} size={12} /> : null}
            </span>
            {weekday.format(date)}
          </li>
        );
      })}
    </ol>
  );
}

function MilestoneCard({
  nudge,
  onDismiss,
  onOpenReferrals,
  className,
}: {
  nudge: FlowMilestoneNudge;
  onDismiss: () => void;
  onOpenReferrals?: () => void;
  className?: string;
}) {
  const { milestone } = nudge;
  const referralLine = useReferralLine(milestone.referralUnlocked);
  const actions = (
    <div className="flex shrink-0 items-center gap-0.5">
      <ShareButton nudge={nudge} />
      <Button variant="ghost" size="icon-sm" aria-label={t("Close")} title={t("Close")} onClick={onDismiss}>
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </Button>
    </div>
  );
  const frame = `flex items-start gap-3.5 rounded-[18px] border border-border bg-card px-[18px] py-4 ${className ?? ""}`;

  if (milestone.kind === "streak") {
    return (
      <section aria-label={t("A milestone")} className={frame}>
        <div className="flex min-w-[72px] shrink-0 flex-col items-center justify-center self-stretch border-e border-border pe-4">
          <span className="text-[34px] font-semibold leading-none tracking-[-0.02em] tabular-nums">
            {formatNumber(nudge.streak)}
          </span>
          <span className="mt-1.5 text-[11px] text-muted-foreground">{t("Day streak")}</span>
        </div>
        <div className="min-w-0 flex-1 ps-0.5">
          <h2 className="text-[14.5px] font-medium leading-6">
            {nudge.dictatedToday ? t("Keep it going tomorrow") : t("Dictate today to keep it going")}
          </h2>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
            {t("You've dictated with Flow every day. One more day makes it {count}.", {
              count: formatNumber(nudge.streak + 1),
            })}
          </p>
          <StreakWeek streak={nudge.streak} dictatedToday={nudge.dictatedToday} />
        </div>
        {actions}
      </section>
    );
  }

  return (
    <section aria-label={t("A milestone")} className={frame}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
        <HugeiconsIcon icon={Award01Icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[14.5px] font-medium leading-6">
          {t("{count} words with Flow", { count: formatNumber(milestone.value) })}
        </h2>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
          {t("That's about {time} you didn't spend typing.", { time: timeSaved(nudge.totalWords) })}
        </p>
        {milestone.referralUnlocked && referralLine ? (
          <p className="mt-1 text-[13px] leading-5 text-foreground">{referralLine}</p>
        ) : null}
        {milestone.referralUnlocked && onOpenReferrals ? (
          <Button
            className="mt-2.5"
            size="sm"
            variant="secondary"
            onClick={() => {
              onDismiss();
              onOpenReferrals();
            }}
          >
            {t("Invite friends")}
          </Button>
        ) : null}
      </div>
      {actions}
    </section>
  );
}

/**
 * Home: a short note when the user reaches a Flow word count or streak, once
 * each. At 2,000 words (the referral unlock) it points to Refer & earn.
 */
export function FlowMilestoneCard({
  userId,
  onOpenReferrals,
  className,
}: {
  userId: string | null;
  onOpenReferrals?: () => void;
  className?: string;
}) {
  const { nudge, dismiss } = useFlowMilestone(userId);
  if (!nudge) return null;
  return <MilestoneCard nudge={nudge} onDismiss={dismiss} onOpenReferrals={onOpenReferrals} className={className} />;
}

import { useEffect, useState } from "react";
import { Award01Icon, Cancel01Icon, Copy01Icon, FireIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, isRtl, t } from "@renderer/lib/i18n";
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

function title({ milestone }: FlowMilestoneNudge): string {
  return milestone.kind === "words"
    ? t("{count} words with Flow", { count: formatNumber(milestone.value) })
    : t("Day {count} of your streak", { count: formatNumber(milestone.value) });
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
      <span className="text-caption text-muted-foreground" aria-live="polite">
        {status === "copied" ? t("Image copied") : status === "failed" ? t("Couldn't make the image") : ""}
      </span>
      <Button size="sm" variant="ghost" disabled={status === "busy"} onClick={() => void share()}>
        <HugeiconsIcon icon={Copy01Icon} size={14} />
        {t("Share")}
      </Button>
    </>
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
  const body =
    milestone.kind === "words"
      ? t("That's about {time} you didn't spend typing.", { time: timeSaved(nudge.totalWords) })
      : nudge.dictatedToday
        ? t("You've dictated with Flow every day. Dictate tomorrow to keep it going.")
        : t("You've dictated with Flow every day. Dictate today to keep it going.");

  return (
    <section
      aria-label={t("A milestone")}
      className={`flex items-start gap-3.5 rounded-[18px] border border-border bg-card px-[18px] py-4 ${className ?? ""}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
        <HugeiconsIcon icon={milestone.kind === "words" ? Award01Icon : FireIcon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[14.5px] font-medium leading-6">{title(nudge)}</h2>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{body}</p>
        {milestone.referralUnlocked && referralLine ? (
          <p className="mt-1 text-[13px] leading-5 text-foreground">{referralLine}</p>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {milestone.referralUnlocked && onOpenReferrals ? (
            <Button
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
          <ShareButton nudge={nudge} />
        </div>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={t("Close")} title={t("Close")} onClick={onDismiss}>
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </Button>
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

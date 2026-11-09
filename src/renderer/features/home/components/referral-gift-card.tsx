import { GiftIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, t } from "@renderer/lib/i18n";
import {
  useMarkReferralGiftSeen,
  useReferralGift,
} from "@renderer/features/settings/hooks/use-referral-queries";
import type { ReferralGift } from "@shared/types";

function giftTitle(gift: ReferralGift): string {
  if (gift.role === "referred") return t("You unlocked a free month of Pro");
  return gift.friendName
    ? t("{name} unlocked a free month of Pro for you", { name: gift.friendName })
    : t("Your friend unlocked a free month of Pro for you");
}

function giftBody(gift: ReferralGift): string {
  if (gift.role === "referred") {
    return gift.friendName
      ? t("You dictated your first 2,000 words, so you and {name} both get a month of Pro.", {
          name: gift.friendName,
        })
      : t("You dictated your first 2,000 words, so you get a month of Pro.");
  }
  return gift.friendName
    ? t("{name} dictated their first 2,000 words with Flow, so you both get a month of Pro.", {
        name: gift.friendName,
      })
    : t("Your friend dictated their first 2,000 words with Flow, so you both get a month of Pro.");
}

/**
 * Home: a referral gift once it lands (each person sees theirs once), or, for
 * someone who joined with a friend's link, how many words are left to unlock it.
 */
export function ReferralGiftCard({ className }: { className?: string }) {
  const { data } = useReferralGift();
  const markSeen = useMarkReferralGiftSeen();
  const gift = data?.gifts[0];
  const progress = data?.progress;

  if (gift) {
    return (
      <section
        aria-label={t("A gift")}
        className={`flex items-start gap-3.5 rounded-[18px] border border-border bg-card px-[18px] py-4 ${className ?? ""}`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/70 text-foreground">
          <HugeiconsIcon icon={GiftIcon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[14.5px] font-medium leading-6">{giftTitle(gift)}</h2>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{giftBody(gift)}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={markSeen.isPending}
          onClick={() => markSeen.mutate(gift.id)}
        >
          {t("Got it")}
        </Button>
      </section>
    );
  }

  if (!progress || progress.wordsTotal >= progress.goal) return null;
  const left = progress.goal - progress.wordsTotal;
  const percent = Math.round((progress.wordsTotal / progress.goal) * 100);

  return (
    <section
      aria-label={t("A gift")}
      className={`flex items-center gap-3.5 rounded-[18px] border border-border bg-card px-[18px] py-4 ${className ?? ""}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/70 text-muted-foreground">
        <HugeiconsIcon icon={GiftIcon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] leading-5">
          {progress.friendName
            ? t("Dictate {count} more words and you and {name} both get a month of Pro.", {
                count: formatNumber(left),
                name: progress.friendName,
              })
            : t("Dictate {count} more words and you and your friend both get a month of Pro.", {
                count: formatNumber(left),
              })}
        </p>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.goal}
          aria-valuenow={progress.wordsTotal}
        >
          <div className="h-full rounded-full bg-foreground/70" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </section>
  );
}

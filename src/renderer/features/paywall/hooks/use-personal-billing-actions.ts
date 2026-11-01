import { useCallback, useState } from "react";
import { deepLinkUrl } from "@shared/deep-link";
import type { PersonalBillingTier } from "@shared/types";
import {
  useCreateCheckout,
  useCreateCreditsCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { t } from "@renderer/lib/i18n";

export interface PersonalBillingFeedback {
  tone: "success" | "error";
  message: string;
}

/**
 * Checkout, Obvee credits and the billing portal for personal_v2 plans.
 * Each opens its Stripe page in the external browser, like the rest of the
 * app; the billing/success deep link brings the user back.
 */
export function usePersonalBillingActions() {
  const createCheckout = useCreateCheckout();
  const createCreditsCheckout = useCreateCreditsCheckout();
  const createPortal = useCreatePortal();
  const [feedback, setFeedback] = useState<PersonalBillingFeedback | null>(
    null
  );

  const open = useCallback(
    async (request: () => Promise<{ url: string }>, fallback: string) => {
      setFeedback(null);
      try {
        const { url } = await request();
        if (url) await window.collabute.shell.openExternal(url);
        return true;
      } catch (error) {
        setFeedback({
          tone: "error",
          message: userFacingBillingError(error, fallback),
        });
        return false;
      }
    },
    []
  );

  const checkout = useCallback(
    (targetTier: PersonalBillingTier, options: { trial?: boolean } = {}) =>
      open(
        () =>
          createCheckout.mutateAsync({
            targetTier,
            ...(options.trial ? { trial: true } : {}),
          }),
        t("We couldn't open checkout. Try again.")
      ),
    [createCheckout, open]
  );

  const buyCredits = useCallback(
    (packs: number) =>
      open(
        () => createCreditsCheckout.mutateAsync({ packs }),
        t("We couldn't open checkout. Try again.")
      ),
    [createCreditsCheckout, open]
  );

  const openPortal = useCallback(
    (targetTier?: PersonalBillingTier) =>
      open(
        () =>
          createPortal.mutateAsync({
            returnUrl: deepLinkUrl("billing/success"),
            ...(targetTier ? { targetTier } : {}),
          }),
        t("We couldn't open billing. Try again.")
      ),
    [createPortal, open]
  );

  return {
    checkout,
    buyCredits,
    openPortal,
    feedback,
    setFeedback,
    isBusy:
      createCheckout.isPending ||
      createCreditsCheckout.isPending ||
      createPortal.isPending,
  };
}

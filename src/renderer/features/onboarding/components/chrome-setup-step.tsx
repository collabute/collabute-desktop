import { AnimatePresence, motion } from "framer-motion";
import { t } from "@renderer/lib/i18n";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  FLOW_CHROME_EVENTS,
  ONBOARDING_EVENTS,
} from "@renderer/lib/analytics/events";
import {
  FlowChromeConnectButton,
  FlowChromeConnectError,
  useFlowChromeConnect,
  useFlowChromeStatus,
  useTrackFlowChromePromptShown,
} from "@renderer/features/flow-chrome";
import { OnboardingHeadline } from "./onboarding-shell";
import { TEXT_SWAP } from "../lib/motion";

const PRIMARY_BUTTON_CLASS =
  "inline-flex h-11 items-center rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-[opacity,scale] duration-150 ease-out hover:opacity-90 active:scale-[0.97]";

/**
 * Setup step after the profile: Connect Chrome installs Flow in Chrome from
 * the Chrome Web Store and pairs it. Skip always works; Settings and the
 * sidebar offer it again later.
 */
export function ChromeSetupStep({ onContinue }: { onContinue: () => void }) {
  const { state } = useFlowChromeStatus();
  const connection = useFlowChromeConnect("onboarding", state);
  const connected = state === "connected";
  useTrackFlowChromePromptShown("onboarding", true);

  const handleContinue = () => {
    trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, { step: "chrome", connected });
    onContinue();
  };

  const handleSkip = () => {
    trackEvent(FLOW_CHROME_EVENTS.SKIPPED, { surface: "onboarding", state });
    trackEvent(ONBOARDING_EVENTS.SKIPPED_STEP, { step: "chrome" });
    onContinue();
  };

  return (
    <div>
      <OnboardingHeadline
        arrive={false}
        title={t("Bring Flow to Chrome.")}
        turn={t("Where you're signed in.")}
        lede={t(
          "Flow can do things on websites in your own Chrome, where you're already signed in."
        )}
      />

      <div className="mt-9 flex flex-wrap items-center gap-4">
        {connected ? (
          <>
            <button
              type="button"
              onClick={handleContinue}
              className={PRIMARY_BUTTON_CLASS}
            >
              {t("Continue")}
            </button>
            <FlowChromeConnectButton state={state} connection={connection} />
          </>
        ) : (
          <>
            <FlowChromeConnectButton
              state={state}
              connection={connection}
              appearance="primary"
            />
            <button
              type="button"
              onClick={handleSkip}
              className="text-[13px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("Skip for now")}
            </button>
          </>
        )}
      </div>

      <div aria-live="polite" className="mt-4 min-h-5 max-w-sm">
        <AnimatePresence mode="popLayout" initial={false}>
          {connection.connecting && !connected ? (
            <motion.p
              key="connecting"
              {...TEXT_SWAP}
              className="text-[12.5px] leading-5 text-muted-foreground"
            >
              {t("Add Flow to Chrome, then press Let Flow work on websites.")}
            </motion.p>
          ) : connection.error && !connected ? (
            <motion.div key="error" {...TEXT_SWAP}>
              <FlowChromeConnectError error={connection.error} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

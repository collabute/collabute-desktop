import { t } from "@renderer/lib/i18n";
import {
  FlowChromeConnectButton,
  FlowChromeConnectError,
  useFlowChromeConnect,
  useFlowChromeStatus,
  useTrackFlowChromePromptShown,
} from "@renderer/features/flow-chrome";
import { SettingsRow } from "./settings-ui";

/**
 * Flow in Chrome: Flow works in the user's own Chrome, where they're already
 * signed in. Connect installs (from the Chrome Web Store) and pairs it. When
 * the status can't be read the row still shows, offering Connect.
 */
export function FlowChromeSetting() {
  const { state, loaded } = useFlowChromeStatus();
  const connection = useFlowChromeConnect("settings", state);
  useTrackFlowChromePromptShown("settings", loaded && state !== "connected");

  const description = connection.connecting
    ? t("Add Flow to Chrome, then press Let Flow work on websites.")
    : state === "connected"
      ? t(
          "Flow works on websites in your Chrome, where you're already signed in."
        )
      : state === "chrome-closed"
        ? t("Connected. Flow works here while Chrome is open.")
        : t("Let Flow do things on the websites you use, in your own Chrome.");

  return (
    <SettingsRow
      title={t("Flow in Chrome")}
      description={description}
      control={
        <FlowChromeConnectButton state={state} connection={connection} />
      }
    >
      <FlowChromeConnectError error={connection.error} className="mt-2" />
    </SettingsRow>
  );
}

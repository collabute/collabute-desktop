import { defineTranslations } from "@shared/i18n/translate";
import partBilling from "./settings-part-billing";
import partCore from "./settings-part-core";
import partIntegrations from "./settings-part-integrations";
import partTeam from "./settings-part-team";
import partTools from "./settings-part-tools";

export default defineTranslations({
  ...partCore,
  ...partIntegrations,
  ...partTeam,
  ...partBilling,
  ...partTools,
});

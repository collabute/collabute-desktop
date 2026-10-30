import { t } from "@renderer/lib/i18n";
import { useEffect, useRef, useState } from "react";
import type {
  NotificationCategory,
  NotificationDeliveryMode,
  UpdateNotificationPreferencesInput,
} from "@shared/types";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_OPTIONS,
  getNotificationCategoryOptions,
  getNotificationDeliveryOptions,
  normalizeNotificationPreferences,
  toNotificationPreferencesInput,
} from "@renderer/features/settings/lib/notification-preferences";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@renderer/features/settings/hooks/use-notification-preferences";
import { useSettingsAutosave } from "@renderer/features/settings/hooks/use-settings-autosave";
import { AutosaveError } from "./autosave-error";
import { SettingsChoice, SettingsRow, SettingsSection } from "./settings-ui";

type NotificationDraft = Record<NotificationCategory, NotificationDeliveryMode>;

function toDraft(
  preferences = DEFAULT_NOTIFICATION_PREFERENCES
): NotificationDraft {
  return Object.fromEntries(
    [
      ...DEFAULT_NOTIFICATION_PREFERENCES.preferences,
      ...normalizeNotificationPreferences(preferences).preferences,
    ].map((preference) => [preference.category, preference.deliveryMode])
  ) as NotificationDraft;
}

export function NotificationsSettings() {
  const { data, isLoading, isError, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [draft, setDraft] = useState<NotificationDraft>(() => toDraft());
  const initializedRef = useRef(false);
  const categoryOptions = data
    ? getNotificationCategoryOptions(data)
    : NOTIFICATION_CATEGORY_OPTIONS;
  const autosave = useSettingsAutosave<UpdateNotificationPreferencesInput>(
    (input) => updatePreferences.mutateAsync(input),
    { fallbackError: t("Failed to save notification preferences") }
  );

  useEffect(() => {
    if (data && !initializedRef.current) {
      initializedRef.current = true;
      setDraft(toDraft(data));
    }
  }, [data]);

  const setDeliveryMode = (
    category: NotificationCategory,
    deliveryMode: NotificationDeliveryMode
  ) => {
    if (!data || draft[category] === deliveryMode) return;
    const next = { ...draft, [category]: deliveryMode };
    setDraft(next);
    // Send only what the server listed: an older gateway rejects the whole
    // save if it sees a category it doesn't know.
    autosave.saveNow(toNotificationPreferencesInput(data, next));
  };

  return (
    <div className="space-y-10">
      <AutosaveError message={autosave.error} onRetry={autosave.retry} />

      {isError ? (
        <InlineNotice tone="error">
          {error instanceof Error
            ? error.message
            : t("Unable to load notification preferences.")}
        </InlineNotice>
      ) : null}

      <SettingsSection
        label={t("Delivery")}
        description={t(
          "Right away, gathered into a digest, or not at all. Applies to your inbox and digests."
        )}
      >
        {categoryOptions.map((category) => (
          <SettingsRow
            key={category.id}
            title={category.label}
            description={category.description}
            control={
              <SettingsChoice
                options={getNotificationDeliveryOptions(category.id)}
                value={draft[category.id]}
                onChange={(mode) => setDeliveryMode(category.id, mode)}
                ariaLabel={`${category.label} delivery`}
                disabled={isLoading || !data}
              />
            }
          />
        ))}
      </SettingsSection>
    </div>
  );
}

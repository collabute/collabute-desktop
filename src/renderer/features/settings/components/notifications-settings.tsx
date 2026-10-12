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
  NOTIFICATION_DELIVERY_OPTIONS,
  normalizeNotificationPreferences,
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
  const normalized = normalizeNotificationPreferences(preferences);
  return Object.fromEntries(
    normalized.preferences.map((preference) => [
      preference.category,
      preference.deliveryMode,
    ])
  ) as NotificationDraft;
}

function toInput(draft: NotificationDraft): UpdateNotificationPreferencesInput {
  return {
    preferences: NOTIFICATION_CATEGORY_OPTIONS.map((option) => ({
      category: option.id,
      deliveryMode: draft[option.id],
    })),
  };
}

export function NotificationsSettings() {
  const { data, isLoading, isError, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [draft, setDraft] = useState<NotificationDraft>(() => toDraft());
  const initializedRef = useRef(false);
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
    if (draft[category] === deliveryMode) return;
    const next = { ...draft, [category]: deliveryMode };
    setDraft(next);
    autosave.saveNow(toInput(next));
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
        {NOTIFICATION_CATEGORY_OPTIONS.map((category) => (
          <SettingsRow
            key={category.id}
            title={category.label}
            description={category.description}
            control={
              <SettingsChoice
                options={NOTIFICATION_DELIVERY_OPTIONS}
                value={draft[category.id]}
                onChange={(mode) => setDeliveryMode(category.id, mode)}
                ariaLabel={`${category.label} delivery`}
                disabled={isLoading}
              />
            }
          />
        ))}
      </SettingsSection>
    </div>
  );
}

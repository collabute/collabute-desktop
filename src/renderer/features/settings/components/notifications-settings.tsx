import { useEffect, useRef, useState } from "react";
import type {
  NotificationCategory,
  NotificationDeliveryMode,
  UpdateNotificationPreferencesInput,
} from "@shared/types";
import { Card, CardContent } from "@renderer/components/ui/card";
import { cn } from "@renderer/lib/utils";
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
    { fallbackError: "Failed to save notification preferences" }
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
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-label">Notifications</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Control how smart notifications appear across inbox and digests.
        </p>
      </div>

      <AutosaveError message={autosave.error} onRetry={autosave.retry} />

      {isError && (
        <Card className="border-destructive/30 bg-destructive/5 py-0">
          <CardContent className="p-4 text-xs text-destructive">
            {error instanceof Error
              ? error.message
              : "Unable to load notification preferences."}
          </CardContent>
        </Card>
      )}

      <Card className="border-border py-0">
        <CardContent className="divide-y divide-border p-0">
          {NOTIFICATION_CATEGORY_OPTIONS.map((category) => (
            <div
              key={category.id}
              className="grid gap-3 px-4 py-4 sm:grid-cols-[1fr_300px] sm:items-center"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">
                  {category.label}
                </div>
                <div className="mt-0.5 text-xs leading-snug text-muted-foreground">
                  {category.description}
                </div>
              </div>
              <div
                className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/40 p-1"
                role="radiogroup"
                aria-label={`${category.label} delivery`}
              >
                {NOTIFICATION_DELIVERY_OPTIONS.map((option) => {
                  const active = draft[category.id] === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={option.description}
                      disabled={isLoading}
                      onClick={() => setDeliveryMode(category.id, option.id)}
                      className={cn(
                        "h-8 rounded-lg px-2 text-xs font-medium transition-all",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        active
                          ? "bg-foreground text-background shadow-sm"
                          : "text-muted-foreground hover:bg-background/70 hover:text-foreground"
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

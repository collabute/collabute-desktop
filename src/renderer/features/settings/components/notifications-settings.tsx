import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  NotificationCategory,
  NotificationDeliveryMode,
} from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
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

function hasChanges(
  left: NotificationDraft,
  right: NotificationDraft
): boolean {
  return NOTIFICATION_CATEGORY_OPTIONS.some(
    (option) => left[option.id] !== right[option.id]
  );
}

export function NotificationsSettings() {
  const { data, isLoading, isError, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const saved = useMemo(() => toDraft(data), [data]);
  const [draft, setDraft] = useState<NotificationDraft>(() => toDraft());
  const [saveState, setSaveState] = useState<"idle" | "saved">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (data) {
      setDraft(toDraft(data));
    }
  }, [data]);

  useEffect(
    () => () => {
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
    },
    []
  );

  const changed = hasChanges(draft, saved);

  const setDeliveryMode = (
    category: NotificationCategory,
    deliveryMode: NotificationDeliveryMode
  ) => {
    setSaveState("idle");
    setSaveError(null);
    setDraft((current) => ({ ...current, [category]: deliveryMode }));
  };

  const handleSave = async () => {
    setSaveError(null);
    try {
      await updatePreferences.mutateAsync({
        preferences: NOTIFICATION_CATEGORY_OPTIONS.map((option) => ({
          category: option.id,
          deliveryMode: draft[option.id],
        })),
      });
      setSaveState("saved");
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(
        () => setSaveState("idle"),
        1600
      );
    } catch (saveError) {
      setSaveState("idle");
      setSaveError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save notification preferences"
      );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-label">Notifications</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Control how smart notifications appear across inbox and digests.
          </p>
        </div>
        <Button
          onClick={handleSave}
          disabled={
            isLoading ||
            updatePreferences.isPending ||
            saveState === "saved" ||
            !changed
          }
          className={cn(
            "min-w-[112px] gap-1.5",
            saveState === "saved" &&
              "border-success bg-success text-success-foreground disabled:opacity-100"
          )}
        >
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            weight="regular"
            className="h-4 w-4"
          />
          {updatePreferences.isPending
            ? "Saving..."
            : saveState === "saved"
              ? "Saved"
              : "Save changes"}
        </Button>
      </div>

      {saveError ? <InlineNotice tone="error">{saveError}</InlineNotice> : null}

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
                      disabled={isLoading || updatePreferences.isPending}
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

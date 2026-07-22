import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Building01Icon,
  CheckmarkCircle01Icon,
  FloppyDiskIcon,
  Refresh01Icon,
  RootCircleIcon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Input } from "@renderer/components/ui/input";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Switch } from "@renderer/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  useActivityLog,
  useMyPermissions,
  useOrgSettings,
  useUpdateOrgSettings,
} from "@renderer/features/settings/hooks/use-org-settings";
import { OrgPermission, type OrgSettings } from "@shared/types";
import { PermissionNotice } from "./permission-notice";
import { cn } from "@renderer/lib/utils";

const TIMEZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatActorName(actorName: string | null, actorEmail: string | null) {
  if (actorName) return actorName;
  if (actorEmail) return actorEmail;
  return "System";
}

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *    0ms   page contents fade in, y 8 → 0
 *  150ms   (no stagger — settings is compact; single entrance)
 * ───────────────────────────────────────────────────────── */

const SPRING = {
  saveButton: { type: "spring" as const, stiffness: 400, damping: 25 },
  pageEntrance: { type: "spring" as const, stiffness: 300, damping: 30 },
};

function OrganizationSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-6 w-48 bg-muted rounded" />
        <div className="h-8 w-28 bg-muted rounded" />
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-24 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4 space-y-4">
          <div className="space-y-2">
            <div className="h-3 w-20 bg-muted rounded" />
            <div className="h-9 w-full bg-muted rounded" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-16 bg-muted rounded" />
            <div className="h-9 w-full bg-muted rounded" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-16 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4 space-y-6">
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 bg-muted rounded" />
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-[75%] bg-muted rounded" />
            </div>
            <div className="h-6 w-11 bg-muted rounded shrink-0" />
          </div>
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 bg-muted rounded" />
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-4/5 bg-muted rounded" />
            </div>
            <div className="h-6 w-11 bg-muted rounded shrink-0" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-muted rounded" />
          <div className="h-4 w-24 bg-muted rounded" />
        </div>
        <div className="border border-border rounded-lg p-4">
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col gap-1 py-3">
                <div className="flex justify-between">
                  <div className="h-3 w-24 bg-muted rounded" />
                  <div className="h-3 w-20 bg-muted rounded" />
                </div>
                <div className="h-3 w-32 bg-muted rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrganizationSettings() {
  const shouldReduceMotion = useReducedMotion();
  const { data: settings, isLoading: settingsLoading } = useOrgSettings();
  const updateSettings = useUpdateOrgSettings();
  const { data: permissions } = useMyPermissions();

  const canUpdateOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const canUpdatePolicies =
    permissions?.permissions?.includes(OrgPermission.POLICY_UPDATE) ?? false;
  const canViewActivity =
    permissions?.permissions?.includes(OrgPermission.ACTIVITY_VIEW) ?? false;
  const isAdmin =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canEditOrg = canUpdateOrg || isAdmin;
  const canEditPolicies = canUpdatePolicies || isAdmin;

  const [draft, setDraft] = useState<OrgSettings | null>(null);
  const [activityLimit, setActivityLimit] = useState(20);
  const { data: activityLog = [], isLoading: activityLoading } = useActivityLog(
    {
      limit: activityLimit,
    }
  );

  useEffect(() => {
    if (settings) {
      setDraft(settings);
    }
  }, [settings]);

  const isDirty = useMemo(() => {
    if (!settings || !draft) return false;
    return (
      settings.displayName !== draft.displayName ||
      settings.timezone !== draft.timezone ||
      settings.allowMemberInvites !== draft.allowMemberInvites ||
      settings.requireAdminApproval !== draft.requireAdminApproval
    );
  }, [settings, draft]);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const handleSave = useCallback(() => {
    if (!draft) return;
    setSaveError(null);
    setSaveState("saving");
    updateSettings.mutate(
      {
        displayName: draft.displayName,
        timezone: draft.timezone,
        allowMemberInvites: draft.allowMemberInvites,
        requireAdminApproval: draft.requireAdminApproval,
      },
      {
        onSuccess: () => {
          setSaveState("saved");
          savedTimerRef.current = setTimeout(() => setSaveState("idle"), 1500);
        },
        onError: (err) => {
          setSaveState("idle");
          setSaveError(
            err instanceof Error ? err.message : "Failed to save settings"
          );
        },
      }
    );
  }, [draft, updateSettings]);

  // Cleanup timer on unmount
  useEffect(() => () => clearTimeout(savedTimerRef.current), []);

  if (settingsLoading) {
    return <OrganizationSettingsSkeleton />;
  }

  if (!draft) {
    return (
      <p className="text-xs text-muted-foreground">
        No organization settings found.
      </p>
    );
  }

  const sectionHeading = "text-label";

  return (
    <motion.div
      className="flex flex-col gap-6"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : SPRING.pageEntrance}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionHeading}>Organization</h2>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={!canEditOrg || saveState !== "idle" || !isDirty}
          className={cn(
            "relative min-w-[110px] overflow-hidden",
            saveState !== "idle" && "disabled:opacity-100",
            saveState === "saved" &&
              "bg-success hover:bg-success border-success text-success-foreground"
          )}
        >
          <AnimatePresence mode="wait">
            {saveState === "idle" && (
              <motion.span
                key="idle"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={SPRING.saveButton}
                className="absolute inset-0 flex items-center justify-center gap-1.5"
              >
                <HugeiconsIcon icon={FloppyDiskIcon} />
                Save changes
              </motion.span>
            )}
            {saveState === "saving" && (
              <motion.span
                key="saving"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={SPRING.saveButton}
                className="absolute inset-0 flex items-center justify-center gap-1.5"
              >
                <HugeiconsIcon icon={RootCircleIcon} className="animate-spin" />
                Saving...
              </motion.span>
            )}
            {saveState === "saved" && (
              <motion.span
                key="saved"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={SPRING.saveButton}
                className="absolute inset-0 flex items-center justify-center gap-1.5"
              >
                <HugeiconsIcon icon={CheckmarkCircle01Icon} />
                Saved
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>
      {saveError ? <InlineNotice tone="error">{saveError}</InlineNotice> : null}
      {/* Org Profile */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Building01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Organization Profile</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Display name
              </label>
              <Input
                value={draft.displayName ?? ""}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev ? { ...prev, displayName: event.target.value } : prev
                  )
                }
                placeholder="Organization name"
                disabled={!canEditOrg || updateSettings.isPending}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Timezone
              </label>
              <Select
                value={draft.timezone ?? "UTC"}
                onValueChange={(value) =>
                  setDraft((prev) =>
                    prev ? { ...prev, timezone: value } : prev
                  )
                }
                disabled={!canEditOrg || updateSettings.isPending}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select timezone" />
                </SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!canEditOrg && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Policies */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={Shield01Icon}
            weight="regular"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className={sectionHeading}>Policies</h3>
        </div>
        <Card className="border-border py-0">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Allow members to invite
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, team members can send invitations to new people.
                  Admins and owners can always invite regardless of this
                  setting.
                </p>
              </div>
              <Switch
                checked={draft.allowMemberInvites}
                onCheckedChange={(checked) =>
                  setDraft((prev) =>
                    prev ? { ...prev, allowMemberInvites: checked } : prev
                  )
                }
                disabled={!canEditPolicies || updateSettings.isPending}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Require admin approval
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, member invitations become requests that an admin
                  or owner must approve before the invite is sent. Admin/owner
                  invites are sent immediately.
                </p>
              </div>
              <Switch
                checked={draft.requireAdminApproval}
                onCheckedChange={(checked) =>
                  setDraft((prev) =>
                    prev ? { ...prev, requireAdminApproval: checked } : prev
                  )
                }
                disabled={
                  !canEditPolicies ||
                  updateSettings.isPending ||
                  !draft.allowMemberInvites
                }
              />
            </div>
            {!draft.allowMemberInvites && draft.requireAdminApproval && (
              <p className="text-xs text-warning">
                "Require admin approval" has no effect when member invites are
                disabled.
              </p>
            )}
            {!canEditPolicies && <PermissionNotice />}
          </CardContent>
        </Card>
      </div>

      {/* Activity Log */}
      {canViewActivity && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={Refresh01Icon}
              weight="regular"
              className="h-4 w-4 text-muted-foreground"
            />
            <h3 className={sectionHeading}>Activity Log</h3>
          </div>
          <Card className="border-border py-0">
            <CardContent className="p-0">
              {activityLoading ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  Loading activity...
                </p>
              ) : activityLog.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm font-medium text-foreground mb-1">
                    No recent activity
                  </p>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Activity will appear here when members join, invite others,
                    or change settings.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {activityLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-1 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="font-medium text-foreground">
                          {entry.action.replaceAll("_", " ")}
                        </span>
                        <span className="text-muted-foreground shrink-0">
                          {formatTimestamp(entry.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span>
                          {formatActorName(entry.actorName, entry.actorEmail)}
                        </span>
                        <span className="text-[10px] uppercase tracking-wide">
                          {entry.resourceType}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {activityLog.length >= activityLimit && (
                <div className="border-t border-border px-4 py-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActivityLimit((prev) => prev + 20)}
                  >
                    Load 20 more
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </motion.div>
  );
}

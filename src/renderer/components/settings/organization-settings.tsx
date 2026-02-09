import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BuildingsIcon,
  CheckIcon,
  CircleNotchIcon,
  ClockCounterClockwiseIcon,
  FloppyDiskIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  useActivityLog,
  useMyPermissions,
  useOrgSettings,
  useUpdateOrgSettings,
} from "../../hooks/use-org-settings";
import { OrgPermission, type OrgSettings } from "../../../shared/types";
import { PermissionNotice } from "./permission-notice";
import { cn } from "../../lib/utils";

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

export function OrganizationSettings() {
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
  const savedTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const handleSave = useCallback(() => {
    if (!draft) return;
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
        onError: () => {
          setSaveState("idle");
        },
      }
    );
  }, [draft, updateSettings]);

  // Cleanup timer on unmount
  useEffect(() => () => clearTimeout(savedTimerRef.current), []);

  if (settingsLoading) {
    return (
      <p className="text-xs text-muted-foreground">
        Loading organization settings...
      </p>
    );
  }

  if (!draft) {
    return (
      <p className="text-xs text-muted-foreground">
        No organization settings found.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          Organization Settings
        </h2>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={!canEditOrg || saveState !== "idle" || !isDirty}
          className={cn(
            "relative min-w-[110px] overflow-hidden transition-all duration-300",
            saveState !== "idle" && "disabled:opacity-100",
            saveState === "saved" &&
              "bg-green-600 hover:bg-green-600 border-green-600 text-white"
          )}
        >
          <span
            className={cn(
              "flex items-center gap-1.5 transition-all duration-200",
              saveState !== "idle" && "opacity-0 scale-95"
            )}
          >
            <FloppyDiskIcon />
            Save changes
          </span>

          {/* Saving spinner */}
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center gap-1.5 transition-all duration-200",
              saveState === "saving"
                ? "opacity-100 scale-100"
                : "opacity-0 scale-95 pointer-events-none"
            )}
          >
            <CircleNotchIcon className="animate-spin" />
            Saving...
          </span>

          {/* Success checkmark */}
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center gap-1.5 transition-all duration-200",
              saveState === "saved"
                ? "opacity-100 scale-100"
                : "opacity-0 scale-95 pointer-events-none"
            )}
          >
            <CheckIcon />
            Saved
          </span>
        </Button>
      </div>
      {/* Org Profile */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <BuildingsIcon
            weight="fill"
            className="h-4 w-4 text-muted-foreground"
          />
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Organization Profile
          </h3>
        </div>
        <Card className="border-border">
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
          <ShieldCheckIcon className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Policies
          </h3>
        </div>
        <Card className="border-border">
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
              <p className="text-xs text-amber-500">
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
            <ClockCounterClockwiseIcon
              weight="fill"
              className="h-4 w-4 text-muted-foreground"
            />
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Activity Log
            </h3>
          </div>
          <Card className="border-border">
            <CardContent className="p-0">
              {activityLoading ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  Loading activity...
                </p>
              ) : activityLog.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  No recent activity.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {activityLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-1 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-foreground">
                          {entry.action.replaceAll("_", " ")}
                        </span>
                        <span className="text-muted-foreground">
                          {formatTimestamp(entry.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span>
                          {formatActorName(entry.actorName, entry.actorEmail)}
                        </span>
                        <span
                          className={cn("text-[10px] uppercase tracking-wide")}
                        >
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
                    Load more
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

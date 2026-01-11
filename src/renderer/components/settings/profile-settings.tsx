import { useEffect, useState } from "react";
import { User, Mail, Building2, LogOut, Check } from "lucide-react";
import type { AuthUser, PermissionState } from "../../../shared/types";
import { Button } from "../ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "../ui/card";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Badge } from "../ui/badge";

interface ProfileSettingsProps {
  user: AuthUser | null;
}

interface PermissionItemProps {
  label: string;
  description: string;
  granted: boolean;
  onRequest: () => void;
}

function PermissionItem({
  label,
  description,
  granted,
  onRequest,
}: PermissionItemProps) {
  return (
    <div className="flex items-center justify-between py-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>
      {granted ? (
        <Badge
          variant="secondary"
          className="bg-primary/15 text-primary border-0 gap-1"
        >
          <Check className="h-3 w-3" />
          Granted
        </Badge>
      ) : (
        <Button variant="outline" size="sm" onClick={onRequest}>
          Enable
        </Button>
      )}
    </div>
  );
}

export function ProfileSettings({ user }: ProfileSettingsProps) {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    async function loadPermissions() {
      const perms = await window.collabute.permissions.check();
      setPermissions(perms);
    }
    loadPermissions();
  }, []);

  const handleRequestPermission = async (
    type: "microphone" | "screen" | "notifications",
  ) => {
    await window.collabute.permissions.request(type);
    const perms = await window.collabute.permissions.check();
    setPermissions(perms);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await window.collabute.auth.logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        Not signed in
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* User Info */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Account
        </h3>
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <Avatar className="h-14 w-14">
                <AvatarFallback className="bg-gradient-to-br from-primary to-accent text-primary-foreground text-xl font-semibold">
                  {user.name?.[0]?.toUpperCase() || user.email[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">
                    {user.name || "No name set"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    {user.email}
                  </span>
                </div>
                {user.organizationId && (
                  <div className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      Organization connected
                    </span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Permissions */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Permissions
        </h3>
        <Card className="border-border">
          <CardContent className="p-0 divide-y divide-border">
            <div className="px-4">
              <PermissionItem
                label="Microphone"
                description="Required to capture your voice during meetings"
                granted={permissions?.microphone === "granted"}
                onRequest={() => handleRequestPermission("microphone")}
              />
            </div>
            <div className="px-4">
              <PermissionItem
                label="Screen Recording"
                description="Required to capture meeting audio from your system"
                granted={permissions?.screen === "granted"}
                onRequest={() => handleRequestPermission("screen")}
              />
            </div>
            <div className="px-4">
              <PermissionItem
                label="Notifications"
                description="Get reminders before your meetings start"
                granted={permissions?.notifications === "granted"}
                onRequest={() => handleRequestPermission("notifications")}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Logout */}
      <div className="pt-4">
        <Button
          variant="outline"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full gap-2 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );
}

import { useState } from "react";
import { cn } from "../../lib/utils";
import type { AuthUser } from "../../../shared/types";

/** Extract email domain (e.g. user@acme.com → acme.com) for org logo lookup */
function getEmailDomain(email: string): string | null {
  const at = email.indexOf("@");
  if (at === -1) return null;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return domain || null;
}

/** Clearbit logo API - returns company logo from domain */
const CLEARBIT_LOGO_BASE = "https://logo.clearbit.com";
const APP_LOGO = "/logo.png";

interface OrgLogoProps {
  user: AuthUser | null;
  className?: string;
  alt?: string;
}

/**
 * Shows organization logo from user's email domain (Clearbit).
 * Falls back to app logo when domain unavailable or Clearbit has no logo.
 */
export function OrgLogo({ user, className, alt = "" }: OrgLogoProps) {
  const [useFallback, setUseFallback] = useState(false);
  const domain = user?.email ? getEmailDomain(user.email) : null;
  const logoSrc =
    domain && !useFallback ? `${CLEARBIT_LOGO_BASE}/${domain}` : APP_LOGO;

  return (
    <img
      src={logoSrc}
      alt={alt}
      className={cn("w-6 h-6 rounded-md object-contain shrink-0", className)}
      onError={() => setUseFallback(true)}
    />
  );
}

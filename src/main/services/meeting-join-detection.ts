import {
  isLikelyMeetingCode,
  isLiveMeetingUrl,
  isMeetingLeaveTitle,
} from "./meeting-end-detection";

export interface JoinDetectionContext {
  appName: string;
  windowTitle: string;
  meetingUrl: string | null;
}

const HELIUM_STATUS_SUFFIXES = [
  /\s*[-–—|]\s*high memory usage\s*[-–—]\s*[\d,.]+\s*mb\s*$/i,
  /\s*[-–—|]\s*camera and microphone recording\s*$/i,
  /\s*[-–—|]\s*microphone recording\s*$/i,
  /\s*[-–—|]\s*audio playing\s*$/i,
];

const UNREAD_PREFIX = /^\(\d+\)\s*/;

const TEAMS_SHELL_PREFIX =
  /^(chat|calendar|activity|calls|files|teams|apps|help|communities|one|sign in|download teams)\b/i;

export const PRODUCT_ONLY_TITLES: ReadonlySet<string> = new Set([
  "meet",
  "google meet",
  "zoom",
  "zoom.us",
  "zoom workplace",
  "zoom cloud meetings",
  "microsoft teams",
  "teams",
  "webex",
  "cisco webex",
  "slack",
  "discord",
]);

export function stripMeetingTitleDecorations(title: string): string {
  let cleaned = title.trim().replace(UNREAD_PREFIX, "");
  let previous = "";
  while (previous !== cleaned) {
    previous = cleaned;
    for (const pattern of HELIUM_STATUS_SUFFIXES) {
      cleaned = cleaned.replace(pattern, "").trim();
    }
  }
  return cleaned;
}

function stripProductSuffix(title: string): string {
  return stripMeetingTitleDecorations(title)
    .replace(/\s*[-|–—]\s*(google meet|zoom|microsoft teams|webex)\s*$/i, "")
    .trim();
}

function isProductOnlyTitle(title: string): boolean {
  const value = stripProductSuffix(title).toLowerCase();
  return value.length === 0 || PRODUCT_ONLY_TITLES.has(value);
}

function hasInCallPhrase(title: string): boolean {
  const value = title.toLowerCase();
  return (
    /\bmeeting controls\b/.test(value) ||
    /\bin a (call|meeting|huddle)\b/.test(value) ||
    /\bvoice call\b/.test(value) ||
    /\bhuddle\b/.test(value) ||
    /\bzoom meeting\b/.test(value)
  );
}

function isTeamsShellTitle(title: string): boolean {
  const cleaned = stripProductSuffix(title);
  return cleaned.length === 0 || TEAMS_SHELL_PREFIX.test(cleaned);
}

function hasMeetRoomTitle(title: string): boolean {
  if (isLikelyMeetingCode(title)) {
    return true;
  }

  const cleaned = stripMeetingTitleDecorations(title);
  if (/^meet\b/i.test(cleaned) && /camera and microphone recording/i.test(title)) {
    return true;
  }

  const meetSuffix = cleaned.match(/^(.+?)\s*[-|–—]\s*google meet$/i);
  if (meetSuffix && !isProductOnlyTitle(meetSuffix[1])) {
    return true;
  }

  const zoomSuffix = cleaned.match(/^(.+?)\s*[-|–—]\s*zoom$/i);
  if (zoomSuffix && !isProductOnlyTitle(zoomSuffix[1])) {
    return true;
  }

  return false;
}

function isNativeChromeTitle(appName: string, title: string): boolean {
  const cleaned = stripMeetingTitleDecorations(title);
  if (!cleaned || isProductOnlyTitle(cleaned)) {
    return true;
  }

  if (appName === "zoom.us") {
    return /^(settings|zoom\s*[-|]\s*settings)$/i.test(cleaned);
  }

  return false;
}

export function isJoinMeetingContext(
  context: JoinDetectionContext,
  options: {
    nativeMeetingApps: ReadonlySet<string>;
    isSupportedBrowser: boolean;
  }
): boolean {
  if (isMeetingLeaveTitle(context.windowTitle)) {
    return false;
  }

  if (isLiveMeetingUrl(context.meetingUrl)) {
    return true;
  }

  if (context.meetingUrl && options.isSupportedBrowser) {
    return false;
  }

  const title = context.windowTitle;
  const cleaned = stripMeetingTitleDecorations(title);

  if (options.nativeMeetingApps.has(context.appName)) {
    if (context.appName === "Slack" || context.appName === "Discord") {
      return hasInCallPhrase(title);
    }
    if (context.appName === "Microsoft Teams") {
      if (isTeamsShellTitle(title)) {
        return false;
      }
      return hasInCallPhrase(title) || /\b(meeting|call)\b/i.test(cleaned);
    }
    if (isNativeChromeTitle(context.appName, title)) {
      return false;
    }
    return (
      hasInCallPhrase(title) ||
      isLikelyMeetingCode(title) ||
      !isProductOnlyTitle(cleaned)
    );
  }

  if (!options.isSupportedBrowser) {
    return false;
  }

  if (isTeamsShellTitle(title)) {
    return false;
  }

  if (isProductOnlyTitle(cleaned)) {
    return false;
  }

  return (
    hasInCallPhrase(title) ||
    hasMeetRoomTitle(title) ||
    (/\b(meeting|call)\b/i.test(stripProductSuffix(cleaned)) &&
      /microsoft teams/i.test(title))
  );
}

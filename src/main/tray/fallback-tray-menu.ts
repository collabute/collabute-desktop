import type { MenuItemConstructorOptions } from "electron";

export interface FallbackTrayMenuContext {
  /** Background jobs Flow is running or waiting on; 0 hides the item. */
  jobCount: number;
  onOpenApp: () => void;
  /** Opens the job tray (the Windows HUD). Absent: no jobs item. */
  onShowJobs?: () => void;
  onQuit: () => void;
  t: (source: string, values?: Record<string, string | number>) => string;
}

/**
 * The tray's right-click menu on Windows and Linux. macOS builds its own in
 * native-tray-menu.ts. On Windows the HUD has nothing to hover at rest, so
 * this is how the job tray opens.
 */
export function buildFallbackTrayMenuTemplate(
  context: FallbackTrayMenuContext
): MenuItemConstructorOptions[] {
  const { t } = context;
  const items: MenuItemConstructorOptions[] = [
    { label: t("Open Collabute"), click: () => context.onOpenApp() },
  ];
  if (context.onShowJobs && context.jobCount > 0) {
    const onShowJobs = context.onShowJobs;
    items.push({
      id: "background-jobs",
      label:
        context.jobCount === 1
          ? t("Background jobs (1)")
          : t("Background jobs ({count})", { count: context.jobCount }),
      click: () => onShowJobs(),
    });
  }
  items.push(
    { type: "separator" },
    { label: t("Quit"), click: () => context.onQuit() }
  );
  return items;
}

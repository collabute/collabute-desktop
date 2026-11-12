import { describe, expect, test } from "bun:test";
import { buildFallbackTrayMenuTemplate } from "./fallback-tray-menu";

const t = (source: string, values?: Record<string, string | number>) =>
  source.replace(/\{(\w+)\}/g, (_, key: string) => String(values?.[key]));

function menu(jobCount: number, withJobs = true) {
  const calls: string[] = [];
  const items = buildFallbackTrayMenuTemplate({
    jobCount,
    onOpenApp: () => calls.push("open"),
    ...(withJobs ? { onShowJobs: () => calls.push("jobs") } : {}),
    onQuit: () => calls.push("quit"),
    t,
  });
  const click = (label: string) => {
    const item = items.find((entry) => entry.label === label);
    (item?.click as (() => void) | undefined)?.();
  };
  return { items, calls, click };
}

describe("the Windows tray menu", () => {
  test("lists background jobs, and the item opens the job tray", () => {
    const { items, calls, click } = menu(3);
    expect(items.map((item) => item.label ?? item.type)).toEqual([
      "Open Collabute",
      "Background jobs (3)",
      "separator",
      "Quit",
    ]);
    click("Background jobs (3)");
    click("Open Collabute");
    click("Quit");
    expect(calls).toEqual(["jobs", "open", "quit"]);
    expect(menu(1).items[1]?.label).toBe("Background jobs (1)");
  });

  test("no jobs item without jobs, or without a way to show them", () => {
    expect(menu(0).items.map((item) => item.label ?? item.type)).toEqual([
      "Open Collabute",
      "separator",
      "Quit",
    ]);
    expect(menu(2, false).items).toHaveLength(3);
  });
});

import "../home-redesign/fake-time";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SettingsTabId } from "../../src/shared/types";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { SettingsView } from "../../src/renderer/features/settings/components/settings-view";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import { settingsMocks } from "./mocks";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "light" ? "light" : "dark";
localStorage.setItem("collabute.theme", theme);
document.documentElement.dataset.theme = theme;

installIpcMock(settingsMocks);

const user = {
  id: "u1",
  email: "behrooz@collabute.com",
  name: "Behrooz Evans",
  image: null,
  organizationId: "o1",
  organizationName: "Collabute",
  role: "owner",
};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Preview() {
  const [tab, setTab] = useState<SettingsTabId>((params.get("tab") as SettingsTabId) ?? "profile");
  return (
    <div className="flex h-screen w-full bg-background">
      <SidebarMinimal
        user={user as never}
        activeView={"settings" as never}
        activeSettingsTab={tab}
        onViewChange={() => {}}
        onSettingsClick={(next?: SettingsTabId) => next && setTab(next)}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
          <SettingsView user={user as never} initialTab={tab} onTabChange={setTab} />
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <Preview />
    </QueryClientProvider>
  </ThemeProvider>
);

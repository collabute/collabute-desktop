import React, { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CaldavCalendarPicker } from "../../src/renderer/features/settings/components/calendars/caldav-calendar-picker";
import { CaldavAccountsDialog } from "../../src/renderer/features/settings/components/calendars/caldav-accounts-dialog";
import { CalendarBookingDetails } from "../../src/renderer/features/meetings/components/calendar-booking-details";
import { BookingActionCard } from "../../src/renderer/features/chat/components/artifacts/booking-action-card";
import {
  initialCalendarDraft,
  type CalendarDraft,
} from "../../src/renderer/features/integrations/lib/caldav-form";
import { applyInitialLanguage } from "../../src/renderer/lib/i18n";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import type { CaldavAccount, CaldavCalendar } from "../../src/shared/types";
import { VoiceSettings } from "../../src/renderer/features/settings/components/voice-settings";
import { ObveePreview } from "../../src/renderer/features/onboarding/components/product-previews";
import { WelcomeTourStep } from "../../src/renderer/features/onboarding/components/welcome-tour-step";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

/**
 * Real feature UI for in-app feature intro images. Each slide renders the
 * shipped component with fixture data inside `[data-intro-capture]`;
 * scripts/generate-feature-intro-image.ts screenshots that element and places
 * it on a landscape plate. `body[data-ready]` marks the slide as settled.
 *
 * ?intro=<catalog id>&slide=<n>&theme=light|dark
 */

const params = new URLSearchParams(location.search);
localStorage.setItem(
  "collabute.theme",
  params.get("theme") === "dark" ? "dark" : "light"
);
applyInitialLanguage();
installIpcMock({
  dictation: {
    getShortcut: async () => ({ kind: "modifier", modifier: "control" }),
    getAgentShortcut: async () => ({ kind: "modifier", modifier: "command" }),
  },
  ui: {
    getPreferences: async () => ({
      voiceReplies: "always",
      voiceLanguage: "auto",
    }),
  },
});

const noop = () => {};
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();
const inDays = (days: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

function calendar(
  id: string,
  displayName: string,
  color: string,
  extra: Partial<CaldavCalendar> = {}
): CaldavCalendar {
  return {
    id,
    url: `https://caldav.example.com/${id}/`,
    displayName,
    color,
    readOnly: false,
    syncEnabled: true,
    isDefaultForWrites: false,
    lastSyncAt: hoursAgo(0.1),
    ...extra,
  };
}

function Surface({
  logo,
  title,
  subtitle,
  children,
}: {
  logo: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="w-[460px] rounded-2xl bg-background p-6 text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-border">
      <div className="mb-5 flex items-center gap-3">
        <img src={logo} alt="" className="size-9 rounded-lg" />
        <div>
          <div className="text-base font-semibold">{title}</div>
          <div className="text-small text-muted-foreground">{subtitle}</div>
        </div>
      </div>
      {children}
    </div>
  );
}

function ICloudCalendars() {
  const calendars = [
    calendar("home", "Home", "#34c759", { isDefaultForWrites: true }),
    calendar("work", "Work", "#007aff"),
    calendar("family", "Family", "#ff9500"),
    calendar("birthdays", "Birthdays", "#8e8e93", {
      readOnly: true,
      syncEnabled: false,
    }),
  ];
  const [draft, setDraft] = useState<CalendarDraft>(() =>
    initialCalendarDraft(calendars)
  );
  return (
    <Surface
      logo="/icloud-logo.svg"
      title="iCloud Calendar"
      subtitle="Choose the calendars Collabute syncs"
    >
      <CaldavCalendarPicker
        calendars={calendars}
        draft={draft}
        onChange={setDraft}
      />
    </Surface>
  );
}

function OtherCalendarAccounts() {
  const account = (
    id: string,
    preset: CaldavAccount["preset"],
    username: string,
    count: number
  ): CaldavAccount => ({
    id,
    preset,
    serverUrl: "https://caldav.example.com",
    username,
    email: username,
    displayName: null,
    status: "active",
    lastError: null,
    lastSyncAt: hoursAgo(0.05),
    calendars: Array.from({ length: count }, (_, index) =>
      calendar(`${id}-${index}`, `Calendar ${index + 1}`, "#6b3fa0")
    ),
  });
  return (
    <CaldavAccountsDialog
      open
      title="Other calendar"
      logoSrc="/caldav-logo.svg"
      accounts={[
        account("fm", "fastmail", "maya@fastmail.com", 3),
        account("nc", "nextcloud", "maya@cloud.studio.dev", 2),
        account("zo", "zoho", "maya@zohomail.com", 1),
      ]}
      onOpenChange={noop}
      onManageCalendars={noop}
      onReconnect={noop}
      onAddAccount={noop}
    />
  );
}

function CalendlyBooking() {
  return (
    <div className="w-[460px] rounded-2xl bg-background p-4 ring-1 ring-border">
      <div className="mb-3 px-1">
        <div className="text-base font-semibold text-foreground">
          Intro call with Jordan Lee
        </div>
        <div className="text-small text-muted-foreground">
          Tomorrow, 10:00 – 10:30
        </div>
      </div>
      <CalendarBookingDetails
        booking={{
          provider: "calendly",
          bookingId: "bk_demo",
          eventTypeName: "30 minute intro",
          status: "active",
          invitees: [
            {
              name: "Jordan Lee",
              email: "jordan@northwind.io",
              timezone: "America/New_York",
            },
          ],
          formAnswers: [
            {
              question: "What would you like to cover?",
              answer: "Rolling Collabute out to our design and product teams.",
            },
            { question: "Team size", answer: "40 people" },
          ],
          rescheduleUrl: "https://calendly.com/reschedulings/demo",
          cancelUrl: "https://calendly.com/cancellations/demo",
        }}
      />
    </div>
  );
}

function BookFromChat() {
  return (
    <div className="w-[460px]">
      <BookingActionCard
        data={{
          type: "booking_action_preview",
          pendingId: "pending_demo",
          requiresConfirmation: true,
          action: "book_meeting",
          provider: "calendly",
          eventTypeName: "30 minute intro",
          startTime: inDays(2, 15),
          endTime: inDays(2, 15, 30),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          invitee: { name: "Jordan Lee", email: "jordan@northwind.io" },
          confirmationState: "pending",
        }}
        onConfirm={async () => ({ success: true })}
      />
    </div>
  );
}

function ObveeAnswer() {
  return (
    <ObveePreview
      className="rounded-[24px] border-t"
      line="“Drafted the reply to Sam and moved your 3pm. Want me to send it?”"
      actions
    />
  );
}

function ObveeShortcut() {
  return (
    <div className="w-[620px] rounded-2xl bg-background p-6 text-foreground ring-1 ring-border">
      <VoiceSettings />
    </div>
  );
}

function SetupTour() {
  return (
    <div className="w-[440px] rounded-2xl bg-background p-8 text-foreground ring-1 ring-border">
      <WelcomeTourStep slide={2} onSlide={noop} onDone={noop} />
    </div>
  );
}

/** Slides by catalog id; the order matches the intro's items. */
const INTROS: Record<
  string,
  Array<{ render: () => ReactNode; dialog?: boolean; expand?: string }>
> = {
  "2027.18-obvee": [
    { render: () => <ObveeAnswer /> },
    { render: () => <ObveeShortcut /> },
    { render: () => <SetupTour /> },
  ],
  "2026.43-calendars": [
    { render: () => <ICloudCalendars /> },
    { render: () => <OtherCalendarAccounts />, dialog: true },
    { render: () => <CalendlyBooking />, expand: "[aria-controls]" },
    { render: () => <BookFromChat /> },
  ],
};

function Slide() {
  const slides = INTROS[params.get("intro") ?? ""] ?? [];
  const slide = slides[Number(params.get("slide") ?? "1") - 1];

  useEffect(() => {
    if (slide?.expand) {
      document.querySelector<HTMLElement>(slide.expand)?.click();
    }
    const timer = window.setTimeout(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      if (slide?.dialog) {
        document
          .querySelector('[role="dialog"]')
          ?.setAttribute("data-intro-capture", "");
        document
          .querySelectorAll<HTMLElement>(
            "[data-radix-portal] > div, [data-state='open'][data-slot='dialog-overlay']"
          )
          .forEach((element) => {
            if (element.getAttribute("role") !== "dialog") {
              element.style.background = "transparent";
            }
          });
      }
      document.body.dataset.ready = slide ? "1" : "missing";
    }, 900);
    return () => window.clearTimeout(timer);
  }, [slide]);

  if (!slide) return <div>Unknown intro or slide</div>;
  return (
    <div className="inline-block p-6">
      {slide.dialog ? (
        slide.render()
      ) : (
        <div data-intro-capture className="inline-block">
          {slide.render()}
        </div>
      )}
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <Slide />
    </QueryClientProvider>
  </ThemeProvider>
);

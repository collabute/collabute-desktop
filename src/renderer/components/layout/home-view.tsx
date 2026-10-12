import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  CheckmarkCircle01Icon,
  Clock01Icon,
  SparklesIcon,
  Ticket01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { CommandInput } from "@renderer/features/home/components/command-input";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import { RecordingIndicator } from "@renderer/features/home/components/recording-indicator";
import type { AuthUser, RecordingState } from "@shared/types";
import { t } from "@renderer/lib/i18n";

interface InsightCard {
  id: string;
  icon: "clock" | "ticket" | "check";
  title: string;
  description: string;
  variant?: "default" | "highlight";
}

interface QuickAction {
  id: string;
  label: string;
  variant: "primary" | "secondary";
}

interface InfoCard {
  id: string;
  type: "meeting" | "approvals" | "decisions";
  title: string;
  subtitle: string;
  detail: string;
  action: string;
}

interface HomeViewProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  onSendMessage: (
    message: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => void;
  onStartRecording: () => void; // Simplified - uses system default microphone
  onStopRecording: () => void;
  onQuickAction?: (actionId: string) => void;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;
  draftKey?: string;
}

const DEFAULT_INSIGHTS: InsightCard[] = [
  {
    id: "1",
    icon: "clock",
    title: t("Sprint Planning in 30 minutes"),
    description: t("4 action items from last sprint need review"),
  },
  {
    id: "2",
    icon: "ticket",
    title: t("3 high-priority tickets need approval"),
    description: t("Recommended by AI from yesterday's standup"),
  },
  {
    id: "3",
    icon: "check",
    title: t("2 decisions made by CTO require context"),
    description: t("Related to API architecture changes"),
  },
];

const DEFAULT_QUICK_ACTIONS: QuickAction[] = [
  { id: "prep", label: t("Prep me for meeting"), variant: "primary" },
  { id: "tickets", label: t("Show tickets"), variant: "secondary" },
  { id: "decisions", label: t("View decisions"), variant: "secondary" },
];

const DEFAULT_INFO_CARDS: InfoCard[] = [
  {
    id: "meeting",
    type: "meeting",
    title: t("Next meeting"),
    subtitle: t("Backend APIs"),
    detail: t("Starting in 30 minutes"),
    action: t("Prep ready"),
  },
  {
    id: "approvals",
    type: "approvals",
    title: t("Pending approvals"),
    subtitle: t("2 tickets"),
    detail: t("AI-recommended from meetings"),
    action: t("Review now"),
  },
  {
    id: "decisions",
    type: "decisions",
    title: t("Team decisions"),
    subtitle: t("3 new decisions"),
    detail: t("By CTO, requires context"),
    action: t("View context"),
  },
];

function getInsightIcon(type: InsightCard["icon"]) {
  switch (type) {
    case "clock":
      return (
        <HugeiconsIcon icon={Clock01Icon} weight="fill" className="w-5 h-5" />
      );
    case "ticket":
      return (
        <HugeiconsIcon icon={Ticket01Icon} weight="fill" className="w-5 h-5" />
      );
    case "check":
      return (
        <HugeiconsIcon
          icon={CheckmarkCircle01Icon}
          weight="fill"
          className="w-5 h-5"
        />
      );
  }
}

function getInfoCardIcon(type: InfoCard["type"]) {
  switch (type) {
    case "meeting":
      return (
        <HugeiconsIcon
          icon={Calendar01Icon}
          weight="fill"
          className="w-4 h-4 text-muted-foreground"
        />
      );
    case "approvals":
      return (
        <HugeiconsIcon
          icon={Ticket01Icon}
          weight="fill"
          className="w-4 h-4 text-muted-foreground"
        />
      );
    case "decisions":
      return (
        <HugeiconsIcon
          icon={CheckmarkCircle01Icon}
          weight="fill"
          className="w-4 h-4 text-muted-foreground"
        />
      );
  }
}

export function HomeView({
  user,
  recording,
  onSendMessage,
  onStartRecording,
  onStopRecording,
  onQuickAction,
}: HomeViewProps) {
  const firstName = user?.name?.split(" ")[0] || t("there");
  const greeting = getTimeBasedGreeting(firstName);

  const handleQuickAction = (action: QuickAction) => {
    if (onQuickAction) {
      onQuickAction(action.id);
    }
  };

  return (
    <div className="flex flex-col h-full relative">
      {/* Main Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-3xl mx-auto space-y-8">
          {/* Greeting */}
          <div className="text-center py-8">
            <h1 className="text-3xl font-semibold text-foreground">
              {greeting}
            </h1>
            <p className="text-muted-foreground mt-2">
              {t(
                "I’ve analyzed your schedule and context. Here’s what needs your attention:"
              )}
            </p>
          </div>

          {/* Insight Cards */}
          <div className="space-y-3">
            {DEFAULT_INSIGHTS.map((insight) => (
              <Card
                key={insight.id}
                className="border-border bg-card hover:bg-card/80 transition-colors cursor-pointer"
              >
                <CardContent className="p-4 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    {getInsightIcon(insight.icon)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-foreground">
                      {insight.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {insight.description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2 justify-center">
            {DEFAULT_QUICK_ACTIONS.map((action) => (
              <Button
                key={action.id}
                variant={action.variant === "primary" ? "default" : "outline"}
                onClick={() => handleQuickAction(action)}
                className="gap-2"
              >
                {action.variant === "primary" && (
                  <HugeiconsIcon
                    icon={SparklesIcon}
                    weight="fill"
                    className="w-4 h-4"
                  />
                )}
                {action.label}
              </Button>
            ))}
          </div>

          {/* Info Cards */}
          <div className="grid grid-cols-3 gap-4">
            {DEFAULT_INFO_CARDS.map((card) => (
              <Card key={card.id} className="border-border bg-card">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wide">
                    {getInfoCardIcon(card.type)}
                    {card.title}
                  </div>
                  <div className="text-lg font-semibold text-foreground">
                    {card.subtitle}
                  </div>
                  <p className="text-xs text-muted-foreground">{card.detail}</p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-primary hover:text-primary hover:bg-primary/10"
                  >
                    {card.action}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Command Input with recording controls */}
      <CommandInput
        recording={recording}
        onSend={onSendMessage}
        onStartRecording={onStartRecording}
        onStopRecording={onStopRecording}
      />

      {/* Floating Recording Indicator with transcript overlay */}
      <RecordingIndicator recording={recording} onStop={onStopRecording} />
    </div>
  );
}

function getTimeBasedGreeting(name: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return t("Good morning, {name}", { name });
  if (hour < 17) return t("Good afternoon, {name}", { name });
  return t("Good evening, {name}", { name });
}

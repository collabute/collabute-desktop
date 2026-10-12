import { useState, useMemo, useCallback, useEffect } from "react";
import { t } from "@renderer/lib/i18n";
import { filterCommandsByContext } from "@renderer/utils/command-helpers";
import {
  commandContextForRoutine,
  ROUTINES,
} from "@renderer/features/schedules/lib/routines";
import { getRoutineThumbSrc } from "@renderer/features/schedules/lib/routine-covers";

export interface CommandContext {
  contextType: "home" | "meeting";
  meetingId?: string | null;
}

export interface Command {
  id: string;
  name: string;
  description: string;
  icon?: string;
  category?: string;
  context?: ("home" | "meeting" | "both")[];
  coverSrc?: string;
  secondaryAction?: "keep-going";
  args?: Array<{
    name: string;
    description: string;
    optional?: boolean;
  }>;
  execute?: (args: string[], context: CommandContext) => void | Promise<void>;
}

export const AVAILABLE_COMMANDS: Command[] = [
  // Home Context Commands - Meeting Management
  {
    id: "meetings",
    name: "meetings",
    description: t("List recent meetings"),
    category: t("Meetings"),
    context: ["home"],
    args: [
      {
        name: "filter",
        description: t("Filter: today, week, month, upcoming, past"),
        optional: true,
      },
    ],
  },
  {
    id: "meeting",
    name: "meeting",
    description: t("Open a specific meeting"),
    category: t("Meetings"),
    context: ["home"],
    args: [
      { name: "id", description: t("Meeting ID to open"), optional: false },
    ],
  },
  {
    id: "upcoming",
    name: "upcoming",
    description: t("Show upcoming calendar events"),
    category: t("Meetings"),
    context: ["home"],
  },
  {
    id: "record",
    name: "record",
    description: t("Start a new recording"),
    category: t("Meetings"),
    context: ["home"],
  },

  // Home Context Commands - Task Management
  {
    id: "tasks",
    name: "tasks",
    description: t("List my tasks"),
    category: t("Tasks"),
    context: ["home"],
    args: [
      {
        name: "filter",
        description: t("Filter: open, assigned, completed, overdue"),
        optional: true,
      },
    ],
  },
  {
    id: "task",
    name: "task",
    description: t("Create a new task"),
    category: t("Tasks"),
    context: ["home"],
    args: [{ name: "title", description: t("Task title"), optional: false }],
  },
  {
    id: "todo",
    name: "todo",
    description: t("Quick alias for open tasks"),
    category: t("Tasks"),
    context: ["home"],
  },

  // Home Context Commands - Decisions & Memory
  {
    id: "decisions",
    name: "decisions",
    description: t("Show recent decisions"),
    category: t("Decisions"),
    context: ["home"],
    args: [
      {
        name: "topic",
        description: t("Filter by topic or keyword"),
        optional: true,
      },
    ],
  },
  {
    id: "topics",
    name: "topics",
    description: t("List active topics across meetings"),
    category: t("Decisions"),
    context: ["home"],
  },
  {
    id: "memory",
    name: "memory",
    description: t("Show organizational memory insights"),
    category: t("Decisions"),
    context: ["home"],
  },

  // Home Context Commands - Organization
  {
    id: "folders",
    name: "folders",
    description: t("List my folders"),
    category: t("Organization"),
    context: ["home"],
  },
  {
    id: "folder",
    name: "folder",
    description: t("Create or open a folder"),
    category: t("Organization"),
    context: ["home"],
    args: [{ name: "name", description: t("Folder name"), optional: false }],
  },
  {
    id: "search",
    name: "search",
    description: t("Search across meetings, tasks, decisions"),
    category: t("Organization"),
    context: ["home"],
    args: [{ name: "query", description: t("Search query"), optional: false }],
  },

  // Meeting Context Commands - Meeting-Specific
  {
    id: "summary",
    name: "summary",
    description: t("Show or regenerate meeting summary"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "transcript",
    name: "transcript",
    description: t("Show full transcript"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "decisions-meeting",
    name: "decisions",
    description: t("Extract decisions from this meeting"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "tasks-meeting",
    name: "tasks",
    description: t("Extract tasks from this meeting"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "share",
    name: "share",
    description: t("Share meeting to Slack"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "regenerate",
    name: "regenerate",
    description: t("Regenerate AI summary"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },
  {
    id: "export",
    name: "export",
    description: t("Export meeting data"),
    category: t("Meeting Actions"),
    context: ["meeting"],
  },

  // Meeting Context Commands - Q&A & Analysis
  {
    id: "ask",
    name: "ask",
    description: t("Ask a question about this meeting"),
    category: t("Q&A"),
    context: ["meeting"],
    args: [
      { name: "question", description: t("Your question"), optional: false },
    ],
  },
  {
    id: "keypoints",
    name: "keypoints",
    description: t("Get key discussion points"),
    category: t("Q&A"),
    context: ["meeting"],
  },
  {
    id: "participants",
    name: "participants",
    description: t("List participants and their contributions"),
    category: t("Q&A"),
    context: ["meeting"],
  },
  {
    id: "timeline",
    name: "timeline",
    description: t("Show meeting timeline with key moments"),
    category: t("Q&A"),
    context: ["meeting"],
  },

  // Common Commands
  {
    id: "help",
    name: "help",
    description: t("Show all available commands"),
    category: t("Help"),
    context: ["both"],
  },
  {
    id: "clear",
    name: "clear",
    description: t("Clear chat history"),
    category: t("Help"),
    context: ["both"],
  },
  ...ROUTINES.map((routine) => ({
    id: `routine-${routine.id}`,
    name: routine.slash,
    description: routine.job,
    category: t("Routines"),
    context: commandContextForRoutine(routine),
    coverSrc: getRoutineThumbSrc(routine.id),
    secondaryAction: "keep-going" as const,
    args: [
      {
        name: "keep",
        description: t("Keep this running"),
        optional: true,
      },
    ],
  })),
];

export interface UseCommandPaletteResult {
  isCommandMode: boolean;
  currentCommand: Command | null;
  suggestions: Command[];
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  selectNext: () => void;
  selectPrevious: () => void;
  executeCommand: (command: Command, args: string[]) => Promise<void>;
  parseCommand: (input: string) => { command: Command | null; args: string[] };
  context: CommandContext;
}

export function useCommandPalette(
  input: string,
  context: CommandContext,
  onExecute?: (
    command: Command,
    args: string[],
    context: CommandContext
  ) => void | Promise<void>
): UseCommandPaletteResult {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const isCommandMode = useMemo(() => {
    return input.trim().startsWith("/");
  }, [input]);

  // Filter commands by context
  const availableCommands = useMemo(() => {
    return filterCommandsByContext(AVAILABLE_COMMANDS, context);
  }, [context]);

  const parseCommand = useCallback(
    (cmdInput: string): { command: Command | null; args: string[] } => {
      if (!cmdInput.trim().startsWith("/")) {
        return { command: null, args: [] };
      }

      const parts = cmdInput.slice(1).trim().split(/\s+/);
      const commandName = parts[0]?.toLowerCase() || "";
      const args = parts.slice(1);

      const command = availableCommands.find((cmd) =>
        cmd.name.toLowerCase().startsWith(commandName)
      );

      return { command: command || null, args };
    },
    [availableCommands]
  );

  const currentCommand = useMemo(() => {
    if (!isCommandMode) return null;
    const { command } = parseCommand(input);
    return command;
  }, [input, isCommandMode, parseCommand]);

  const suggestions = useMemo(() => {
    if (!isCommandMode) return [];

    const parts = input.slice(1).trim().split(/\s+/);
    const commandName = parts[0]?.toLowerCase() || "";

    if (!commandName) {
      return availableCommands;
    }

    return availableCommands.filter((cmd) =>
      cmd.name.toLowerCase().startsWith(commandName)
    );
  }, [input, isCommandMode, availableCommands]);

  const selectNext = useCallback(() => {
    if (suggestions.length === 0) return;
    setSelectedIndex((prev) => (prev + 1) % suggestions.length);
  }, [suggestions.length]);

  const selectPrevious = useCallback(() => {
    if (suggestions.length === 0) return;
    setSelectedIndex(
      (prev) => (prev - 1 + suggestions.length) % suggestions.length
    );
  }, [suggestions.length]);

  const executeCommand = useCallback(
    async (command: Command, args: string[]): Promise<void> => {
      if (onExecute) {
        await onExecute(command, args, context);
      } else if (command.execute) {
        await command.execute(args, context);
      }
    },
    [onExecute, context]
  );

  // Reset selected index when input changes significantly
  useEffect(() => {
    setSelectedIndex(0);
  }, [input]);

  return {
    isCommandMode,
    currentCommand,
    suggestions,
    selectedIndex,
    setSelectedIndex,
    selectNext,
    selectPrevious,
    executeCommand,
    parseCommand,
    context,
  };
}

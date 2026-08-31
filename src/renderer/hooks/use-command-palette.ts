import { useState, useMemo, useCallback, useEffect } from "react";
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
    description: "List recent meetings",
    category: "Meetings",
    context: ["home"],
    args: [
      {
        name: "filter",
        description: "Filter: today, week, month, upcoming, past",
        optional: true,
      },
    ],
  },
  {
    id: "meeting",
    name: "meeting",
    description: "Open a specific meeting",
    category: "Meetings",
    context: ["home"],
    args: [{ name: "id", description: "Meeting ID to open", optional: false }],
  },
  {
    id: "upcoming",
    name: "upcoming",
    description: "Show upcoming calendar events",
    category: "Meetings",
    context: ["home"],
  },
  {
    id: "record",
    name: "record",
    description: "Start a new recording",
    category: "Meetings",
    context: ["home"],
  },

  // Home Context Commands - Task Management
  {
    id: "tasks",
    name: "tasks",
    description: "List my tasks",
    category: "Tasks",
    context: ["home"],
    args: [
      {
        name: "filter",
        description: "Filter: open, assigned, completed, overdue",
        optional: true,
      },
    ],
  },
  {
    id: "task",
    name: "task",
    description: "Create a new task",
    category: "Tasks",
    context: ["home"],
    args: [{ name: "title", description: "Task title", optional: false }],
  },
  {
    id: "todo",
    name: "todo",
    description: "Quick alias for open tasks",
    category: "Tasks",
    context: ["home"],
  },

  // Home Context Commands - Decisions & Memory
  {
    id: "decisions",
    name: "decisions",
    description: "Show recent decisions",
    category: "Decisions",
    context: ["home"],
    args: [
      {
        name: "topic",
        description: "Filter by topic or keyword",
        optional: true,
      },
    ],
  },
  {
    id: "topics",
    name: "topics",
    description: "List active topics across meetings",
    category: "Decisions",
    context: ["home"],
  },
  {
    id: "memory",
    name: "memory",
    description: "Show organizational memory insights",
    category: "Decisions",
    context: ["home"],
  },

  // Home Context Commands - Organization
  {
    id: "folders",
    name: "folders",
    description: "List my folders",
    category: "Organization",
    context: ["home"],
  },
  {
    id: "folder",
    name: "folder",
    description: "Create or open a folder",
    category: "Organization",
    context: ["home"],
    args: [{ name: "name", description: "Folder name", optional: false }],
  },
  {
    id: "search",
    name: "search",
    description: "Search across meetings, tasks, decisions",
    category: "Organization",
    context: ["home"],
    args: [{ name: "query", description: "Search query", optional: false }],
  },

  // Meeting Context Commands - Meeting-Specific
  {
    id: "summary",
    name: "summary",
    description: "Show or regenerate meeting summary",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "transcript",
    name: "transcript",
    description: "Show full transcript",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "decisions-meeting",
    name: "decisions",
    description: "Extract decisions from this meeting",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "tasks-meeting",
    name: "tasks",
    description: "Extract tasks from this meeting",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "share",
    name: "share",
    description: "Share meeting to Slack",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "regenerate",
    name: "regenerate",
    description: "Regenerate AI summary",
    category: "Meeting Actions",
    context: ["meeting"],
  },
  {
    id: "export",
    name: "export",
    description: "Export meeting data",
    category: "Meeting Actions",
    context: ["meeting"],
  },

  // Meeting Context Commands - Q&A & Analysis
  {
    id: "ask",
    name: "ask",
    description: "Ask a question about this meeting",
    category: "Q&A",
    context: ["meeting"],
    args: [{ name: "question", description: "Your question", optional: false }],
  },
  {
    id: "keypoints",
    name: "keypoints",
    description: "Get key discussion points",
    category: "Q&A",
    context: ["meeting"],
  },
  {
    id: "participants",
    name: "participants",
    description: "List participants and their contributions",
    category: "Q&A",
    context: ["meeting"],
  },
  {
    id: "timeline",
    name: "timeline",
    description: "Show meeting timeline with key moments",
    category: "Q&A",
    context: ["meeting"],
  },

  // Common Commands
  {
    id: "help",
    name: "help",
    description: "Show all available commands",
    category: "Help",
    context: ["both"],
  },
  {
    id: "clear",
    name: "clear",
    description: "Clear chat history",
    category: "Help",
    context: ["both"],
  },
  ...ROUTINES.map((routine) => ({
    id: `routine-${routine.id}`,
    name: routine.slash,
    description: routine.job,
    category: "Routines",
    context: commandContextForRoutine(routine),
    coverSrc: getRoutineThumbSrc(routine.id),
    secondaryAction: "keep-going" as const,
    args: [
      {
        name: "keep",
        description: "Keep this running",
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

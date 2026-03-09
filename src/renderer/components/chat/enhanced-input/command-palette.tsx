import { useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../../lib/utils";
import { groupCommandsByCategory } from "../../../utils/command-helpers";
import type {
  Command,
  CommandContext,
} from "../../../hooks/use-command-palette";
import type { IconProps } from "@phosphor-icons/react";
import {
  FileTextIcon,
  CheckSquareIcon,
  ChatCircleIcon,
  CalendarIcon,
  QuestionIcon,
  VideoCameraIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  RecordIcon,
  ShareIcon,
  ArrowClockwiseIcon,
  DownloadIcon,
  XIcon,
  ListBulletsIcon,
  BrainIcon,
  ClockIcon,
  UsersIcon,
  HashIcon,
} from "@phosphor-icons/react";

interface CommandPaletteProps {
  isOpen: boolean;
  suggestions: Command[];
  selectedIndex: number;
  input: string;
  context: CommandContext;
  onSelect: (command: Command) => void;
  onClose: () => void;
  onHover?: (index: number) => void;
}

const COMMAND_ICONS: Record<string, React.ComponentType<IconProps>> = {
  // Meeting commands
  meetings: CalendarIcon,
  meeting: VideoCameraIcon,
  upcoming: ClockIcon,
  record: RecordIcon,
  summary: FileTextIcon,
  transcript: FileTextIcon,
  share: ShareIcon,
  regenerate: ArrowClockwiseIcon,
  export: DownloadIcon,

  // Task commands
  tasks: CheckSquareIcon,
  task: CheckSquareIcon,
  todo: CheckSquareIcon,
  suggestions: ListBulletsIcon,

  // Decision & Memory commands
  decisions: ChatCircleIcon,
  topics: HashIcon,
  memory: BrainIcon,

  // Organization commands
  folders: FolderIcon,
  folder: FolderIcon,
  search: MagnifyingGlassIcon,

  // Q&A commands
  ask: QuestionIcon,
  keypoints: ListBulletsIcon,
  participants: UsersIcon,
  timeline: ClockIcon,

  // Extract commands (meeting context)
  "decisions-meeting": ChatCircleIcon,
  "tasks-meeting": CheckSquareIcon,

  // Common commands
  help: QuestionIcon,
  clear: XIcon,
};

export function CommandPalette({
  isOpen,
  suggestions,
  selectedIndex,
  input: _input,
  context,
  onSelect,
  onClose: _onClose,
  onHover,
}: CommandPaletteProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Group commands by category
  const groupedCommands = useMemo(() => {
    return groupCommandsByCategory(suggestions);
  }, [suggestions]);

  // Flatten grouped commands for index tracking
  const flatCommands = useMemo(() => {
    return Array.from(groupedCommands.values()).flat();
  }, [groupedCommands]);

  // Find which command is selected by index
  const selectedCommand = flatCommands[selectedIndex];

  useEffect(() => {
    if (isOpen && listRef.current && selectedIndex >= 0) {
      // Find the selected element by data-index attribute
      const selectedElement = listRef.current.querySelector(
        `[data-command-index="${selectedIndex}"]`
      ) as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }
    }
  }, [isOpen, selectedIndex]);

  if (!isOpen || suggestions.length === 0) {
    return null;
  }

  const contextLabel = context.contextType === "meeting" ? "Meeting" : "Home";
  let currentIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.15 }}
          className="absolute bottom-full left-3 right-3 mb-2 z-50"
        >
          <div className="rounded-lg border border-border bg-card shadow-lg overflow-hidden">
            {/* Context indicator */}
            <div className="px-4 py-2 border-b border-border bg-muted/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  {contextLabel} Commands
                </span>
                <span className="text-xs text-muted-foreground">
                  {suggestions.length} available
                </span>
              </div>
            </div>

            {/* Commands list grouped by category */}
            <div className="max-h-[300px] overflow-y-auto" ref={listRef}>
              {Array.from(groupedCommands.entries()).map(
                ([category, commands]) => (
                  <div key={category}>
                    {/* Category header */}
                    <div className="px-4 py-1.5 bg-muted/20 border-b border-border/50">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                        {category}
                      </span>
                    </div>

                    {/* Commands in category */}
                    {commands.map((command) => {
                      const index = currentIndex++;
                      const Icon = COMMAND_ICONS[command.id] || QuestionIcon;
                      const isSelected = index === selectedIndex;

                      return (
                        <motion.button
                          key={command.id}
                          data-command-index={index}
                          type="button"
                          onClick={() => onSelect(command)}
                          onMouseEnter={() => {
                            if (onHover) {
                              onHover(index);
                            }
                          }}
                          className={cn(
                            "w-full flex items-start gap-3 px-4 py-2.5 text-left transition-colors",
                            isSelected
                              ? "bg-primary/10 text-foreground"
                              : "hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon
                            size={18}
                            weight={isSelected ? "fill" : "regular"}
                            className="mt-0.5 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">
                                /{command.name}
                              </span>
                              {command.args && command.args.length > 0 && (
                                <span className="text-xs text-muted-foreground">
                                  {command.args
                                    .map((arg) =>
                                      arg.optional
                                        ? `[${arg.name}]`
                                        : `<${arg.name}>`
                                    )
                                    .join(" ")}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {command.description}
                            </p>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                )
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border px-4 py-2 text-xs text-muted-foreground bg-muted/30">
              <div className="flex items-center justify-between">
                <span>↑↓ navigate • Enter select • Esc close</span>
                {selectedCommand && (
                  <span className="text-[10px] font-medium">
                    {selectedCommand.name}
                  </span>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

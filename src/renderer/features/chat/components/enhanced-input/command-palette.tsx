import { useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { groupCommandsByCategory } from "@renderer/utils/command-helpers";
import type {
  Command,
  CommandContext,
} from "@renderer/hooks/use-command-palette";
import {
  type IconProps,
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
} from "@renderer/lib/hugeicons";

/* ─────────────────────────────────────────────────────────
 * COMMAND PALETTE STORYBOARD
 *
 *    0ms   mount — opacity 0, y 6, scale 0.98
 *  140ms   settle — opacity 1, y 0, scale 1
 * ───────────────────────────────────────────────────────── */

const PALETTE_SPRING = {
  type: "spring" as const,
  visualDuration: 0.22,
  bounce: 0.1,
};

const PALETTE_MOTION = {
  initial: { opacity: 0, y: 6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 4, scale: 0.99 },
  transition: PALETTE_SPRING,
};

interface CommandPaletteProps {
  isOpen: boolean;
  suggestions: Command[];
  selectedIndex: number;
  input: string;
  context: CommandContext;
  onSelect: (command: Command) => void;
  onKeepGoing?: (command: Command) => void;
  onClose: () => void;
  onHover?: (index: number) => void;
}

const COMMAND_ICONS: Record<string, React.ComponentType<IconProps>> = {
  meetings: CalendarIcon,
  meeting: VideoCameraIcon,
  upcoming: ClockIcon,
  record: RecordIcon,
  summary: FileTextIcon,
  transcript: FileTextIcon,
  share: ShareIcon,
  regenerate: ArrowClockwiseIcon,
  export: DownloadIcon,
  tasks: CheckSquareIcon,
  task: CheckSquareIcon,
  todo: CheckSquareIcon,
  suggestions: ListBulletsIcon,
  decisions: ChatCircleIcon,
  topics: HashIcon,
  memory: BrainIcon,
  folders: FolderIcon,
  folder: FolderIcon,
  search: MagnifyingGlassIcon,
  ask: QuestionIcon,
  keypoints: ListBulletsIcon,
  participants: UsersIcon,
  timeline: ClockIcon,
  "decisions-meeting": ChatCircleIcon,
  "tasks-meeting": CheckSquareIcon,
  help: QuestionIcon,
  clear: XIcon,
};

function formatCommandArgs(command: Command): string | null {
  if (!command.args?.length) return null;

  return command.args
    .map((arg) => (arg.optional ? `[${arg.name}]` : `<${arg.name}>`))
    .join(" ");
}

export function CommandPalette({
  isOpen,
  suggestions,
  selectedIndex,
  input: _input,
  context: _context,
  onSelect,
  onKeepGoing,
  onClose: _onClose,
  onHover,
}: CommandPaletteProps) {
  const listRef = useRef<HTMLDivElement>(null);

  const groupedCommands = useMemo(() => {
    return groupCommandsByCategory(suggestions);
  }, [suggestions]);

  useEffect(() => {
    if (isOpen && listRef.current && selectedIndex >= 0) {
      const selectedElement = listRef.current.querySelector(
        `[data-command-index="${selectedIndex}"]`
      ) as HTMLElement;
      selectedElement?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [isOpen, selectedIndex]);

  if (!isOpen || suggestions.length === 0) {
    return null;
  }

  let currentIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          {...PALETTE_MOTION}
          className="absolute bottom-full left-0 right-0 z-50 mb-2 overflow-hidden rounded-xl border border-border/70 bg-popover/95 shadow-xl backdrop-blur-xl"
        >
          <div
            ref={listRef}
            className="max-h-[min(15rem,38vh)] overflow-y-auto p-1 scrollbar-thin"
          >
            {Array.from(groupedCommands.entries()).map(
              ([category, commands]) => (
                <div key={category} className="pb-0.5">
                  <div className="sticky top-0 z-[1] bg-popover/95 px-2 pb-1 pt-1.5 backdrop-blur-xl">
                    <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground/55">
                      {category}
                    </span>
                  </div>

                  {commands.map((command) => {
                    const index = currentIndex++;
                    const Icon = COMMAND_ICONS[command.id] || QuestionIcon;
                    const isSelected = index === selectedIndex;
                    const argsLabel = formatCommandArgs(command);

                    return (
                      <div
                        key={command.id}
                        data-command-index={index}
                        onMouseEnter={() => onHover?.(index)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5",
                          isSelected
                            ? "bg-accent/10 text-foreground"
                            : "text-muted-foreground hover:bg-muted/45 hover:text-foreground"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(command)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md",
                              isSelected ? "bg-accent/15" : "bg-muted/40"
                            )}
                          >
                            {command.coverSrc ? (
                              <img
                                src={command.coverSrc}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Icon
                                size={14}
                                weight={isSelected ? "fill" : "regular"}
                                className="shrink-0"
                              />
                            )}
                          </span>

                          <span className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="shrink-0 text-[13px] font-medium text-foreground">
                              /{command.name}
                            </span>
                            {argsLabel ? (
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground/75">
                                {argsLabel}
                              </span>
                            ) : null}
                            <span className="min-w-0 truncate text-xs text-muted-foreground">
                              {command.description}
                            </span>
                          </span>
                        </button>
                        {command.secondaryAction === "keep-going" && onKeepGoing ? (
                          <button
                            type="button"
                            onClick={() => onKeepGoing(command)}
                            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            Keep going
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

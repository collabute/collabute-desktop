import { useCallback } from "react";
import type {
  Command,
  CommandContext,
} from "@renderer/hooks/use-command-palette";
import {
  buildSubscribeChatPrompt,
  buildTryNowPrompt,
  getRoutineById,
} from "@renderer/features/schedules/lib/routines";
import { t } from "@renderer/lib/i18n";

export type CommandExecutionType = "chat" | "action" | "navigation" | "api";

export interface CommandExecutorCallbacks {
  onSendMessage?: (message: string) => void;
  onNavigate?: (path: string, params?: Record<string, string>) => void;
  onAction?: (action: string, payload: unknown) => void;
  onStartRecording?: () => void;
  onClearChat?: () => void;
}

export interface UseCommandExecutorResult {
  executeCommand: (
    command: Command,
    args: string[],
    context: CommandContext
  ) => Promise<void>;
}

export function useCommandExecutor(
  callbacks: CommandExecutorCallbacks
): UseCommandExecutorResult {
  const executeCommand = useCallback(
    async (
      command: Command,
      args: string[],
      context: CommandContext
    ): Promise<void> => {
      try {
        // Handle command-specific execution
        switch (command.id) {
          // Home context - Meeting Management
          case "meetings": {
            const filter = args[0] || "";
            const message = filter
              ? t("Show me meetings from {filter}", { filter })
              : t("Show me recent meetings");
            callbacks.onSendMessage?.(message);
            break;
          }

          case "meeting": {
            const meetingId = args[0];
            if (meetingId) {
              callbacks.onNavigate?.("meeting", { id: meetingId });
            } else {
              callbacks.onSendMessage?.(
                t("Which meeting would you like to open?")
              );
            }
            break;
          }

          case "upcoming": {
            callbacks.onSendMessage?.(t("Show me upcoming calendar events"));
            break;
          }

          case "record": {
            callbacks.onStartRecording?.();
            break;
          }

          // Home context - Task Management
          case "tasks": {
            if (context.contextType === "meeting") {
              // In meeting context, extract tasks
              callbacks.onSendMessage?.(t("Extract tasks from this meeting"));
            } else {
              // In home context, list tasks
              const filter = args[0] || "";
              const message = filter
                ? t("Show me my {filter} tasks", { filter })
                : t("Show me my tasks");
              callbacks.onSendMessage?.(message);
            }
            break;
          }

          case "todo": {
            callbacks.onSendMessage?.(t("Show me my open tasks"));
            break;
          }

          case "task": {
            const title = args.join(" ");
            if (title) {
              callbacks.onSendMessage?.(t("Create a task: {title}", { title }));
            } else {
              callbacks.onSendMessage?.(
                t("What task would you like to create?")
              );
            }
            break;
          }

          case "suggestions": {
            callbacks.onAction?.("show-suggestions", {});
            break;
          }

          // Home context - Decisions & Memory
          case "decisions": {
            if (context.contextType === "meeting") {
              // In meeting context, extract decisions
              callbacks.onSendMessage?.(
                t("Extract decisions from this meeting")
              );
            } else {
              // In home context, list decisions
              const topic = args.join(" ");
              const message = topic
                ? t("Show me decisions about {topic}", { topic })
                : t("Show me recent decisions");
              callbacks.onSendMessage?.(message);
            }
            break;
          }

          case "topics": {
            callbacks.onSendMessage?.(
              t("Show me active topics across meetings")
            );
            break;
          }

          case "memory": {
            callbacks.onSendMessage?.(
              t("Show me organizational memory insights")
            );
            break;
          }

          // Home context - Organization
          case "folders": {
            callbacks.onSendMessage?.(t("Show me my folders"));
            break;
          }

          case "folder": {
            const folderName = args.join(" ");
            if (context.contextType === "meeting" && context.meetingId) {
              // Meeting context: add to folder
              if (folderName) {
                callbacks.onAction?.("add-to-folder", {
                  meetingId: context.meetingId,
                  folderName,
                });
              } else {
                callbacks.onAction?.("show-folder-picker", {
                  meetingId: context.meetingId,
                });
              }
            } else {
              // Home context: open folder
              if (folderName) {
                callbacks.onAction?.("open-folder", { name: folderName });
              } else {
                callbacks.onSendMessage?.(
                  t("Which folder would you like to open?")
                );
              }
            }
            break;
          }

          case "search": {
            const query = args.join(" ");
            if (query) {
              callbacks.onSendMessage?.(t("Search for: {query}", { query }));
            } else {
              callbacks.onSendMessage?.(
                t("What would you like to search for?")
              );
            }
            break;
          }

          // Meeting context - Meeting Actions
          case "summary": {
            if (context.meetingId) {
              callbacks.onAction?.("show-summary", {
                meetingId: context.meetingId,
              });
            } else {
              callbacks.onSendMessage?.(t("Show me the meeting summary"));
            }
            break;
          }

          case "transcript": {
            if (context.meetingId) {
              callbacks.onAction?.("show-transcript", {
                meetingId: context.meetingId,
              });
            } else {
              callbacks.onSendMessage?.(t("Show me the full transcript"));
            }
            break;
          }

          case "share": {
            if (context.meetingId) {
              callbacks.onAction?.("share-meeting", {
                meetingId: context.meetingId,
              });
            } else {
              callbacks.onSendMessage?.(t("Share this meeting to Slack"));
            }
            break;
          }

          case "regenerate": {
            if (context.meetingId) {
              callbacks.onAction?.("regenerate-summary", {
                meetingId: context.meetingId,
              });
            } else {
              callbacks.onSendMessage?.(t("Regenerate the meeting summary"));
            }
            break;
          }

          case "export": {
            if (context.meetingId) {
              callbacks.onAction?.("export-meeting", {
                meetingId: context.meetingId,
              });
            } else {
              callbacks.onSendMessage?.(t("Export this meeting data"));
            }
            break;
          }

          // Meeting context - Q&A
          case "ask": {
            const question = args.join(" ");
            if (question) {
              callbacks.onSendMessage?.(question);
            } else {
              callbacks.onSendMessage?.(
                t("What would you like to know about this meeting?")
              );
            }
            break;
          }

          case "keypoints": {
            callbacks.onSendMessage?.(
              t("What are the key discussion points from this meeting?")
            );
            break;
          }

          case "participants": {
            callbacks.onSendMessage?.(
              t(
                "Who participated in this meeting and what did they contribute?"
              )
            );
            break;
          }

          case "timeline": {
            callbacks.onSendMessage?.(
              t("Show me the meeting timeline with key moments")
            );
            break;
          }

          // Meeting context - Extract
          case "decisions-meeting": {
            callbacks.onSendMessage?.(t("Extract decisions from this meeting"));
            break;
          }

          case "tasks-meeting": {
            callbacks.onSendMessage?.(t("Extract tasks from this meeting"));
            break;
          }

          // Common commands
          case "help": {
            callbacks.onAction?.("show-help", {});
            break;
          }

          case "clear": {
            callbacks.onClearChat?.();
            break;
          }

          default: {
            if (command.id.startsWith("routine-")) {
              const routine = getRoutineById(
                command.id.slice("routine-".length)
              );
              if (routine) {
                const keep = args[0]?.toLowerCase() === "keep";
                callbacks.onSendMessage?.(
                  keep
                    ? buildSubscribeChatPrompt(routine)
                    : buildTryNowPrompt(routine, {
                        meetingId: context.meetingId ?? undefined,
                      })
                );
                break;
              }
            }
            const message = `/${command.name}${args.length > 0 ? ` ${args.join(" ")}` : ""}`;
            callbacks.onSendMessage?.(message);
          }
        }
      } catch (error) {
        console.error("[useCommandExecutor] Error executing command:", error);
        // Fallback to sending as message
        const message = `/${command.name}${args.length > 0 ? ` ${args.join(" ")}` : ""}`;
        callbacks.onSendMessage?.(message);
      }
    },
    [callbacks]
  );

  return {
    executeCommand,
  };
}

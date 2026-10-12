import type {
  Command,
  CommandContext,
} from "@renderer/hooks/use-command-palette";
import { t } from "@renderer/lib/i18n";

export function filterCommandsByContext(
  commands: Command[],
  context: CommandContext
): Command[] {
  return commands.filter((cmd) => {
    if (!cmd.context || cmd.context.length === 0) {
      return true; // No context restriction means available everywhere
    }
    return (
      cmd.context.includes("both") || cmd.context.includes(context.contextType)
    );
  });
}

export function groupCommandsByCategory(
  commands: Command[]
): Map<string, Command[]> {
  const grouped = new Map<string, Command[]>();

  commands.forEach((cmd) => {
    const category = cmd.category || t("Other");
    if (!grouped.has(category)) {
      grouped.set(category, []);
    }
    grouped.get(category)!.push(cmd);
  });

  return grouped;
}

export function validateCommandArgs(
  command: Command,
  args: string[]
): { valid: boolean; error?: string } {
  if (!command.args || command.args.length === 0) {
    return { valid: true };
  }

  const requiredArgs = command.args.filter((arg) => !arg.optional);
  if (args.length < requiredArgs.length) {
    return {
      valid: false,
      error: t("Missing required arguments. Required: {args}", {
        args: requiredArgs.map((a) => a.name).join(", "),
      }),
    };
  }

  return { valid: true };
}

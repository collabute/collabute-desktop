import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import { useTheme } from "@renderer/lib/theme/theme-provider";
import { cn } from "@renderer/lib/utils";

interface RoutineBriefProps {
  text: string;
  streaming?: boolean;
  className?: string;
}

export function RoutineBrief({
  text,
  streaming = false,
  className,
}: RoutineBriefProps) {
  const { resolvedTheme } = useTheme();
  return (
    <article
      dir="auto"
      className={cn(
        "prose prose-neutral prose-sm max-w-none prose-p:leading-relaxed",
        resolvedTheme === "dark" && "prose-invert",
        className
      )}
    >
      <Streamdown
        mode={streaming ? "streaming" : "static"}
        plugins={{ code }}
        linkSafety={STREAMDOWN_LINK_SAFETY}
      >
        {text}
      </Streamdown>
    </article>
  );
}

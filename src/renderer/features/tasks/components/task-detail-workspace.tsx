import { useLayoutEffect, useRef } from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";

export function TaskTitleEditor({
  value,
  onChange,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const resize = () => {
      element.style.height = "auto";
      const borderHeight = element.offsetHeight - element.clientHeight;
      element.style.height = `${element.scrollHeight + borderHeight}px`;
    };
    resize();
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth !== width) {
        width = element.clientWidth;
        resize();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={t("Task title")}
      aria-invalid={invalid}
      aria-describedby={invalid ? "task-title-error" : undefined}
      value={value}
      placeholder={t("Untitled task")}
      onChange={(event) => onChange(event.target.value.replace(/\r?\n/g, " "))}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className={cn(
        "font-display -mx-2 block min-h-11 w-[calc(100%+1rem)] resize-none overflow-hidden rounded-[12px] border border-transparent bg-transparent px-2 py-1 text-[34px] leading-[1.1] tracking-[-0.028em] text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:bg-foreground/[0.03] focus:border-border focus:bg-card/60 focus:ring-2 focus:ring-ring/30",
        invalid && "border-destructive/50 text-destructive"
      )}
    />
  );
}

export function TaskDetailLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="@container/task h-full overflow-hidden bg-background"
    >
      <span className="sr-only">{t("Loading task details…")}</span>
      <div
        aria-hidden="true"
        className="mx-auto max-w-[1040px] px-5 pt-6 @[860px]/task:px-8 @[860px]/task:pt-8"
      >
        <div className="ui-skeleton mb-6 h-4 w-28 rounded" />
        <div className="ui-skeleton mb-7 h-9 w-3/4 rounded-lg" />
        <div className="grid gap-7 @[860px]/task:grid-cols-[minmax(0,1fr)_224px] @[860px]/task:gap-8">
          <div className="grid grid-cols-2 gap-4 @[860px]/task:col-start-2 @[860px]/task:row-start-1 @[860px]/task:grid-cols-1">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="ui-skeleton h-8 rounded-lg" />
            ))}
          </div>
          <div className="space-y-3 @[860px]/task:col-start-1 @[860px]/task:row-start-1">
            <div className="ui-skeleton mb-5 h-4 w-24 rounded" />
            {["w-full", "w-11/12", "w-4/5", "w-2/3"].map((width) => (
              <div
                key={width}
                className={cn("ui-skeleton h-3 rounded", width)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

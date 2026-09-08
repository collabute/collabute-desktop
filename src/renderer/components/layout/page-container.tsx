import { cn } from "@renderer/lib/utils";

/** Centered page column — matches Home briefing width */
export const PAGE_CONTAINER_CLASS =
  "mx-auto w-full max-w-4xl px-4 sm:px-6 xl:px-8";

/** Standard page padding and section spacing */
export const PAGE_CONTENT_CLASS = cn(
  PAGE_CONTAINER_CLASS,
  "py-5 sm:py-7 space-y-6"
);

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
}

export function PageContainer({ children, className }: PageContainerProps) {
  return <div className={cn(PAGE_CONTAINER_CLASS, className)}>{children}</div>;
}

interface PageScrollLayoutProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

/** Full-height page with a centered, scrollable content column */
export function PageScrollLayout({
  children,
  className,
  contentClassName,
}: PageScrollLayoutProps) {
  return (
    <div
      className={cn(
        "ui-page-enter flex h-full min-h-0 min-w-0 flex-col bg-background",
        className
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={cn(
            "@container/page",
            PAGE_CONTENT_CLASS,
            contentClassName
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

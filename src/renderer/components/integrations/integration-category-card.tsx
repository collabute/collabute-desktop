import { cn } from "../../lib/utils";
import type { IntegrationCategoryCardProps } from "./types";

export function IntegrationCategoryCard({
  title,
  children,
  className,
  "data-tour": dataTour,
}: IntegrationCategoryCardProps) {
  return (
    <section data-tour={dataTour} className={cn("flex flex-col gap-3", className)}>
      <header>
        <h3 className="text-label">{title}</h3>
      </header>
      {children}
    </section>
  );
}

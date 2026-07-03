import { cn } from "@renderer/lib/utils";

type IntegrationCategoryListProps = {
  children: React.ReactNode;
  className?: string;
};

export function IntegrationCategoryList({
  children,
  className,
}: IntegrationCategoryListProps) {
  return (
    <div className={cn("flex flex-col gap-10", className)}>{children}</div>
  );
}

type IntegrationProviderGridProps = {
  children: React.ReactNode;
  className?: string;
  "data-tour"?: string;
};

export function IntegrationProviderGrid({
  children,
  className,
  "data-tour": dataTour,
}: IntegrationProviderGridProps) {
  return (
    <div
      data-tour={dataTour}
      className={cn("grid grid-cols-1 gap-3 md:grid-cols-2", className)}
    >
      {children}
    </div>
  );
}

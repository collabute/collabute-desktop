import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { IntegrationCategoryFilter } from "./integration-category-filter";
import { IntegrationProviderCard } from "./integration-provider-card";
import { IntegrationProviderGrid } from "./integration-category-grid";
import type { IntegrationProviderCardProps } from "./types";

export type IntegrationProviderConfig = IntegrationProviderCardProps & {
  id: string;
  categoryId: string;
};

export type IntegrationCategoryConfig = {
  id: string;
  title: string;
  providers: Omit<IntegrationProviderConfig, "categoryId">[];
};

type IntegrationsBentoViewProps = {
  title?: string;
  errorMessage: string | null;
  categories: IntegrationCategoryConfig[];
  manageDialog: ReactNode;
  providerDialog?: ReactNode;
  showCategoryFilter?: boolean;
};

export function IntegrationsBentoView({
  title = "Integrations",
  errorMessage,
  categories,
  manageDialog,
  providerDialog,
  showCategoryFilter = true,
}: IntegrationsBentoViewProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");

  const allProviders = useMemo(
    () =>
      categories.flatMap((category) =>
        category.providers.map((provider) => ({
          ...provider,
          categoryId: category.id,
        }))
      ),
    [categories]
  );

  const filterOptions = useMemo(
    () => [
      { id: "all", label: "All", count: allProviders.length },
      ...categories.map((category) => ({
        id: category.id,
        label: category.title,
        count: category.providers.length,
      })),
    ],
    [allProviders.length, categories]
  );

  const visibleProviders = useMemo(() => {
    if (selectedCategoryId === "all") return allProviders;
    return allProviders.filter(
      (provider) => provider.categoryId === selectedCategoryId
    );
  }, [allProviders, selectedCategoryId]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-label">{title}</h3>
        {showCategoryFilter ? (
          <IntegrationCategoryFilter
            options={filterOptions}
            value={selectedCategoryId}
            onChange={setSelectedCategoryId}
          />
        ) : null}
      </div>

      {errorMessage ? (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <HugeiconsIcon
            icon={Cancel01Icon}
            weight="regular"
            className="h-4 w-4 shrink-0"
          />
          {errorMessage}
        </div>
      ) : null}

      {providerDialog}
      {manageDialog}

      <IntegrationProviderGrid>
        {visibleProviders.map((provider) => (
          <IntegrationProviderCard
            key={provider.id}
            name={provider.name}
            description={provider.description}
            subtitle={provider.subtitle}
            logo={provider.logo}
            status={provider.status}
            onConnect={provider.onConnect}
            onManage={provider.onManage}
            onReconnect={provider.onReconnect}
            onSetup={provider.onSetup}
            data-tour={
              provider.id === "linear" ? "connect-first-integration" : undefined
            }
          />
        ))}
      </IntegrationProviderGrid>
    </div>
  );
}

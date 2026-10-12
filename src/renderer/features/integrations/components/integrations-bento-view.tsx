import { t } from "@renderer/lib/i18n";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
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
  title = t("Your tools"),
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
      { id: "all", label: t("All"), count: allProviders.length },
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h2 className="text-eyebrow">{title}</h2>
        {showCategoryFilter ? (
          <IntegrationCategoryFilter
            options={filterOptions}
            value={selectedCategoryId}
            onChange={setSelectedCategoryId}
          />
        ) : null}
      </div>

      {errorMessage ? (
        <InlineNotice tone="error">{errorMessage}</InlineNotice>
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

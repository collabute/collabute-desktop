export type PremiumIntegrationAccess =
  | "loading"
  | "unavailable"
  | "upgrade"
  | "allowed";

export function getPremiumIntegrationAccess({
  isLoading,
  isError,
  canUsePremiumIntegrations,
}: {
  isLoading: boolean;
  isError: boolean;
  canUsePremiumIntegrations: boolean | undefined;
}): PremiumIntegrationAccess {
  if (isLoading) return "loading";
  if (isError || canUsePremiumIntegrations === undefined) return "unavailable";
  return canUsePremiumIntegrations ? "allowed" : "upgrade";
}

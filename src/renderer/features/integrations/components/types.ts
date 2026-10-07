import type { ReactNode } from "react";

export type IntegrationTileStatus =
  | { kind: "disconnected" }
  | { kind: "connected" }
  | { kind: "needs_setup"; label?: string }
  | { kind: "needs_reauth"; label?: string; actionLabel?: string }
  | { kind: "disabled"; reason: string; onUpgrade?: () => void }
  | { kind: "pending"; action: "connect" | "disconnect" };

export type IntegrationProviderCardProps = {
  name: string;
  description?: string;
  subtitle?: string;
  logo: ReactNode;
  status: IntegrationTileStatus;
  onConnect?: () => void;
  onManage?: () => void;
  onReconnect?: () => void;
  onSetup?: () => void;
  className?: string;
  "data-tour"?: string;
};

/** @deprecated Use IntegrationProviderCardProps */
export type IntegrationProviderTileProps = IntegrationProviderCardProps;

export type IntegrationCategoryCardProps = {
  title: string;
  children: ReactNode;
  className?: string;
  "data-tour"?: string;
};

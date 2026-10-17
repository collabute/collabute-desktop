import { useEffect, useState, type ReactNode } from "react";
import { t } from "@renderer/lib/i18n";
import {
  IntegrationProviderLogo,
  type IntegrationCategoryConfig,
  type IntegrationTileStatus,
} from "@renderer/features/integrations/components";
import { useCaldavAccounts } from "@renderer/features/integrations/hooks/use-caldav-queries";
import { caldavAccountLabel } from "@renderer/features/integrations/lib/caldav-form";
import type {
  BookingProvider,
  CaldavAccount,
  IntegrationsStatusSnapshot,
} from "@shared/types";
import { CaldavAccountsDialog } from "./caldav-accounts-dialog";
import {
  CaldavConnectDialog,
  type CaldavConnectFlow,
} from "./caldav-connect-dialog";
import { CaldavReauthDialog } from "./caldav-reauth-dialog";
import {
  BOOKING_PROVIDER_META,
  BookingProviderManageDialog,
  useBookingProviderConnection,
} from "./booking-providers";

type ProviderTile = IntegrationCategoryConfig["providers"][number];
type CaldavKind = "icloud" | "other";

const KIND_META: Record<
  CaldavKind,
  { id: string; name: () => string; logoSrc: string; description: () => string }
> = {
  icloud: {
    id: "icloud",
    name: () => "iCloud Calendar",
    logoSrc: "/icloud-logo.svg",
    description: () => t("Read and add events on your iCloud calendars"),
  },
  other: {
    id: "caldav",
    name: () => t("Other calendar"),
    logoSrc: "/caldav-logo.svg",
    description: () =>
      t("Fastmail, Yahoo, Zoho, Nextcloud, or any CalDAV server"),
  },
};

function kindOf(account: CaldavAccount): CaldavKind {
  return account.preset === "icloud" ? "icloud" : "other";
}

interface UseCalendarProviderTilesOptions {
  snapshot: Pick<IntegrationsStatusSnapshot, "caldav" | "calendly" | "calcom">;
  onError: (message: string | null) => void;
  onChanged: () => void;
}

/**
 * Tiles and dialogs for iCloud, other CalDAV hosts, Calendly, and Cal.com.
 * Kept out of integrations-settings.tsx so that file only places the tiles.
 */
export function useCalendarProviderTiles({
  snapshot,
  onError,
  onChanged,
}: UseCalendarProviderTilesOptions): {
  calendarTiles: ProviderTile[];
  schedulingTiles: ProviderTile[];
  dialogs: ReactNode;
} {
  const accountsQuery = useCaldavAccounts();
  const accounts = accountsQuery.data ?? [];
  const [defaultEmail, setDefaultEmail] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectFlow, setConnectFlow] = useState<CaldavConnectFlow>({
    kind: "icloud",
  });
  const [accountsDialog, setAccountsDialog] = useState<CaldavKind | null>(
    null
  );
  const [returnTo, setReturnTo] = useState<CaldavKind | null>(null);
  const [reauthAccount, setReauthAccount] = useState<CaldavAccount | null>(
    null
  );
  const [bookingDialog, setBookingDialog] = useState<BookingProvider | null>(
    null
  );

  const calendly = useBookingProviderConnection("calendly", snapshot.calendly, {
    onError,
    onChanged,
  });
  const calcom = useBookingProviderConnection("calcom", snapshot.calcom, {
    onError,
    onChanged,
  });
  const booking = { calendly, calcom };

  useEffect(() => {
    let cancelled = false;
    void window.collabute.auth
      .getUser()
      .then((user) => {
        if (!cancelled) setDefaultEmail(user?.email ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const openConnect = (flow: CaldavConnectFlow) => {
    onError(null);
    setConnectFlow(flow);
    setConnectOpen(true);
  };

  const leaveAccountsDialog = () => {
    setReturnTo(accountsDialog);
    setAccountsDialog(null);
  };

  const restoreAccountsDialog = () => {
    if (returnTo) setAccountsDialog(returnTo);
    setReturnTo(null);
  };

  const caldavTile = (kind: CaldavKind): ProviderTile => {
    const meta = KIND_META[kind];
    const list = accounts.filter((account) => kindOf(account) === kind);
    const needingReauth = list.filter(
      (account) => account.status === "needs_reauth"
    );
    const loadFailed =
      accountsQuery.isError && !accountsQuery.data && snapshot.caldav.connected;

    const status = ((): IntegrationTileStatus => {
      if (accountsQuery.isLoading && snapshot.caldav.connected) {
        return { kind: "pending", action: "connect" };
      }
      if (loadFailed) {
        return {
          kind: "needs_reauth",
          label: t("Couldn't load your accounts"),
          actionLabel: t("Retry"),
        };
      }
      if (needingReauth.length > 0) return { kind: "needs_reauth" };
      if (list.length > 0) return { kind: "connected" };
      return { kind: "disconnected" };
    })();

    const subtitle =
      list.length === 1
        ? caldavAccountLabel(list[0])
        : list.length > 1
          ? t("{count} accounts", { count: list.length })
          : undefined;

    return {
      id: meta.id,
      name: meta.name(),
      description: meta.description(),
      subtitle,
      logo: <IntegrationProviderLogo src={meta.logoSrc} alt={meta.name()} />,
      status,
      onConnect: () => openConnect({ kind }),
      onManage: () => setAccountsDialog(kind),
      onReconnect: () => {
        if (loadFailed) {
          void accountsQuery.refetch();
          return;
        }
        if (needingReauth.length === 1) {
          setReauthAccount(needingReauth[0]);
          return;
        }
        setAccountsDialog(kind);
      },
    };
  };

  const bookingTile = (provider: BookingProvider): ProviderTile => {
    const meta = BOOKING_PROVIDER_META[provider];
    const connection = booking[provider];
    return {
      id: provider,
      name: meta.label,
      description: t("Booking details and invitee answers on your meetings"),
      subtitle:
        connection.status.email ?? connection.status.displayName ?? undefined,
      logo: <IntegrationProviderLogo src={meta.logoSrc} alt={meta.label} />,
      status: connection.tileStatus(),
      onConnect: () => void connection.connect(),
      onManage: () => setBookingDialog(provider),
      onReconnect: () => void connection.connect(),
    };
  };

  const accountsForDialog = accountsDialog
    ? accounts.filter((account) => kindOf(account) === accountsDialog)
    : [];

  const dialogs = (
    <>
      <CaldavConnectDialog
        open={connectOpen}
        flow={connectFlow}
        defaultEmail={defaultEmail}
        onOpenChange={(open) => {
          setConnectOpen(open);
          if (!open && connectFlow.kind === "manage") restoreAccountsDialog();
        }}
      />
      <CaldavReauthDialog
        account={reauthAccount}
        onOpenChange={(open) => {
          if (open) return;
          setReauthAccount(null);
          restoreAccountsDialog();
        }}
      />
      <CaldavAccountsDialog
        open={accountsDialog !== null && accountsForDialog.length > 0}
        title={accountsDialog ? KIND_META[accountsDialog].name() : ""}
        logoSrc={accountsDialog ? KIND_META[accountsDialog].logoSrc : ""}
        accounts={accountsForDialog}
        onOpenChange={(open) => {
          if (!open) setAccountsDialog(null);
        }}
        onManageCalendars={(account) => {
          leaveAccountsDialog();
          openConnect({ kind: "manage", account });
        }}
        onReconnect={(account) => {
          leaveAccountsDialog();
          setReauthAccount(account);
        }}
        onAddAccount={() => {
          const kind = accountsDialog ?? "icloud";
          setAccountsDialog(null);
          setReturnTo(null);
          openConnect({ kind });
        }}
      />
      <BookingProviderManageDialog
        provider={bookingDialog}
        status={bookingDialog ? booking[bookingDialog].status : { connected: false }}
        isDisconnecting={
          bookingDialog ? booking[bookingDialog].isDisconnecting : false
        }
        onOpenChange={(open) => {
          if (!open) setBookingDialog(null);
        }}
        onDisconnect={() => {
          if (!bookingDialog) return;
          void booking[bookingDialog].disconnect().then((ok) => {
            if (ok) setBookingDialog(null);
          });
        }}
        onReconnect={() => {
          if (!bookingDialog) return;
          const provider = bookingDialog;
          setBookingDialog(null);
          void booking[provider].connect();
        }}
      />
    </>
  );

  return {
    calendarTiles: [caldavTile("icloud"), caldavTile("other")],
    schedulingTiles: (["calendly", "calcom"] as const)
      .filter(
        (provider) =>
          booking[provider].status.connected ||
          booking[provider].status.available !== false
      )
      .map(bookingTile),
    dialogs,
  };
}

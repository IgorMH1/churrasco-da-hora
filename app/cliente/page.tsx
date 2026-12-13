"use client";

import { type SetStateAction, useCallback, useState } from "react";
import { AuthGuardLoader } from "../../components/layout/AuthGuardLoader";
import {
  PortalHeader,
  PortalNavigationTab,
} from "../../components/layout/PortalHeader";
import { usePortalAuthGuard } from "../../hooks/usePortalAuthGuard";
import { EventRecord } from "../../models/event.model";
import { UserAccount, UserRole } from "../../models/user.model";
import { ClientEventsTab } from "../../tabs/client/ClientEventsTab";
import { ClientMyAccountTab } from "../../tabs/client/ClientMyAccountTab";

type ClientTabId = "EVENTOS" | "MINHA_CONTA";

const CLIENT_ALLOWED_ROLES: readonly UserRole[] = ["CLIENTE", "ADM"];

const CLIENT_PORTAL_TABS: PortalNavigationTab[] = [
  { id: "EVENTOS", label: "📅 Meus Eventos & Reservas" },
  { id: "MINHA_CONTA", label: "👤 Minha Conta" },
];

export default function ClientPortalOrchestrator() {
  const {
    isCheckingAuth,
    currentUser,
    dataset,
    setCurrentUser,
    setDataset,
    handleLogout,
  } = usePortalAuthGuard({
    allowedRoles: CLIENT_ALLOWED_ROLES,
  });

  const [activeTab, setActiveTab] = useState<ClientTabId>("EVENTOS");

  const handleEventsUpdated = useCallback(
    (nextEvents: SetStateAction<EventRecord[]>) => {
      setDataset((previous) => ({
        ...previous,
        events:
          typeof nextEvents === "function"
            ? nextEvents(previous.events)
            : nextEvents,
      }));
    },
    [setDataset],
  );

  const handleAccountUpdated = useCallback(
    (updatedUsers: UserAccount[], updatedUser: UserAccount) => {
      setDataset((previous) => ({ ...previous, users: updatedUsers }));
      setCurrentUser(updatedUser);
    },
    [setDataset, setCurrentUser],
  );

  if (isCheckingAuth || !currentUser) {
    return <AuthGuardLoader portalName="Portal do Cliente" />;
  }

  return (
    <div className="min-h-screen bg-[#0A0E17] text-slate-100 flex flex-col">
      <PortalHeader
        portalTitle="Portal do Cliente · Churrasco dos Da Hora"
        portalSubtitle="Acompanhamento de reservas, solicitações e credencial corporativa"
        currentUser={currentUser}
        tabs={CLIENT_PORTAL_TABS}
        activeTabId={activeTab}
        onSelectTab={(id) => setActiveTab(id as ClientTabId)}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "EVENTOS" && (
          <ClientEventsTab
            currentUser={currentUser}
            allEvents={dataset.events}
            onEventsUpdated={handleEventsUpdated}
          />
        )}

        {activeTab === "MINHA_CONTA" && (
          <ClientMyAccountTab
            currentUser={currentUser}
            allUsers={dataset.users}
            onAccountUpdated={handleAccountUpdated}
          />
        )}
      </main>
    </div>
  );
}
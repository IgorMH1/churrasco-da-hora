"use client";

import { type SetStateAction, useCallback, useState } from "react";
import { AuthGuardLoader } from "../../components/layout/AuthGuardLoader";
import {
  PortalHeader,
  PortalNavigationTab,
} from "../../components/layout/PortalHeader";
import { usePortalAuthGuard } from "../../hooks/usePortalAuthGuard";
import { EventRecord } from "../../models/event.model";
import { RoleParameterRule } from "../../models/staff.model";
import { UserAccount, UserRole } from "../../models/user.model";
import { getRoleParameterRulesFromStorage } from "../../repositories/governance.repository";
import { StaffMyAccountTab } from "../../tabs/staff/StaffMyAccountTab";
import { StaffScheduleTab } from "../../tabs/staff/StaffScheduleTab";

type StaffPortalTabId = "ESCALA" | "MINHA_CONTA";

const STAFF_ALLOWED_ROLES: readonly UserRole[] = [
  "EQUIPE_EXTERNA",
  "EQUIPE_INTERNA",
];

const STAFF_PORTAL_TABS: PortalNavigationTab[] = [
  { id: "ESCALA", label: "📋 Minha Escala & Diárias por Turno" },
  { id: "MINHA_CONTA", label: "🪪 Minha Conta & Credencial" },
];

export default function ExternalStaffPortalOrchestrator() {
  const {
    isCheckingAuth,
    currentUser,
    dataset,
    setCurrentUser,
    setDataset,
    handleLogout,
  } = usePortalAuthGuard({
    allowedRoles: STAFF_ALLOWED_ROLES,
  });

  const [activeTab, setActiveTab] = useState<StaffPortalTabId>("ESCALA");
  const [roleRules] = useState<RoleParameterRule[]>(() =>
    getRoleParameterRulesFromStorage(),
  );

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
    return <AuthGuardLoader portalName="Portal da Equipe Credenciada" />;
  }

  return (
    <div className="min-h-screen bg-[#0A0E17] text-slate-100 flex flex-col">
      <PortalHeader
        portalTitle="Portal da Equipe Operacional · Churrasco dos Da Hora"
        portalSubtitle="Consulta de escala mensal, confirmação de presença e diárias por turno"
        currentUser={currentUser}
        tabs={STAFF_PORTAL_TABS}
        activeTabId={activeTab}
        onSelectTab={(id) => setActiveTab(id as StaffPortalTabId)}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "ESCALA" && (
          <StaffScheduleTab
            currentUser={currentUser}
            allEvents={dataset.events}
            roleRules={roleRules}
            onEventsUpdated={handleEventsUpdated}
          />
        )}

        {activeTab === "MINHA_CONTA" && (
          <StaffMyAccountTab
            currentUser={currentUser}
            allUsers={dataset.users}
            onAccountUpdated={handleAccountUpdated}
          />
        )}
      </main>
    </div>
  );
}
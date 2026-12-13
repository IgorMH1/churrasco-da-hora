"use client";

import { type SetStateAction, useCallback, useEffect, useState } from "react";
import { AuthGuardLoader } from "../../components/layout/AuthGuardLoader";
import {
  PortalHeader,
  PortalNavigationTab,
} from "../../components/layout/PortalHeader";
import { ApiHealthMonitorModal } from "../../components/modals/ApiHealthMonitorModal";
import { EventScaleEditModal } from "../../components/modals/EventScaleEditModal";
import { QuickEventScheduleModal } from "../../components/modals/QuickEventScheduleModal";
import { FeedbackBanner } from "../../components/shared/FeedbackBanner";
import { usePortalAuthGuard } from "../../hooks/usePortalAuthGuard";
import { CreateEventDto, EventRecord } from "../../models/event.model";
import {
  ApiHealthStatus,
  BackupLogRecord,
  EmergencyMaintenanceState,
} from "../../models/governance.model";
import { RoleParameterRule } from "../../models/staff.model";
import { UserAccount, UserRole } from "../../models/user.model";
import { saveEventsToStorage } from "../../repositories/event.repository";
import {
  getEmergencyMaintenanceState,
  getRoleParameterRulesFromStorage,
} from "../../repositories/governance.repository";
import { syncAllTablesFromUsersList } from "../../repositories/user.repository";
import { notifyClientOnEventConfirmation } from "../../services/eventSchedule.service";
import { checkAllApisHealth } from "../../services/governance.service";
import { AdminBackupGovernanceTab } from "../../tabs/admin/AdminBackupGovernanceTab";
import { AdminDashboardTab } from "../../tabs/admin/AdminDashboardTab";
import { AdminEventsManagementTab } from "../../tabs/admin/AdminEventsManagementTab";
import { AdminMyAccountTab } from "../../tabs/admin/AdminMyAccountTab";
import { AdminRuleParametersTab } from "../../tabs/admin/AdminRuleParametersTab";
import { AdminUsersRegistryTab } from "../../tabs/admin/AdminUsersRegistryTab";
import { isStaffMemberInList } from "../../utils/stringFormatters";

type AdminPortalTabId =
  | "DASHBOARD"
  | "EVENTOS"
  | "CADASTROS"
  | "PARAMETROS"
  | "MINHA_CONTA"
  | "BACKUP";

interface PortalFeedbackToast {
  readonly type: "success" | "error";
  readonly message: string;
}

const ADMIN_ALLOWED_ROLES: readonly UserRole[] = ["ADM", "EQUIPE_INTERNA"];
const DEFAULT_SELECTED_YEAR_MONTH = "2026-11";
const DEFAULT_QUICK_MODAL_DATE = "2026-11-20";
const EVENT_ID_SEQUENCE_OFFSET = 101;
const EVENT_ID_PAD_LENGTH = 4;
const DEFAULT_MONITORED_API_COUNT = 4;

function buildNextEventId(existingCount: number): string {
  const sequence = String(existingCount + EVENT_ID_SEQUENCE_OFFSET).padStart(
    EVENT_ID_PAD_LENGTH,
    "0",
  );
  return `EVT-${sequence}`;
}

function logPortalError(operation: string, error: unknown): void {
  console.error(
    JSON.stringify({
      level: "error",
      scope: "AdminPortalOrchestrator",
      operation,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    }),
  );
}

export default function AdminPortalOrchestrator() {
  const {
    isCheckingAuth,
    currentUser,
    dataset,
    setCurrentUser,
    setDataset,
    handleLogout,
  } = usePortalAuthGuard({
    allowedRoles: ADMIN_ALLOWED_ROLES,
  });

  const { users, events, clients, staff, backupLogs } = dataset;

  const [activeTab, setActiveTab] = useState<AdminPortalTabId>("DASHBOARD");
  const [selectedYearMonth, setSelectedYearMonth] = useState(
    DEFAULT_SELECTED_YEAR_MONTH,
  );
  const [roleRules, setRoleRules] = useState<RoleParameterRule[]>(() =>
    getRoleParameterRulesFromStorage(),
  );
  const [emergencyState, setEmergencyState] =
    useState<EmergencyMaintenanceState>(() => getEmergencyMaintenanceState());

  const [isQuickModalOpen, setIsQuickModalOpen] = useState(false);
  const [quickModalDate, setQuickModalDate] = useState(
    DEFAULT_QUICK_MODAL_DATE,
  );
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);

  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [isCheckingApis, setIsCheckingApis] = useState(true);
  const [apiStatuses, setApiStatuses] = useState<ApiHealthStatus[]>([]);
  const [globalToast, setGlobalToast] = useState<PortalFeedbackToast | null>(
    null,
  );

  const refreshApis = useCallback(async () => {
    setIsCheckingApis(true);
    try {
      const results = await checkAllApisHealth();
      setApiStatuses(results);
    } catch (error) {
      logPortalError("refreshApis", error);
    } finally {
      setIsCheckingApis(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialApisHealth() {
      try {
        const results = await checkAllApisHealth();
        if (isMounted) {
          setApiStatuses(results);
        }
      } catch (error) {
        logPortalError("loadInitialApisHealth", error);
      } finally {
        if (isMounted) {
          setIsCheckingApis(false);
        }
      }
    }

    void loadInitialApisHealth();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleBackupLogsUpdated = useCallback(
    (nextValue: SetStateAction<BackupLogRecord[]>) => {
      setDataset((previous) => ({
        ...previous,
        backupLogs:
          typeof nextValue === "function"
            ? nextValue(previous.backupLogs)
            : nextValue,
      }));
    },
    [setDataset],
  );

  if (isCheckingAuth || !currentUser) {
    return <AuthGuardLoader portalName="Painel Administrativo & Operação" />;
  }

  const isInternalStaff = currentUser.role === "EQUIPE_INTERNA";

const persistUpdatedEvents = async (
    updatedEvents: EventRecord[],
    operation: string,
  ): Promise<boolean> => {
    const saveResult = await saveEventsToStorage(updatedEvents);
    if (!saveResult.ok) {
      logPortalError(operation, saveResult.error.message);
      setGlobalToast({
        type: "error",
        message:
          saveResult.error.code === "RLS_FORBIDDEN"
            ? "Sem permissão no banco de dados para alterar eventos."
            : "Não foi possível salvar a alteração de evento no servidor. Tente novamente.",
      });
      return false;
    }

    setDataset((previous) => ({ ...previous, events: updatedEvents }));
    return true;
  };

  const handleCreateQuickEvent = async (dto: CreateEventDto) => {
    const nextId = buildNextEventId(events.length);
    const newEvent: EventRecord = {
      id: nextId,
      title: dto.title,
      eventType: dto.eventType,
      honoreeName: dto.guestCount,
      clientName: dto.clientName,
      clientEmail: dto.clientEmail,
      responsibleAdmin: dto.responsibleAdmin,
      eventDate: dto.eventDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
      status: dto.status,
      supportTeam: dto.supportTeam,
      confirmedStaff: [],
    };

    const persisted = await persistUpdatedEvents(
      [newEvent, ...events],
      "handleCreateQuickEvent",
    );
    if (!persisted) {
      return;
    }

    if (newEvent.status === "CONFIRMADO") {
      const emailResult = await notifyClientOnEventConfirmation(
        newEvent,
        users,
      );
      setGlobalToast({
        type: "success",
        message: emailResult.sent
          ? `✓ Evento #${nextId} criado e e-mail de confirmação enviado para ${emailResult.email}!`
          : `✓ Evento #${nextId} confirmado na agenda!`,
      });
    }
  };

  const handleApprovePendingEvent = async (target: EventRecord) => {
    const confirmedEvent: EventRecord = { ...target, status: "CONFIRMADO" };
    const updated = events.map((ev) =>
      ev.id === target.id ? confirmedEvent : ev,
    );

    const persisted = await persistUpdatedEvents(
      updated,
      "handleApprovePendingEvent",
    );
    if (!persisted) {
      return;
    }

    const emailResult = await notifyClientOnEventConfirmation(
      confirmedEvent,
      users,
    );
    setGlobalToast({
      type: "success",
      message: emailResult.sent
        ? `✓ Evento #${target.id} aprovado e confirmação enviada por e-mail para ${emailResult.email}!`
        : `✓ Evento #${target.id} aprovado na agenda!`,
    });
  };

  const handleCancelEvent = async (target: EventRecord) => {
    const updated = events.map((ev) =>
      ev.id === target.id ? { ...ev, status: "CANCELADO" as const } : ev,
    );

    const persisted = await persistUpdatedEvents(updated, "handleCancelEvent");
    if (!persisted) {
      return;
    }

    setGlobalToast({
      type: "success",
      message: `Evento #${target.id} marcado como CANCELADO.`,
    });
  };

  const handleSaveEditedEvent = async (updatedEvent: EventRecord) => {
    const previousEvent = events.find((ev) => ev.id === updatedEvent.id);
    const updated = events.map((ev) =>
      ev.id === updatedEvent.id ? updatedEvent : ev,
    );

    const persisted = await persistUpdatedEvents(
      updated,
      "handleSaveEditedEvent",
    );
    if (!persisted) {
      return;
    }

    if (
      previousEvent?.status !== "CONFIRMADO" &&
      updatedEvent.status === "CONFIRMADO"
    ) {
      await notifyClientOnEventConfirmation(updatedEvent, users);
    }

    setGlobalToast({
      type: "success",
      message: `✓ Evento #${updatedEvent.id} e escala atualizados!`,
    });
  };

  const handleToggleOwnStaffPresence = async (targetEvent: EventRecord) => {
    const currentConfirmed = targetEvent.confirmedStaff || [];
    const normalizedUserName = currentUser.name.trim().toLowerCase();
    const alreadyConfirmed = isStaffMemberInList(
      currentUser.name,
      currentConfirmed,
    );

    const nextConfirmed = alreadyConfirmed
      ? currentConfirmed.filter(
          (memberName) =>
            memberName.trim().toLowerCase() !== normalizedUserName,
        )
      : [...currentConfirmed, currentUser.name];

    const updated = events.map((ev) =>
      ev.id === targetEvent.id ? { ...ev, confirmedStaff: nextConfirmed } : ev,
    );

    await persistUpdatedEvents(updated, "handleToggleOwnStaffPresence");
  };

  const handleSaveUsersAndSync = async (updatedUsers: UserAccount[]) => {
    try {
      const { syncedStaff, syncedClients } =
        await syncAllTablesFromUsersList(updatedUsers);
      setDataset((previous) => ({
        ...previous,
        users: updatedUsers,
        staff: syncedStaff,
        clients: syncedClients,
      }));
    } catch (error) {
      logPortalError("handleSaveUsersAndSync", error);
      setGlobalToast({
        type: "error",
        message: "Não foi possível sincronizar os cadastros. Tente novamente.",
      });
    }
  };

  const pendingMonthCount = events.filter(
    (ev) =>
      ev.eventDate.startsWith(selectedYearMonth) && ev.status === "PENDENTE",
  ).length;

  const tabs: PortalNavigationTab[] = [
    { id: "DASHBOARD", label: "📊 Dashboard Mensal" },
    {
      id: "EVENTOS",
      label: "📅 Gestão de Eventos",
      badgeCount: pendingMonthCount,
    },
    {
      id: "CADASTROS",
      label: "👥 Cadastros & Credenciais",
      badgeCount: users.length,
    },
    { id: "PARAMETROS", label: "⚙️ Parâmetros & Regras" },
    { id: "MINHA_CONTA", label: "🪪 Minha Conta" },
    // Internal Staff has access to every administrative tab except Backup
    ...(!isInternalStaff
      ? [{ id: "BACKUP", label: "🛡️ Backup, Restore & Emergência" }]
      : []),
  ];

  const onlineApiCount = apiStatuses.filter(
    (api) => api.status === "ONLINE",
  ).length;

  return (
    <div className="min-h-screen bg-[#0A0E17] text-slate-100 flex flex-col">
      <PortalHeader
        portalTitle="Painel de Governança & Operação · Churrasco dos Da Hora"
        portalSubtitle="Gestão integrada de eventos, escala operacional, diárias por turno e RBAC"
        currentUser={currentUser}
        tabs={tabs}
        activeTabId={activeTab}
        onSelectTab={(id) => setActiveTab(id as AdminPortalTabId)}
        onLogout={handleLogout}
        extraRightActions={
          <button
            type="button"
            onClick={() => {
              void refreshApis();
              setIsApiModalOpen(true);
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-emerald-300 flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>
              APIs ({onlineApiCount}/
              {apiStatuses.length || DEFAULT_MONITORED_API_COUNT})
            </span>
          </button>
        }
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {globalToast && (
          <FeedbackBanner
            type={globalToast.type}
            message={globalToast.message}
            onDismiss={() => setGlobalToast(null)}
          />
        )}

        {activeTab === "DASHBOARD" && (
          <AdminDashboardTab
            currentUser={currentUser}
            events={events}
            selectedYearMonth={selectedYearMonth}
            onChangeYearMonth={setSelectedYearMonth}
            onApprovePendingEvent={handleApprovePendingEvent}
            onCancelEvent={handleCancelEvent}
            onOpenEditScaleModal={setEditingEvent}
            onToggleOwnStaffPresence={handleToggleOwnStaffPresence}
          />
        )}

        {activeTab === "EVENTOS" && (
          <AdminEventsManagementTab
            currentUser={currentUser}
            events={events}
            selectedYearMonth={selectedYearMonth}
            onChangeYearMonth={setSelectedYearMonth}
            onOpenQuickScheduleModal={(date) => {
              if (date) {
                setQuickModalDate(date);
              }
              setIsQuickModalOpen(true);
            }}
            onOpenEditScaleModal={setEditingEvent}
            onApprovePendingEvent={handleApprovePendingEvent}
            onCancelEvent={handleCancelEvent}
          />
        )}

        {activeTab === "CADASTROS" && (
          <AdminUsersRegistryTab
            currentUser={currentUser}
            users={users}
            roleRules={roleRules}
            onSaveUsersList={handleSaveUsersAndSync}
          />
        )}

        {activeTab === "PARAMETROS" && (
          <AdminRuleParametersTab
            currentUser={currentUser}
            roleRules={roleRules}
            onRulesUpdated={setRoleRules}
          />
        )}

        {activeTab === "MINHA_CONTA" && (
          <AdminMyAccountTab
            currentUser={currentUser}
            allUsers={users}
            onAccountUpdated={(updatedUsers, updatedUser) => {
              setDataset((previous) => ({ ...previous, users: updatedUsers }));
              setCurrentUser(updatedUser);
            }}
          />
        )}

        {activeTab === "BACKUP" && !isInternalStaff && (
          <AdminBackupGovernanceTab
            currentUser={currentUser}
            users={users}
            events={events}
            clients={clients}
            staffList={staff}
            backupLogs={backupLogs}
            emergencyState={emergencyState}
            onDatasetRestoredOrReset={(payload) => {
              setDataset((previous) => ({
                users: payload.users,
                events: payload.events,
                clients: payload.clients,
                staff: payload.staff,
                backupLogs: payload.backupLogs ?? previous.backupLogs,
              }));
            }}
            onBackupLogsUpdated={handleBackupLogsUpdated}
            onEmergencyStateUpdated={(nextState, updatedUsers) => {
              setEmergencyState(nextState);
              setDataset((previous) => ({ ...previous, users: updatedUsers }));
            }}
          />
        )}
      </main>

      <QuickEventScheduleModal
        key={isQuickModalOpen ? `quick-${quickModalDate}` : "quick-closed"}
        isOpen={isQuickModalOpen}
        initialDate={quickModalDate}
        currentAdminName={currentUser.name}
        clientsList={users.filter((user) => user.role === "CLIENTE")}
        activeStaffList={staff.filter((member) => member.status === "ATIVO")}
        onClose={() => setIsQuickModalOpen(false)}
        onCreateEvent={handleCreateQuickEvent}
      />

      <EventScaleEditModal
        key={editingEvent ? `edit-${editingEvent.id}` : "edit-closed"}
        isOpen={Boolean(editingEvent)}
        eventRecord={editingEvent}
        activeStaffList={staff.filter((member) => member.status === "ATIVO")}
        onClose={() => setEditingEvent(null)}
        onSaveEvent={handleSaveEditedEvent}
      />

      <ApiHealthMonitorModal
        isOpen={isApiModalOpen}
        isLoading={isCheckingApis}
        apiStatuses={apiStatuses}
        onRefresh={refreshApis}
        onClose={() => setIsApiModalOpen(false)}
      />
    </div>
  );
}
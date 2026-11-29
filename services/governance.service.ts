// services/governance.service.ts
import { getNowGmt3 } from "../lib/services/rbacAndTime";
import { ClientRecord } from "../models/client.model";
import { EventRecord } from "../models/event.model";
import {
  BackupFormat,
  BackupScope,
  BackupSnapshotPayload,
  EmergencyMaintenanceState,
} from "../models/governance.model";
import { StaffMember } from "../models/staff.model";
import { UserAccount } from "../models/user.model";
import { saveEventsToStorage } from "../repositories/event.repository";
import {
  getEmergencyMaintenanceState,
  getLastBackupSnapshotFromStorage,
  saveEmergencyMaintenanceState,
} from "../repositories/governance.repository";
import {
  saveClientsToStorage,
  saveStaffToStorage,
  saveUsersToStorage,
} from "../repositories/user.repository";

/**
 * Restores the most recent backup snapshot across all Supabase tables (Card #44).
 */
export async function restoreLastBackupSnapshot(): Promise<{
  ok: boolean;
  message: string;
  restored?: BackupSnapshotPayload;
}> {
  const snapshot = getLastBackupSnapshotFromStorage();
  if (!snapshot) {
    return {
      ok: false,
      message:
        "Nenhum snapshot de backup encontrado para restauração. Baixe um backup (.JSON ou .SQL) primeiro para criar um ponto de restauração.",
    };
  }

  try {
    await Promise.all([
      saveUsersToStorage(snapshot.users),
      saveEventsToStorage(snapshot.events),
      saveClientsToStorage(snapshot.clients),
      saveStaffToStorage(snapshot.staff),
    ]);

    return {
      ok: true,
      message: `✓ Restore concluído com sucesso! Dados restaurados para o snapshot #${snapshot.id} de ${snapshot.savedAtGmt3}.`,
      restored: snapshot,
    };
  } catch {
    return {
      ok: false,
      message: "Falha ao restaurar dados no Supabase.",
    };
  }
}

/**
 * Locks all currently ATIVO non-admin accounts and records their IDs for selective unlock (Card #45).
 */
export async function activateEmergencyMaintenanceLock(
  currentUsers: UserAccount[],
  adminName: string
): Promise<{
  updatedUsers: UserAccount[];
  state: EmergencyMaintenanceState;
}> {
  const now = getNowGmt3();
  const affectedIds: string[] = [];

  const updatedUsers = currentUsers.map((user) => {
    if (user.role !== "ADM" && user.status === "ATIVO") {
      affectedIds.push(user.id);
      return { ...user, status: "BLOQUEADO" as const };
    }
    return user;
  });

  const state: EmergencyMaintenanceState = {
    active: true,
    activatedAtGmt3: `${now.dateStr.split("-").reverse().join("/")} às ${now.timeStr}`,
    activatedBy: adminName,
    lockedUserIds: affectedIds,
  };

  saveEmergencyMaintenanceState(state);
  await saveUsersToStorage(updatedUsers);
  return { updatedUsers, state };
}

/**
 * Restores ATIVO status exclusively to accounts locked by the Emergency Maintenance button (Card #45).
 */
export async function deactivateEmergencyMaintenanceLock(
  currentUsers: UserAccount[]
): Promise<{
  updatedUsers: UserAccount[];
  state: EmergencyMaintenanceState;
  restoredCount: number;
}> {
  const currentState = getEmergencyMaintenanceState();
  const idsToRestore = new Set(currentState.lockedUserIds || []);
  let restoredCount = 0;

  const updatedUsers = currentUsers.map((user) => {
    if (user.role !== "ADM" && idsToRestore.has(user.id)) {
      restoredCount++;
      return { ...user, status: "ATIVO" as const };
    }
    return user;
  });

  const nextState: EmergencyMaintenanceState = {
    active: false,
    lockedUserIds: [],
  };

  saveEmergencyMaintenanceState(nextState);
  await saveUsersToStorage(updatedUsers);
  return { updatedUsers, state: nextState, restoredCount };
}

export interface BackupContentBuildOptions {
  scope: BackupScope;
  format: BackupFormat;
  exportedAtFormatted: string;
  exportedByAdmin: string;
  users: UserAccount[];
  clients: ClientRecord[];
  staffList: StaffMember[];
  events: EventRecord[];
}

/**
 * Formats system tables into a downloadable JSON or SQL backup payload.
 */
export function buildBackupExportContent(options: BackupContentBuildOptions): string {
  const {
    scope,
    format,
    exportedAtFormatted,
    exportedByAdmin,
    users,
    clients,
    staffList,
    events,
  } = options;

  if (format === "JSON") {
    const payload = {
      metadata: {
        system: "Churrasco dos Da Hora",
        version: "2.0.0",
        scope,
        exportedAtGmt3: exportedAtFormatted,
        exportedByAdmin,
      },
      backupData: {
        ...(scope !== "Eventos" ? { users, clients, staffMembers: staffList } : {}),
        ...(scope !== "Usuários" ? { events } : {}),
      },
    };
    return JSON.stringify(payload, null, 2);
  }

  let sqlContent = `-- BACKUP SQL CHURRASCO DOS DA HORA (${exportedAtFormatted})\nSET TIME ZONE 'America/Sao_Paulo';\n\n`;
  if (scope !== "Eventos") {
    users.forEach((u) => {
      sqlContent += `INSERT INTO users (id, name, email, phone_anatel, role, status) VALUES ('${u.id}', '${u.name}', '${u.email}', '${u.phoneAnatel}', '${u.role}', '${u.status}');\n`;
    });
  }
  if (scope !== "Usuários") {
    events.forEach((ev) => {
      sqlContent += `INSERT INTO events (id, title, event_type, honoree_name, event_date, start_time, end_time, status) VALUES ('${ev.id}', '${ev.title}', '${ev.eventType}', '${ev.honoreeName}', '${ev.eventDate}', '${ev.startTime}', '${ev.endTime}', '${ev.status}');\n`;
    });
  }
  return sqlContent;
}
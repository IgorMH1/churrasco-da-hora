import {
  DEFAULT_ADMIN_USER,
  FIRST_LOGIN_ISO_MARKERS,
} from "../config/constants";
import { STORAGE_KEYS } from "../config/storageKeys";
import { ClientRecord } from "../models/client.model";
import { EventRecord } from "../models/event.model";
import {
  BackupLogRecord,
  SupabaseFullDataset,
} from "../models/governance.model";
import {
  classifyRepositoryError,
  createFailureResult,
  createSuccessResult,
  type RepositoryError,
  type RepositoryResult,
} from "../models/repositoryResult.model";
import { ShiftPeriod, StaffMember, WorkModel } from "../models/staff.model";
import {
  UserAccount,
  UserExtendedMeta,
  UserRole,
  UserStatus,
} from "../models/user.model";
import {
  isFirstLoginPasswordChangeRequired,
  markIsoForFirstLogin,
} from "../services/auth.service";
import { getCorporateIdentityInfo } from "../services/corporateIdentity.service";
import { UNASSIGNED_STAFF_PLACEHOLDER } from "../utils/eventRoster";
import {
  getSupabaseClient,
  readLocalStorageJson,
  removeLocalStorageItem,
  writeLocalStorageJson,
} from "./supabase.client";

export interface SupabaseDatasetFetchReport {
  readonly dataset: SupabaseFullDataset;
  readonly errors: readonly RepositoryError[];
}

export interface SyncAllTablesResult {
  readonly syncedStaff: StaffMember[];
  readonly syncedClients: ClientRecord[];
  readonly results: {
    readonly users: RepositoryResult<UserAccount[]>;
    readonly staff: RepositoryResult<StaffMember[]>;
    readonly clients: RepositoryResult<ClientRecord[]>;
  };
}

interface ResolveSelectResponseInput<T> {
  readonly entity: string;
  readonly storageKey: string;
  readonly response: { readonly data: unknown[] | null; readonly error: unknown };
  readonly mapRow: (row: Record<string, unknown>) => T;
  readonly offlineFallback: T[];
  readonly errors: RepositoryError[];
}

type SupabaseRowRecord = Record<string, unknown>;

interface ExecuteUpsertInput<TEntity> {
  readonly entity: string;
  readonly rows: SupabaseRowRecord[];
  readonly entities: TEntity[];
  readonly onPersisted: () => void;
}

const DEFAULT_EVENT_TYPE = "Evento";
const DEFAULT_GUEST_LABEL = "30 pessoas";
const DEFAULT_ADMIN_NAME = "Administrador Da Hora";
const DEFAULT_START_TIME = "12:00";
const DEFAULT_END_TIME = "17:00";

function logRepositoryError(error: RepositoryError): void {
  console.error(
    JSON.stringify({
      level: "error",
      scope: "user.repository",
      ...error,
    }),
  );
}

function getExtendedUserMetaMap(): Record<string, UserExtendedMeta> {
  return readLocalStorageJson<Record<string, UserExtendedMeta>>(
    STORAGE_KEYS.USER_EXT_META,
    {},
  );
}

function saveExtendedUserMetaMap(users: UserAccount[]): void {
  const currentMeta = getExtendedUserMetaMap();
  users.forEach((user) => {
    currentMeta[user.id] = {
      corporateId:
        user.corporateId || getCorporateIdentityInfo(user).corporateCode,
      rateDiurna: user.rateDiurna ?? user.dailyRate ?? 0,
      rateVespertina: user.rateVespertina ?? user.dailyRate ?? 0,
      rateNoturna: user.rateNoturna ?? user.dailyRate ?? 0,
      shiftPeriod: user.shiftPeriod || "INTEGRAL",
      workModel: user.workModel || "PRESENCIAL",
      mustChangePassword: isFirstLoginPasswordChangeRequired(user),
    };
  });
  writeLocalStorageJson(STORAGE_KEYS.USER_EXT_META, currentMeta);
}

function resolveSelectResponse<T>(input: ResolveSelectResponseInput<T>): T[] {
  if (input.response.error) {
    const classifiedError = classifyRepositoryError({
      rawError: input.response.error,
      entity: input.entity,
      operation: "select",
    });
    logRepositoryError(classifiedError);
    input.errors.push(classifiedError);

    // Only reuse cached rows on network outages so RLS/SQL failures are never masked by stale local data
    if (classifiedError.code === "NETWORK_ERROR") {
      return readLocalStorageJson<T[]>(input.storageKey, input.offlineFallback);
    }

    return [];
  }

  const mappedRows = (input.response.data ?? []).map((row) =>
    input.mapRow(row as Record<string, unknown>),
  );
  writeLocalStorageJson(input.storageKey, mappedRows);
  return mappedRows;
}

async function executeSupabaseUpsert<TEntity>(
  input: ExecuteUpsertInput<TEntity>,
): Promise<RepositoryResult<TEntity[]>> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(input.entity)
      .upsert(input.rows, { onConflict: "id" });

    if (error) {
      const classifiedError = classifyRepositoryError({
        rawError: error,
        entity: input.entity,
        operation: "upsert",
      });
      logRepositoryError(classifiedError);
      return createFailureResult(classifiedError);
    }

    input.onPersisted();
    return createSuccessResult(input.entities);
  } catch (rawError) {
    const classifiedError = classifyRepositoryError({
      rawError,
      entity: input.entity,
      operation: "upsert",
    });
    logRepositoryError(classifiedError);
    return createFailureResult(classifiedError);
  }
}

export async function fetchAllFromSupabaseWithReport(): Promise<SupabaseDatasetFetchReport> {
  const supabase = getSupabaseClient();
  const extMeta = getExtendedUserMetaMap();
  const errors: RepositoryError[] = [];

  try {
    const [usersRes, eventsRes, clientsRes, staffRes, logsRes] =
      await Promise.all([
        supabase.from("users").select("*"),
        supabase.from("events").select("*"),
        supabase.from("clients").select("*"),
        supabase.from("staff").select("*"),
        supabase.from("backup_logs").select("*"),
      ]);

    const mappedUsers = resolveSelectResponse({
      entity: "users",
      storageKey: STORAGE_KEYS.USERS,
      response: usersRes,
      mapRow: (row) => mapRowToUserAccount(row, extMeta),
      offlineFallback: [DEFAULT_ADMIN_USER],
      errors,
    });

    if (
      !usersRes.error &&
      !mappedUsers.some((user) => user.role === "ADM")
    ) {
      mappedUsers.unshift(DEFAULT_ADMIN_USER);
      writeLocalStorageJson(STORAGE_KEYS.USERS, mappedUsers);
    }

    const mappedEvents = resolveSelectResponse({
      entity: "events",
      storageKey: STORAGE_KEYS.EVENTS,
      response: eventsRes,
      mapRow: mapRowToEventRecord,
      offlineFallback: [],
      errors,
    });

    const mappedClients = resolveSelectResponse({
      entity: "clients",
      storageKey: STORAGE_KEYS.CLIENTS,
      response: clientsRes,
      mapRow: mapRowToClientRecord,
      offlineFallback: [],
      errors,
    });

    const mappedStaff = resolveSelectResponse({
      entity: "staff",
      storageKey: STORAGE_KEYS.STAFF,
      response: staffRes,
      mapRow: (row) => mapRowToStaffMember(row, extMeta),
      offlineFallback: [],
      errors,
    });

    const mappedLogs = resolveSelectResponse({
      entity: "backup_logs",
      storageKey: STORAGE_KEYS.BACKUP_LOGS,
      response: logsRes,
      mapRow: mapRowToBackupLogRecord,
      offlineFallback: [],
      errors,
    });

    return {
      dataset: {
        users: mappedUsers,
        events: mappedEvents,
        clients: mappedClients,
        staff: mappedStaff,
        backupLogs: mappedLogs,
      },
      errors,
    };
  } catch (rawError) {
    const classifiedError = classifyRepositoryError({
      rawError,
      entity: "dataset",
      operation: "select_all",
    });
    logRepositoryError(classifiedError);
    errors.push(classifiedError);

    return {
      dataset: {
        users: readLocalStorageJson(STORAGE_KEYS.USERS, [DEFAULT_ADMIN_USER]),
        events: readLocalStorageJson(STORAGE_KEYS.EVENTS, []),
        clients: readLocalStorageJson(STORAGE_KEYS.CLIENTS, []),
        staff: readLocalStorageJson(STORAGE_KEYS.STAFF, []),
        backupLogs: readLocalStorageJson(STORAGE_KEYS.BACKUP_LOGS, []),
      },
      errors,
    };
  }
}

export async function fetchAllFromSupabase(): Promise<SupabaseFullDataset> {
  const report = await fetchAllFromSupabaseWithReport();
  return report.dataset;
}

function mapRowToUserAccount(
  row: Record<string, unknown>,
  extMeta: Record<string, UserExtendedMeta>,
): UserAccount {
  const id = String(row.id || "");
  const role = (row.role as UserRole) || "CLIENTE";
  const status = (row.status as UserStatus) || "ATIVO";
  const specialty = row.specialty ? String(row.specialty) : undefined;
  const pwIso = String(row.password_changed_at_iso || new Date().toISOString());
  const meta = extMeta[id] || {};
  const dailyRate = Number(row.daily_rate || 0);

  return {
    id,
    corporateId:
      meta.corporateId ||
      getCorporateIdentityInfo({ id, role, status, specialty }).corporateCode,
    name: String(row.name || ""),
    email: String(row.email || ""),
    phoneAnatel: String(row.phone_anatel || ""),
    cpfCnpj: row.cpf_cnpj ? String(row.cpf_cnpj) : undefined,
    password: String(row.password || ""),
    role,
    specialty,
    companyName: row.company_name ? String(row.company_name) : undefined,
    dailyRate,
    rateDiurna: meta.rateDiurna ?? dailyRate,
    rateVespertina: meta.rateVespertina ?? dailyRate,
    rateNoturna: meta.rateNoturna ?? dailyRate,
    shiftPeriod: (meta.shiftPeriod as ShiftPeriod) || "INTEGRAL",
    workModel: (meta.workModel as WorkModel) || "PRESENCIAL",
    status,
    passwordChangedAtIso: pwIso,
    mustChangePassword:
      pwIso.endsWith(FIRST_LOGIN_ISO_MARKERS.REQUIRED_SUFFIX) ||
      Boolean(meta.mustChangePassword),
  };
}

function mapRowToEventRecord(row: Record<string, unknown>): EventRecord {
  return {
    id: String(row.id || ""),
    title: String(row.title || ""),
    eventType: String(row.event_type || DEFAULT_EVENT_TYPE),
    honoreeName: String(row.honoree_name || DEFAULT_GUEST_LABEL),
    clientName: String(row.client_name || ""),
    clientEmail: row.client_email ? String(row.client_email) : undefined,
    responsibleAdmin: String(row.responsible_admin || DEFAULT_ADMIN_NAME),
    eventDate: String(row.event_date || ""),
    startTime: String(row.start_time || DEFAULT_START_TIME),
    endTime: String(row.end_time || DEFAULT_END_TIME),
    status: (row.status as EventRecord["status"]) || "PENDENTE",
    googleCalendarEventId: row.google_calendar_event_id
      ? String(row.google_calendar_event_id)
      : undefined,
    supportTeam: Array.isArray(row.support_team)
      ? (row.support_team as string[])
      : [UNASSIGNED_STAFF_PLACEHOLDER],
    confirmedStaff: Array.isArray(row.confirmed_staff)
      ? (row.confirmed_staff as string[])
      : [],
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapRowToClientRecord(row: Record<string, unknown>): ClientRecord {
  return {
    id: String(row.id || ""),
    name: String(row.name || ""),
    email: String(row.email || ""),
    phoneAnatel: String(row.phone_anatel || ""),
    cpfCnpj: row.cpf_cnpj ? String(row.cpf_cnpj) : undefined,
    status: (row.status as UserStatus) || "ATIVO",
    passwordChangedAtIso: String(
      row.password_changed_at_iso || new Date().toISOString(),
    ),
  };
}

function mapRowToStaffMember(
  row: Record<string, unknown>,
  extMeta: Record<string, UserExtendedMeta>,
): StaffMember {
  const id = String(row.id || "");
  const meta = extMeta[id] || {};
  const dailyRate = Number(row.daily_rate || 0);

  return {
    id,
    name: String(row.name || ""),
    email: String(row.email || ""),
    phoneAnatel: String(row.phone_anatel || ""),
    staffType: row.staff_type === "INTERNA" ? "INTERNA" : "EXTERNA_TERCEIRO",
    specialty: String(row.specialty || "Apoio"),
    companyName: row.company_name ? String(row.company_name) : undefined,
    dailyRate,
    rateDiurna: meta.rateDiurna ?? dailyRate,
    rateVespertina: meta.rateVespertina ?? dailyRate,
    rateNoturna: meta.rateNoturna ?? dailyRate,
    shiftPeriod: (meta.shiftPeriod as ShiftPeriod) || "INTEGRAL",
    workModel: (meta.workModel as WorkModel) || "PRESENCIAL",
    status: (row.status as UserStatus) || "ATIVO",
    passwordChangedAtIso: String(
      row.password_changed_at_iso || new Date().toISOString(),
    ),
  };
}

function mapRowToBackupLogRecord(
  row: Record<string, unknown>,
): BackupLogRecord {
  return {
    id: String(row.id || ""),
    scope: (row.scope as BackupLogRecord["scope"]) || "Completo",
    format: (row.format as BackupLogRecord["format"]) || "JSON",
    exportedAtGmt3: String(row.exported_at_gmt3 || ""),
    exportedBy: String(row.exported_by || DEFAULT_ADMIN_NAME),
  };
}

export async function saveUsersToStorage(
  users: UserAccount[],
): Promise<RepositoryResult<UserAccount[]>> {
  const normalizedUsers = users.map((user) => ({
    ...user,
    corporateId:
      user.corporateId || getCorporateIdentityInfo(user).corporateCode,
    passwordChangedAtIso: user.mustChangePassword
      ? markIsoForFirstLogin(user.passwordChangedAtIso)
      : user.passwordChangedAtIso,
  }));

  const rows = normalizedUsers.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    phone_anatel: user.phoneAnatel,
    cpf_cnpj: user.cpfCnpj || null,
    password: user.password,
    role: user.role,
    specialty: user.specialty || null,
    company_name: user.companyName || null,
    daily_rate: user.dailyRate ?? user.rateDiurna ?? 0,
    status: user.status,
    password_changed_at_iso: user.passwordChangedAtIso,
  }));

  return executeSupabaseUpsert({
    entity: "users",
    rows,
    entities: normalizedUsers,
    onPersisted: () => {
      writeLocalStorageJson(STORAGE_KEYS.USERS, normalizedUsers);
      saveExtendedUserMetaMap(normalizedUsers);
    },
  });
}

export async function saveClientsToStorage(
  clients: ClientRecord[],
): Promise<RepositoryResult<ClientRecord[]>> {
  const rows = clients.map((client) => ({
    id: client.id,
    name: client.name,
    email: client.email,
    phone_anatel: client.phoneAnatel,
    cpf_cnpj: client.cpfCnpj || null,
    status: client.status,
    password_changed_at_iso: client.passwordChangedAtIso,
  }));

  return executeSupabaseUpsert({
    entity: "clients",
    rows,
    entities: clients,
    onPersisted: () => {
      writeLocalStorageJson(STORAGE_KEYS.CLIENTS, clients);
    },
  });
}

export async function saveStaffToStorage(
  staff: StaffMember[],
): Promise<RepositoryResult<StaffMember[]>> {
  const rows = staff.map((member) => ({
    id: member.id,
    name: member.name,
    email: member.email,
    phone_anatel: member.phoneAnatel,
    staff_type: member.staffType,
    specialty: member.specialty,
    company_name: member.companyName || null,
    daily_rate: member.dailyRate || 0,
    status: member.status,
    password_changed_at_iso: member.passwordChangedAtIso,
  }));

  return executeSupabaseUpsert({
    entity: "staff",
    rows,
    entities: staff,
    onPersisted: () => {
      writeLocalStorageJson(STORAGE_KEYS.STAFF, staff);
    },
  });
}

export async function syncAllTablesFromUsersList(
  updatedUsers: UserAccount[],
): Promise<SyncAllTablesResult> {
  const usersResult = await saveUsersToStorage(updatedUsers);

  const syncedStaff: StaffMember[] = updatedUsers
    .filter(
      (user) =>
        user.role === "EQUIPE_INTERNA" || user.role === "EQUIPE_EXTERNA",
    )
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phoneAnatel: user.phoneAnatel,
      staffType: user.role === "EQUIPE_INTERNA" ? "INTERNA" : "EXTERNA_TERCEIRO",
      specialty:
        user.specialty ||
        (user.role === "EQUIPE_INTERNA" ? "Apoio Familiar" : "Terceirizado"),
      companyName:
        user.companyName ||
        (user.role === "EQUIPE_INTERNA" ? "Família Da Hora" : "Prestador MEI"),
      dailyRate: user.dailyRate ?? user.rateDiurna ?? 0,
      rateDiurna: user.rateDiurna ?? user.dailyRate ?? 0,
      rateVespertina: user.rateVespertina ?? user.dailyRate ?? 0,
      rateNoturna: user.rateNoturna ?? user.dailyRate ?? 0,
      shiftPeriod: user.shiftPeriod || "INTEGRAL",
      workModel: user.workModel || "PRESENCIAL",
      status: user.status,
      passwordChangedAtIso: user.passwordChangedAtIso,
    }));

  const syncedClients: ClientRecord[] = updatedUsers
    .filter((user) => user.role === "CLIENTE")
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phoneAnatel: user.phoneAnatel,
      cpfCnpj: user.cpfCnpj,
      status: user.status,
      passwordChangedAtIso: user.passwordChangedAtIso,
    }));

  const [staffResult, clientsResult] = await Promise.all([
    saveStaffToStorage(syncedStaff),
    saveClientsToStorage(syncedClients),
  ]);

  return {
    syncedStaff,
    syncedClients,
    results: {
      users: usersResult,
      staff: staffResult,
      clients: clientsResult,
    },
  };
}

export async function lockUserAccountByEmailInSupabase(
  email: string,
  allUsers: UserAccount[],
): Promise<UserAccount[]> {
  const normalizedEmail = email.trim().toLowerCase();
  const updatedUsers = allUsers.map((user) => {
    if (user.email.toLowerCase() === normalizedEmail && user.role !== "ADM") {
      return { ...user, status: "BLOQUEADO" as const };
    }
    return user;
  });

  const saveResult = await saveUsersToStorage(updatedUsers);
  if (!saveResult.ok) {
    throw new Error(
      `Failed to persist account lock (${saveResult.error.code}): ${saveResult.error.message}`,
    );
  }

  return updatedUsers;
}

export function getCurrentUserSession(): UserAccount | null {
  return readLocalStorageJson<UserAccount | null>(STORAGE_KEYS.SESSION, null);
}

export function setCurrentUserSession(user: UserAccount | null): void {
  if (!user) {
    removeLocalStorageItem(STORAGE_KEYS.SESSION);
    return;
  }
  writeLocalStorageJson(STORAGE_KEYS.SESSION, user);
}
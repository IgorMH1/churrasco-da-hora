import { STORAGE_KEYS } from "../config/storageKeys";
import { EventRecord } from "../models/event.model";
import {
  classifyRepositoryError,
  createFailureResult,
  createSuccessResult,
  type RepositoryError,
  type RepositoryResult,
} from "../models/repositoryResult.model";
import { getSupabaseClient, writeLocalStorageJson } from "./supabase.client";

interface SupabaseEventRow {
  readonly id: string;
  readonly title: string;
  readonly event_type: string;
  readonly honoree_name: string;
  readonly client_name: string;
  readonly client_email: string | null;
  readonly responsible_admin: string;
  readonly event_date: string;
  readonly start_time: string;
  readonly end_time: string;
  readonly status: EventRecord["status"];
  readonly google_calendar_event_id: string | null;
  readonly support_team: string[];
  readonly confirmed_staff: string[];
  readonly notes: string | null;
}

function logEventRepositoryError(error: RepositoryError): void {
  console.error(
    JSON.stringify({
      level: "error",
      scope: "event.repository",
      ...error,
    }),
  );
}

function mapEventRecordToRow(eventRecord: EventRecord): SupabaseEventRow {
  return {
    id: eventRecord.id,
    title: eventRecord.title,
    event_type: eventRecord.eventType,
    honoree_name: eventRecord.honoreeName,
    client_name: eventRecord.clientName,
    client_email: eventRecord.clientEmail || null,
    responsible_admin: eventRecord.responsibleAdmin,
    event_date: eventRecord.eventDate,
    start_time: eventRecord.startTime,
    end_time: eventRecord.endTime,
    status: eventRecord.status,
    google_calendar_event_id: eventRecord.googleCalendarEventId || null,
    support_team: eventRecord.supportTeam || [],
    confirmed_staff: eventRecord.confirmedStaff || [],
    notes: eventRecord.notes || null,
  };
}

export async function saveEventsToStorage(
  events: EventRecord[],
): Promise<RepositoryResult<EventRecord[]>> {
  const rows = events.map(mapEventRecordToRow);

  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("events")
      .upsert(rows, { onConflict: "id" });

    if (error) {
      const classifiedError = classifyRepositoryError({
        rawError: error,
        entity: "events",
        operation: "upsert",
      });
      logEventRepositoryError(classifiedError);
      return createFailureResult(classifiedError);
    }

    writeLocalStorageJson(STORAGE_KEYS.EVENTS, events);
    return createSuccessResult(events);
  } catch (rawError) {
    const classifiedError = classifyRepositoryError({
      rawError,
      entity: "events",
      operation: "upsert",
    });
    logEventRepositoryError(classifiedError);
    return createFailureResult(classifiedError);
  }
}
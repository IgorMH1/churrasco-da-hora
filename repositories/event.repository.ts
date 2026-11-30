import { STORAGE_KEYS } from "../config/storageKeys";
import { EventRecord } from "../models/event.model";
import { getSupabaseClient, writeLocalStorageJson } from "./supabase.client";

/**
 * Stores a local copy of events and synchronizes them with Supabase.
 * Throws when the remote write fails so the UI cannot silently report success.
 */
export async function saveEventsToStorage(events: EventRecord[]): Promise<void> {
  writeLocalStorageJson(STORAGE_KEYS.EVENTS, events);

  try {
    const supabase = getSupabaseClient();
    const rows = events.map((event) => ({
      id: event.id,
      title: event.title,
      event_type: event.eventType,
      honoree_name: event.honoreeName,
      client_name: event.clientName,
      client_email: event.clientEmail || null,
      responsible_admin: event.responsibleAdmin,
      event_date: event.eventDate,
      start_time: event.startTime,
      end_time: event.endTime,
      status: event.status,
      google_calendar_event_id: event.googleCalendarEventId || null,
      support_team: event.supportTeam || [],
      confirmed_staff: event.confirmedStaff || [],
      notes: event.notes || null,
    }));

    const { error } = await supabase
      .from("events")
      .upsert(rows, { onConflict: "id" });

    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "Erro desconhecido ao gravar eventos.";

    console.error("Failed to synchronize events with Supabase:", error);
    throw new Error(
      `O evento foi mantido neste navegador, mas não foi sincronizado com o Supabase: ${detail}`
    );
  }
}
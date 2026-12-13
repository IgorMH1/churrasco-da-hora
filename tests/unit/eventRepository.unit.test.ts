    import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventRecord } from "../../models/event.model";
import { POSTGRES_ERROR_CODES } from "../../models/repositoryResult.model";

const { upsertMock, fromMock, writeLocalStorageJsonMock } = vi.hoisted(() => {
  const upsert = vi.fn();
  const from = vi.fn(() => ({ upsert }));
  const writeLocalStorageJson = vi.fn();
  return {
    upsertMock: upsert,
    fromMock: from,
    writeLocalStorageJsonMock: writeLocalStorageJson,
  };
});

vi.mock("../../repositories/supabase.client", () => ({
  getSupabaseClient: () => ({ from: fromMock }),
  writeLocalStorageJson: writeLocalStorageJsonMock,
}));

import { saveEventsToStorage } from "../../repositories/event.repository";

function createEventFixture(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: "EVT-0101",
    title: "Churrasco Família Silva",
    eventType: "Churrasco Familiar",
    honoreeName: "50 pessoas",
    clientName: "João Silva",
    clientEmail: "joao@example.com",
    responsibleAdmin: "Administrador Da Hora",
    eventDate: "2026-12-20",
    startTime: "12:00",
    endTime: "17:00",
    status: "CONFIRMADO",
    supportTeam: ["Carlos Lima"],
    confirmedStaff: [],
    ...overrides,
  };
}

describe("saveEventsToStorage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("persists to local cache and returns ok when Supabase upsert succeeds", async () => {
    // Arrange
    const events = [createEventFixture()];
    upsertMock.mockResolvedValueOnce({ error: null });

    // Act
    const result = await saveEventsToStorage(events);

    // Assert
    expect(result).toEqual({ ok: true, data: events });
    expect(fromMock).toHaveBeenCalledWith("events");
    expect(writeLocalStorageJsonMock).toHaveBeenCalledTimes(1);
  });

  it("returns RLS_FORBIDDEN and does NOT write local cache when PostgREST rejects with 42501", async () => {
    // Arrange
    const events = [createEventFixture()];
    upsertMock.mockResolvedValueOnce({
      error: {
        code: POSTGRES_ERROR_CODES.RLS_POLICY_VIOLATION,
        message: 'new row violates row-level security policy for table "events"',
      },
    });

    // Act
    const result = await saveEventsToStorage(events);

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("RLS_FORBIDDEN");
      expect(result.error.entity).toBe("events");
      expect(result.error.operation).toBe("upsert");
    }
    expect(writeLocalStorageJsonMock).not.toHaveBeenCalled();
  });

  it("returns NETWORK_ERROR and does NOT write local cache when Supabase throws a network error", async () => {
    // Arrange
    const events = [createEventFixture()];
    upsertMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    // Act
    const result = await saveEventsToStorage(events);

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NETWORK_ERROR");
    }
    expect(writeLocalStorageJsonMock).not.toHaveBeenCalled();
  });
});
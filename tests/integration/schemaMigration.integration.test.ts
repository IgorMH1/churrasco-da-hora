import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

interface ColumnMetadataRow {
  readonly table_name: string;
  readonly column_name: string;
  readonly data_type: string;
  readonly is_nullable: "YES" | "NO";
}

const MIGRATION_V1_PATH = path.resolve(
  process.cwd(),
  "backend",
  "src",
  "main",
  "resources",
  "db",
  "migration",
  "V1__initial_schema.sql",
);

const EXPECTED_TABLES = [
  "backup_logs",
  "clients",
  "events",
  "staff",
  "users",
] as const;

describe("Flyway V1__initial_schema.sql PostgreSQL integration", () => {
  let pool: Pool;

  beforeAll(() => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL is required to run migration integration tests. Start local Postgres via docker compose up -d postgres.",
      );
    }

    pool = new Pool({
      connectionString: databaseUrl,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
    });
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });

  it("applies V1__initial_schema.sql cleanly and creates all 5 reconciled tables with expected column types", async () => {
    // Arrange
    const migrationSql = fs.readFileSync(MIGRATION_V1_PATH, "utf-8");
    const probeSchema = `wave0_v1_probe_${Date.now()}`;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(`CREATE SCHEMA ${probeSchema}`);
      await client.query(`SET LOCAL search_path TO ${probeSchema}`);

      // Act
      await client.query(migrationSql);

      const columnsResponse = await client.query<ColumnMetadataRow>(
        `SELECT table_name, column_name, data_type, is_nullable
         FROM information_schema.columns
         WHERE table_schema = $1
         ORDER BY table_name, ordinal_position`,
        [probeSchema],
      );

      // Assert
      const createdTables = Array.from(
        new Set(columnsResponse.rows.map((row) => row.table_name)),
      ).sort();

      expect(createdTables).toEqual([...EXPECTED_TABLES]);

      const columnIndex = new Map<string, ColumnMetadataRow>(
        columnsResponse.rows.map((row) => [
          `${row.table_name}.${row.column_name}`,
          row,
        ]),
      );

      expect(columnIndex.get("users.password_changed_at_iso")?.data_type).toBe(
        "timestamp with time zone",
      );
      expect(columnIndex.get("events.support_team")?.data_type).toBe("jsonb");
      expect(columnIndex.get("events.confirmed_staff")?.data_type).toBe("jsonb");
      expect(columnIndex.get("staff.daily_rate")?.data_type).toBe("numeric");
      expect(columnIndex.get("backup_logs.created_at")?.is_nullable).toBe("NO");
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });
});
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";

describe("PostgreSQL integration & ACID guarantees", () => {
  let pool: Pool;

  beforeAll(() => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL is required to run integration tests. Start local Postgres via docker compose up -d postgres.",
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

  it("connects to PostgreSQL and executes a health query", async () => {
    // Arrange
    const query = "SELECT 1 AS health_check";

    // Act
    const response = await pool.query<{ health_check: number }>(query);

    // Assert
    expect(response.rows).toHaveLength(1);
    expect(response.rows[0].health_check).toBe(1);
  });

  it("rolls back atomic transactions without persisting partial writes", async () => {
    // Arrange
    const client = await pool.connect();

    try {
      await client.query(
        "CREATE TEMP TABLE wave0_acid_probe (id TEXT PRIMARY KEY, label TEXT NOT NULL)",
      );

      // Act
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO wave0_acid_probe (id, label) VALUES ($1, $2)",
        ["PROBE-01", "rollback-check"],
      );
      await client.query("ROLLBACK");

      const verification = await client.query<{ total: string }>(
        "SELECT COUNT(*)::text AS total FROM wave0_acid_probe",
      );

      // Assert
      expect(Number(verification.rows[0].total)).toBe(0);
    } finally {
      client.release();
    }
  });
});
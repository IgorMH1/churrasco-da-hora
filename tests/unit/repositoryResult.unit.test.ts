import { describe, expect, it } from "vitest";
import {
  classifyRepositoryError,
  createFailureResult,
  createSuccessResult,
  POSTGRES_ERROR_CODES,
} from "../../models/repositoryResult.model";

describe("repositoryResult.model", () => {
  it("wraps valid payloads in a typed success result", () => {
    // Arrange
    const clients = [{ id: "CLI-0001", name: "Ana Silva" }];

    // Act
    const result = createSuccessResult(clients);

    // Assert
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual(clients);
    }
  });

  it("classifies PostgreSQL 42501 as RLS_FORBIDDEN", () => {
    // Arrange
    const rawError = {
      code: POSTGRES_ERROR_CODES.RLS_POLICY_VIOLATION,
      message: "new row violates row-level security policy for table \"clients\"",
    };

    // Act
    const error = classifyRepositoryError({
      rawError,
      entity: "clients",
      operation: "upsert",
    });

    // Assert
    expect(error.code).toBe("RLS_FORBIDDEN");
    expect(error.entity).toBe("clients");
    expect(error.operation).toBe("upsert");
    expect(error.rawCode).toBe("42501");
  });

  it("classifies PostgreSQL 23505 as UNIQUE_CONFLICT", () => {
    // Arrange
    const rawError = {
      code: POSTGRES_ERROR_CODES.UNIQUE_CONSTRAINT_VIOLATION,
      message: "duplicate key value violates unique constraint",
    };

    // Act
    const error = classifyRepositoryError({
      rawError,
      entity: "users",
      operation: "insert",
    });

    // Assert
    expect(error.code).toBe("UNIQUE_CONFLICT");
  });

  it("classifies network errors without SQLSTATE code as NETWORK_ERROR", () => {
    // Arrange
    const rawError = new TypeError("fetch failed");

    // Act
    const error = classifyRepositoryError({
      rawError,
      entity: "events",
      operation: "select",
    });
    const result = createFailureResult(error);

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NETWORK_ERROR");
    }
  });

  it("classifies primitive unknown throwables safely as UNKNOWN_ERROR", () => {
    // Arrange
    const rawError = "unexpected string throw";

    // Act
    const error = classifyRepositoryError({
      rawError,
      entity: "staff",
      operation: "delete",
    });

    // Assert
    expect(error.code).toBe("UNKNOWN_ERROR");
  });
});
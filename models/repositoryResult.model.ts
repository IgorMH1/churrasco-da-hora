export const POSTGRES_ERROR_CODES = {
  RLS_POLICY_VIOLATION: "42501",
  UNIQUE_CONSTRAINT_VIOLATION: "23505",
  FOREIGN_KEY_VIOLATION: "23503",
  NOT_NULL_VIOLATION: "23502",
  INVALID_TEXT_REPRESENTATION: "22P02",
} as const;

export type RepositoryErrorCode =
  | "RLS_FORBIDDEN"
  | "UNIQUE_CONFLICT"
  | "FOREIGN_KEY_VIOLATION"
  | "VALIDATION_ERROR"
  | "NETWORK_ERROR"
  | "DATABASE_ERROR"
  | "UNKNOWN_ERROR";

export interface RepositoryError {
  readonly code: RepositoryErrorCode;
  readonly message: string;
  readonly entity: string;
  readonly operation: string;
  readonly rawCode?: string;
  readonly timestamp: string;
}

export type RepositoryResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: RepositoryError };

export interface PostgrestLikeError {
  readonly code?: string | null;
  readonly message?: string | null;
}

export interface ClassifyRepositoryErrorInput {
  readonly rawError: unknown;
  readonly entity: string;
  readonly operation: string;
}

export function createSuccessResult<T>(data: T): RepositoryResult<T> {
  return { ok: true, data };
}

export function createFailureResult(error: RepositoryError): RepositoryResult<never> {
  return { ok: false, error };
}

function isPostgrestLikeError(value: unknown): value is PostgrestLikeError {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return "code" in value || "message" in value;
}

function isNetworkFailureMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("fetch failed") ||
    normalized.includes("network") ||
    normalized.includes("econnrefused") ||
    normalized.includes("etimedout")
  );
}

function resolveErrorCode(rawCode: string | undefined, message: string): RepositoryErrorCode {
  if (rawCode === POSTGRES_ERROR_CODES.RLS_POLICY_VIOLATION) {
    return "RLS_FORBIDDEN";
  }

  if (rawCode === POSTGRES_ERROR_CODES.UNIQUE_CONSTRAINT_VIOLATION) {
    return "UNIQUE_CONFLICT";
  }

  if (rawCode === POSTGRES_ERROR_CODES.FOREIGN_KEY_VIOLATION) {
    return "FOREIGN_KEY_VIOLATION";
  }

  if (
    rawCode === POSTGRES_ERROR_CODES.NOT_NULL_VIOLATION ||
    rawCode === POSTGRES_ERROR_CODES.INVALID_TEXT_REPRESENTATION
  ) {
    return "VALIDATION_ERROR";
  }

  if (isNetworkFailureMessage(message)) {
    return "NETWORK_ERROR";
  }

  return rawCode ? "DATABASE_ERROR" : "UNKNOWN_ERROR";
}

export function classifyRepositoryError(
  input: ClassifyRepositoryErrorInput,
): RepositoryError {
  const timestamp = new Date().toISOString();

  if (!isPostgrestLikeError(input.rawError)) {
    return {
      code: "UNKNOWN_ERROR",
      message: "Unexpected non-structured error during repository operation.",
      entity: input.entity,
      operation: input.operation,
      timestamp,
    };
  }

  const rawCode = input.rawError.code ?? undefined;
  const message = input.rawError.message?.trim() || "Database operation failed.";

  return {
    code: resolveErrorCode(rawCode, message),
    message,
    entity: input.entity,
    operation: input.operation,
    rawCode,
    timestamp,
  };
}
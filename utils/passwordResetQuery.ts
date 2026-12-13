export interface PasswordResetQueryParams {
  readonly email: string;
  readonly token: string;
}

const RESET_TOKEN_QUERY_PARAM = "resetToken";
const RESET_EMAIL_QUERY_PARAM = "email";

export function parsePasswordResetQueryParams(
  searchQuery: string,
): PasswordResetQueryParams | null {
  if (!searchQuery.trim()) {
    return null;
  }

  const params = new URLSearchParams(searchQuery);
  const token = params.get(RESET_TOKEN_QUERY_PARAM)?.trim() ?? "";
  const email = params.get(RESET_EMAIL_QUERY_PARAM)?.trim() ?? "";

  if (!token || !email) {
    return null;
  }

  return { email, token };
}
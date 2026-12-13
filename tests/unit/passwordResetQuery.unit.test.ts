    import { describe, expect, it } from "vitest";
import { parsePasswordResetQueryParams } from "../../utils/passwordResetQuery";

describe("parsePasswordResetQueryParams", () => {
  it("extracts trimmed email and token when both query params are present", () => {
    // Arrange
    const search = "?resetToken=%20abc123%20&email=%20user%40example.com%20";

    // Act
    const result = parsePasswordResetQueryParams(search);

    // Assert
    expect(result).toEqual({
      token: "abc123",
      email: "user@example.com",
    });
  });

  it("returns null when search string is empty or whitespace", () => {
    // Arrange
    const search = "   ";

    // Act
    const result = parsePasswordResetQueryParams(search);

    // Assert
    expect(result).toBeNull();
  });

  it("returns null when resetToken is missing", () => {
    // Arrange
    const search = "?email=user@example.com";

    // Act
    const result = parsePasswordResetQueryParams(search);

    // Assert
    expect(result).toBeNull();
  });

  it("returns null when email is missing or blank", () => {
    // Arrange
    const search = "?resetToken=abc123&email=%20%20";

    // Act
    const result = parsePasswordResetQueryParams(search);

    // Assert
    expect(result).toBeNull();
  });
});
import { describe, expect, it } from "vitest";
import { evaluatePortalAccess } from "../../hooks/usePortalAuthGuard";
import { UserAccount } from "../../models/user.model";

function createUserAccountFixture(
  overrides: Partial<UserAccount> = {},
): UserAccount {
  return {
    id: "USR-0001",
    name: "Admin Operator",
    email: "admin@example.com",
    phone: "(11) 99999-0000",
    role: "ADM",
    status: "ATIVO",
    password: "",
    ...overrides,
  } as UserAccount;
}

describe("evaluatePortalAccess", () => {
  it("allows an active user with an authorized role", () => {
    // Arrange
    const user = createUserAccountFixture({ role: "EQUIPE_INTERNA" });

    // Act
    const decision = evaluatePortalAccess({
      user,
      allowedRoles: ["ADM", "EQUIPE_INTERNA"],
      isEmergencyActive: false,
      requiresFirstLoginChange: false,
    });

    // Assert
    expect(decision).toEqual({ allowed: true });
  });

  it("denies access without clearing session when no user is present", () => {
    // Arrange & Act
    const decision = evaluatePortalAccess({
      user: null,
      allowedRoles: ["ADM"],
      isEmergencyActive: false,
      requiresFirstLoginChange: false,
    });

    // Assert
    expect(decision).toEqual({
      allowed: false,
      reason: "NO_SESSION",
      clearSession: false,
      persistFreshUser: false,
    });
  });

  it("denies and clears session when account is blocked or inactive", () => {
    // Arrange
    const blockedUser = createUserAccountFixture({ status: "BLOQUEADO" });

    // Act
    const decision = evaluatePortalAccess({
      user: blockedUser,
      allowedRoles: ["ADM"],
      isEmergencyActive: false,
      requiresFirstLoginChange: false,
    });

    // Assert
    expect(decision).toEqual({
      allowed: false,
      reason: "ACCOUNT_RESTRICTED",
      clearSession: true,
      persistFreshUser: false,
    });
  });

  it("denies non-ADM users during emergency maintenance while keeping ADM allowed", () => {
    // Arrange
    const staffUser = createUserAccountFixture({ role: "EQUIPE_INTERNA" });
    const adminUser = createUserAccountFixture({ role: "ADM" });

    // Act
    const staffDecision = evaluatePortalAccess({
      user: staffUser,
      allowedRoles: ["ADM", "EQUIPE_INTERNA"],
      isEmergencyActive: true,
      requiresFirstLoginChange: false,
    });
    const adminDecision = evaluatePortalAccess({
      user: adminUser,
      allowedRoles: ["ADM", "EQUIPE_INTERNA"],
      isEmergencyActive: true,
      requiresFirstLoginChange: false,
    });

    // Assert
    expect(staffDecision).toEqual({
      allowed: false,
      reason: "EMERGENCY_MAINTENANCE",
      clearSession: true,
      persistFreshUser: false,
    });
    expect(adminDecision).toEqual({ allowed: true });
  });

  it("redirects without clearing session and persists fresh user when first-login change is required", () => {
    // Arrange
    const user = createUserAccountFixture({ role: "CLIENTE" });

    // Act
    const decision = evaluatePortalAccess({
      user,
      allowedRoles: ["CLIENTE"],
      isEmergencyActive: false,
      requiresFirstLoginChange: true,
    });

    // Assert
    expect(decision).toEqual({
      allowed: false,
      reason: "FIRST_LOGIN_REQUIRED",
      clearSession: false,
      persistFreshUser: true,
    });
  });

  it("denies access when user role is outside allowedRoles", () => {
    // Arrange
    const clientUser = createUserAccountFixture({ role: "CLIENTE" });

    // Act
    const decision = evaluatePortalAccess({
      user: clientUser,
      allowedRoles: ["ADM", "EQUIPE_INTERNA"],
      isEmergencyActive: false,
      requiresFirstLoginChange: false,
    });

    // Assert
    expect(decision).toEqual({
      allowed: false,
      reason: "ROLE_FORBIDDEN",
      clearSession: false,
      persistFreshUser: false,
    });
  });
});
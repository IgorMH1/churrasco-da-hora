import { describe, expect, it } from "vitest";
import {
  PORTAL_ROUTES,
  resolvePortalRouteForRole,
} from "../../utils/portalRouting";

describe("resolvePortalRouteForRole", () => {
  it("routes ADM and EQUIPE_INTERNA to the admin portal", () => {
    // Arrange & Act
    const adminRoute = resolvePortalRouteForRole("ADM");
    const internalStaffRoute = resolvePortalRouteForRole("EQUIPE_INTERNA");

    // Assert
    expect(adminRoute).toBe(PORTAL_ROUTES.ADMIN);
    expect(internalStaffRoute).toBe(PORTAL_ROUTES.ADMIN);
  });

  it("routes EQUIPE_EXTERNA to the staff portal", () => {
    // Arrange & Act
    const externalStaffRoute = resolvePortalRouteForRole("EQUIPE_EXTERNA");

    // Assert
    expect(externalStaffRoute).toBe(PORTAL_ROUTES.STAFF);
  });

  it("routes CLIENTE to the client portal", () => {
    // Arrange & Act
    const clientRoute = resolvePortalRouteForRole("CLIENTE");

    // Assert
    expect(clientRoute).toBe(PORTAL_ROUTES.CLIENT);
  });
});
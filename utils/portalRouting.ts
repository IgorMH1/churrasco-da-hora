    import { UserRole } from "../models/user.model";

export const PORTAL_ROUTES = {
  ADMIN: "/admin",
  STAFF: "/equipe",
  CLIENT: "/cliente",
} as const;

export type PortalRoute = (typeof PORTAL_ROUTES)[keyof typeof PORTAL_ROUTES];

export function resolvePortalRouteForRole(role: UserRole): PortalRoute {
  if (role === "ADM" || role === "EQUIPE_INTERNA") {
    return PORTAL_ROUTES.ADMIN;
  }

  if (role === "EQUIPE_EXTERNA") {
    return PORTAL_ROUTES.STAFF;
  }

  return PORTAL_ROUTES.CLIENT;
}
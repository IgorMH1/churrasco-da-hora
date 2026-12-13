"use client";

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { SupabaseFullDataset } from "../models/governance.model";
import { UserAccount, UserRole } from "../models/user.model";
import { getEmergencyMaintenanceState } from "../repositories/governance.repository";
import {
  fetchAllFromSupabase,
  getCurrentUserSession,
  setCurrentUserSession,
} from "../repositories/user.repository";
import { isFirstLoginPasswordChangeRequired } from "../services/auth.service";

export interface UsePortalAuthGuardOptions {
  allowedRoles: readonly UserRole[];
}

export interface UsePortalAuthGuardResult {
  isCheckingAuth: boolean;
  currentUser: UserAccount | null;
  dataset: SupabaseFullDataset;
  setCurrentUser: Dispatch<SetStateAction<UserAccount | null>>;
  setDataset: Dispatch<SetStateAction<SupabaseFullDataset>>;
  reloadDataset: () => Promise<void>;
  handleLogout: () => void;
}

export interface EvaluatePortalAccessInput {
  readonly user: UserAccount | null;
  readonly allowedRoles: readonly UserRole[];
  readonly isEmergencyActive: boolean;
  readonly requiresFirstLoginChange: boolean;
}

export type PortalAccessDenialReason =
  | "NO_SESSION"
  | "ACCOUNT_RESTRICTED"
  | "EMERGENCY_MAINTENANCE"
  | "FIRST_LOGIN_REQUIRED"
  | "ROLE_FORBIDDEN";

export type PortalAccessDecision =
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly reason: PortalAccessDenialReason;
      readonly clearSession: boolean;
      readonly persistFreshUser: boolean;
    };

type PortalSessionResolution =
  | {
      readonly authorized: true;
      readonly user: UserAccount;
      readonly dataset: SupabaseFullDataset;
    }
  | {
      readonly authorized: false;
      readonly clearSession: boolean;
    };

const RESTRICTED_ACCOUNT_STATUSES: ReadonlySet<UserAccount["status"]> = new Set([
  "BLOQUEADO",
  "INATIVO",
]);

const EMPTY_DATASET: SupabaseFullDataset = {
  users: [],
  events: [],
  clients: [],
  staff: [],
  backupLogs: [],
};

export function evaluatePortalAccess(
  input: EvaluatePortalAccessInput,
): PortalAccessDecision {
  if (!input.user) {
    return {
      allowed: false,
      reason: "NO_SESSION",
      clearSession: false,
      persistFreshUser: false,
    };
  }

  if (RESTRICTED_ACCOUNT_STATUSES.has(input.user.status)) {
    return {
      allowed: false,
      reason: "ACCOUNT_RESTRICTED",
      clearSession: true,
      persistFreshUser: false,
    };
  }

  if (input.isEmergencyActive && input.user.role !== "ADM") {
    return {
      allowed: false,
      reason: "EMERGENCY_MAINTENANCE",
      clearSession: true,
      persistFreshUser: false,
    };
  }

  if (input.requiresFirstLoginChange) {
    return {
      allowed: false,
      reason: "FIRST_LOGIN_REQUIRED",
      clearSession: false,
      persistFreshUser: true,
    };
  }

  if (!input.allowedRoles.includes(input.user.role)) {
    return {
      allowed: false,
      reason: "ROLE_FORBIDDEN",
      clearSession: false,
      persistFreshUser: false,
    };
  }

  return { allowed: true };
}

async function resolvePortalSession(
  allowedRoles: readonly UserRole[],
): Promise<PortalSessionResolution> {
  const localSession = getCurrentUserSession();
  if (!localSession) {
    return { authorized: false, clearSession: false };
  }

  try {
    const remoteData = await fetchAllFromSupabase();
    const freshUser =
      remoteData.users.find((user) => user.id === localSession.id) ??
      localSession;
    const emergencyState = getEmergencyMaintenanceState();

    const decision = evaluatePortalAccess({
      user: freshUser,
      allowedRoles,
      isEmergencyActive: emergencyState.active,
      requiresFirstLoginChange: isFirstLoginPasswordChangeRequired(freshUser),
    });

    if (!decision.allowed) {
      if (decision.persistFreshUser) {
        setCurrentUserSession(freshUser);
      }
      return { authorized: false, clearSession: decision.clearSession };
    }

    setCurrentUserSession(freshUser);
    return { authorized: true, user: freshUser, dataset: remoteData };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        scope: "usePortalAuthGuard",
        operation: "resolvePortalSession",
        error: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString(),
      }),
    );
    return { authorized: false, clearSession: false };
  }
}

export function usePortalAuthGuard({
  allowedRoles,
}: UsePortalAuthGuardOptions): UsePortalAuthGuardResult {
  const router = useRouter();
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [dataset, setDataset] = useState<SupabaseFullDataset>(EMPTY_DATASET);

  const allowedRolesKey = allowedRoles.join("|");
  const stableAllowedRoles = useMemo<readonly UserRole[]>(
    () => (allowedRolesKey ? (allowedRolesKey.split("|") as UserRole[]) : []),
    [allowedRolesKey],
  );

  const redirectToLogin = useCallback(
    (clearSession = false) => {
      if (clearSession) {
        setCurrentUserSession(null);
      }
      router.replace("/");
    },
    [router],
  );

  useEffect(() => {
    let isMounted = true;

    async function hydrateSession() {
      const resolution = await resolvePortalSession(stableAllowedRoles);
      if (!isMounted) {
        return;
      }

      if (!resolution.authorized) {
        redirectToLogin(resolution.clearSession);
        return;
      }

      setCurrentUser(resolution.user);
      setDataset(resolution.dataset);
      setIsCheckingAuth(false);
    }

    void hydrateSession();

    return () => {
      isMounted = false;
    };
  }, [stableAllowedRoles, redirectToLogin]);

  const reloadDataset = useCallback(async () => {
    const resolution = await resolvePortalSession(stableAllowedRoles);
    if (!resolution.authorized) {
      redirectToLogin(resolution.clearSession);
      return;
    }

    setCurrentUser(resolution.user);
    setDataset(resolution.dataset);
    setIsCheckingAuth(false);
  }, [stableAllowedRoles, redirectToLogin]);

  const handleLogout = useCallback(() => {
    redirectToLogin(true);
  }, [redirectToLogin]);

  return {
    isCheckingAuth,
    currentUser,
    dataset,
    setCurrentUser,
    setDataset,
    reloadDataset,
    handleLogout,
  };
}
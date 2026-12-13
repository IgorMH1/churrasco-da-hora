export const UNASSIGNED_STAFF_PLACEHOLDER = "A definir pelo ADM";

export function extractAssignedStaff(
  supportTeam: readonly string[] | undefined,
): string[] {
  if (!supportTeam || supportTeam.length === 0) {
    return [];
  }

  return supportTeam
    .map((memberName) => memberName.trim())
    .filter(
      (memberName) =>
        memberName.length > 0 && memberName !== UNASSIGNED_STAFF_PLACEHOLDER,
    );
}

export function toggleRosterMember(
  currentRoster: readonly string[],
  memberName: string,
): string[] {
  const normalizedName = memberName.trim();
  if (!normalizedName) {
    return [...currentRoster];
  }

  if (currentRoster.includes(normalizedName)) {
    return currentRoster.filter((item) => item !== normalizedName);
  }

  return [...currentRoster, normalizedName];
}

export function buildPersistedSupportTeam(
  selectedStaff: readonly string[],
): string[] {
  const cleanedStaff = extractAssignedStaff(selectedStaff);
  if (cleanedStaff.length === 0) {
    return [UNASSIGNED_STAFF_PLACEHOLDER];
  }

  return cleanedStaff;
}
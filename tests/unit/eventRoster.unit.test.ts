import { describe, expect, it } from "vitest";
import {
  buildPersistedSupportTeam,
  extractAssignedStaff,
  toggleRosterMember,
  UNASSIGNED_STAFF_PLACEHOLDER,
} from "../../utils/eventRoster";

describe("eventRoster", () => {
  it("strips the unassigned placeholder and blank values when extracting assigned staff", () => {
    // Arrange
    const rawRoster = [
      UNASSIGNED_STAFF_PLACEHOLDER,
      "  Carlos Lima  ",
      "",
      "Mariana Souza",
    ];

    // Act
    const assigned = extractAssignedStaff(rawRoster);

    // Assert
    expect(assigned).toEqual(["Carlos Lima", "Mariana Souza"]);
  });

  it("returns an empty array when supportTeam is undefined", () => {
    // Arrange & Act
    const assigned = extractAssignedStaff(undefined);

    // Assert
    expect(assigned).toEqual([]);
  });

  it("adds a new member and removes an existing member when toggling", () => {
    // Arrange
    const initialRoster = ["Carlos Lima"];

    // Act
    const afterAdding = toggleRosterMember(initialRoster, "Mariana Souza");
    const afterRemoving = toggleRosterMember(afterAdding, "Carlos Lima");

    // Assert
    expect(afterAdding).toEqual(["Carlos Lima", "Mariana Souza"]);
    expect(afterRemoving).toEqual(["Mariana Souza"]);
  });

  it("falls back to the unassigned placeholder when persisting an empty roster", () => {
    // Arrange
    const emptySelection: string[] = [];

    // Act
    const persisted = buildPersistedSupportTeam(emptySelection);

    // Assert
    expect(persisted).toEqual([UNASSIGNED_STAFF_PLACEHOLDER]);
  });

  it("persists cleaned assigned staff names without the placeholder", () => {
    // Arrange
    const selected = ["  Carlos Lima ", UNASSIGNED_STAFF_PLACEHOLDER];

    // Act
    const persisted = buildPersistedSupportTeam(selected);

    // Assert
    expect(persisted).toEqual(["Carlos Lima"]);
  });
});
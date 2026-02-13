// ── Placement Validation ────────────────────────────────────────────────
// Validates whether a component can be placed on the board at the
// specified hole positions.

import type {
  PlacedComponent,
  BoardTarget,
  ComponentType,
} from "../../types/shared";
import { isTerminalHole, isRailHole, isPerfboardHole } from "./ids";
import { getAllHoleIds as getBreadboardHoles } from "./breadboardModel";
import { getAllHoleIds as getPerfboardHoles } from "./perfboardModel";
import { CATALOG } from "../hardware/catalog";

// ── Occupied holes ──────────────────────────────────────────────────────

/**
 * Returns the set of all hole IDs currently occupied by placed components.
 */
export function getOccupiedHoles(placements: PlacedComponent[]): Set<string> {
  const occupied = new Set<string>();
  for (const comp of placements) {
    for (const holeId of Object.values(comp.pins)) {
      occupied.add(holeId);
    }
  }
  return occupied;
}

// ── Validation result ───────────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

// ── Helpers ─────────────────────────────────────────────────────────────

/**
 * Returns the set of all valid hole IDs for a given board target.
 */
function getValidHoleSet(boardTarget: BoardTarget): Set<string> {
  const ids =
    boardTarget === "breadboard" ? getBreadboardHoles() : getPerfboardHoles();
  return new Set(ids);
}

/**
 * Checks whether a hole ID is valid for the given board target.
 */
function isHoleValidForBoard(holeId: string, boardTarget: BoardTarget): boolean {
  if (boardTarget === "breadboard") {
    return isTerminalHole(holeId) || isRailHole(holeId);
  }
  return isPerfboardHole(holeId);
}

/**
 * Returns the remaining inventory count for a given component type and variant,
 * considering already-placed components.
 */
function getRemainingInventory(
  type: ComponentType,
  variant: string,
  placements: PlacedComponent[]
): number {
  // Find catalog entry
  const catalogItem = CATALOG.find(
    (item) => item.type === type && item.variant === variant
  );

  if (!catalogItem) {
    return 0; // unknown component
  }

  if (catalogItem.total === Infinity) {
    return Infinity;
  }

  const placedCount = placements.filter(
    (p) => p.type === type && (p.variant ?? "") === variant
  ).length;

  return Math.max(0, catalogItem.total - placedCount);
}

// ── Main validation ─────────────────────────────────────────────────────

/**
 * Validates whether a component placement is legal.
 *
 * Checks:
 * 1. All pin holes exist on the target board
 * 2. No pin hole is already occupied by another component
 * 3. All pin holes are within valid board bounds
 * 4. Inventory is available for the component type/variant
 * 5. Component has at least one pin
 *
 * @param component - The component to validate placement for
 * @param placements - All currently placed components (excluding the one being placed)
 * @param boardTarget - The target board type
 * @returns Validation result with boolean flag and error messages
 */
export function validatePlacement(
  component: PlacedComponent,
  placements: PlacedComponent[],
  boardTarget: BoardTarget
): ValidationResult {
  const errors: string[] = [];
  const pinEntries = Object.entries(component.pins);

  // Check: component must have at least one pin
  if (pinEntries.length === 0) {
    errors.push(`Component "${component.id}" has no pin assignments.`);
    return { valid: false, errors };
  }

  // Check: component board must match board target
  if (component.board !== boardTarget) {
    errors.push(
      `Component "${component.id}" targets "${component.board}" but the active board is "${boardTarget}".`
    );
  }

  // Get set of valid holes for this board
  const validHoles = getValidHoleSet(boardTarget);

  // Get set of occupied holes (excluding this component if it is being re-placed)
  const otherPlacements = placements.filter((p) => p.id !== component.id);
  const occupied = getOccupiedHoles(otherPlacements);

  // Check each pin
  const pinHolesSeen = new Set<string>();

  for (const [pinName, holeId] of pinEntries) {
    // Check: hole is valid for this board type
    if (!isHoleValidForBoard(holeId, boardTarget)) {
      errors.push(
        `Pin "${pinName}" of "${component.id}": hole "${holeId}" is not valid for ${boardTarget}.`
      );
      continue;
    }

    // Check: hole exists on the board
    if (!validHoles.has(holeId)) {
      errors.push(
        `Pin "${pinName}" of "${component.id}": hole "${holeId}" does not exist on the ${boardTarget}.`
      );
      continue;
    }

    // Check: hole is not already occupied by another component
    if (occupied.has(holeId)) {
      errors.push(
        `Pin "${pinName}" of "${component.id}": hole "${holeId}" is already occupied by another component.`
      );
    }

    // Check: no two pins of the same component occupy the same hole
    if (pinHolesSeen.has(holeId)) {
      errors.push(
        `Pin "${pinName}" of "${component.id}": hole "${holeId}" is assigned to multiple pins of the same component.`
      );
    }
    pinHolesSeen.add(holeId);
  }

  // Check: inventory is available (wires are unlimited, skip for type "wire")
  const variant = component.variant ?? "";
  if (component.type !== ("wire" as ComponentType)) {
    const remaining = getRemainingInventory(
      component.type,
      variant,
      otherPlacements
    );
    if (remaining <= 0) {
      errors.push(
        `No inventory remaining for ${component.type}${variant ? ` (${variant})` : ""}.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

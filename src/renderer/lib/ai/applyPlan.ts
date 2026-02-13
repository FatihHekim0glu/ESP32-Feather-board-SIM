// ── Apply AI Plan to Board ──────────────────────────────────────────────
// Takes a validated + normalized AI plan and applies it to the board state
// using the store mutation callbacks provided by the caller.

import type { PlacedComponent, Wire, BoardTarget } from "../../types/shared";

// ── Types ────────────────────────────────────────────────────────────────

export interface ApplyResult {
  success: boolean;
  errors: string[];
  warnings: string[];
}

// ── Constants ────────────────────────────────────────────────────────────

/** Input-only GPIOs that cannot be used as outputs. */
const INPUT_ONLY_GPIO = new Set([34, 35, 36, 39]);

/** Output-type roles for GPIO validation. */
const OUTPUT_ROLES = new Set([
  "digital_out",
  "pwm",
  "dac",
  "spi_mosi",
  "spi_sck",
  "uart_tx",
]);

/** Maximum inventory per component key. */
const MAX_INVENTORY: Record<string, number> = {
  led_red: 5,
  led_green: 5,
  led_yellow: 5,
  resistor_120: 12,
  resistor_180: 1,
  resistor_4700: 1,
  resistor_220000: 1,
  resistor_1000000: 1,
  button_tactile_6mm: 1,
  wire_jumper: Infinity,
};

/** Maps component type + variant to inventory key. */
function toInventoryKey(type: string, variant: string): string {
  if (type === "led") return `led_${variant}`;
  if (type === "resistor") return `resistor_${variant}`;
  if (type === "button") return `button_${variant}`;
  return `${type}_${variant}`;
}

// ── Plan shape types ────────────────────────────────────────────────────

interface PlanPlacement {
  id: string;
  type: string;
  variant?: string;
  board: string;
  pins: Record<string, string>;
  meta?: Record<string, unknown>;
}

interface PlanWireEndpoint {
  board: string;
  hole: string;
}

interface PlanWire {
  id: string;
  from: PlanWireEndpoint;
  to: PlanWireEndpoint;
  color: string;
  label?: string;
}

interface PlanPinMapEntry {
  role: string;
  label: string;
}

interface AiPlan {
  schema_version: string;
  project_name: string;
  board_target: string;
  summary: string;
  warnings: string[];
  inventory_usage: Record<string, number>;
  placements: PlanPlacement[];
  wires: PlanWire[];
  esp32_pin_map: Record<string, PlanPinMapEntry>;
  firmware: {
    language: string;
    board_fqbn: string;
    libraries: string[];
    code: string;
  };
  simulation: {
    ui_controls: unknown[];
    expected_behavior: string[];
  };
  instructions: Array<{
    step: number;
    text: string;
    highlights?: Record<string, unknown>;
  }>;
}

// ── Validation helpers ──────────────────────────────────────────────────

/**
 * Checks that inventory_usage does not exceed maximum available counts.
 */
function validateInventory(
  inventoryUsage: Record<string, number>
): string[] {
  const errors: string[] = [];
  for (const [key, count] of Object.entries(inventoryUsage)) {
    const max = MAX_INVENTORY[key];
    if (max !== undefined && max !== Infinity && count > max) {
      errors.push(
        `Inventory overflow: "${key}" requires ${count} but only ${max} available.`
      );
    }
  }
  return errors;
}

/**
 * Checks that no input-only GPIO is used as an output.
 */
function validateGpioUsage(
  pinMap: Record<string, PlanPinMapEntry>
): string[] {
  const errors: string[] = [];
  for (const [gpioStr, entry] of Object.entries(pinMap)) {
    const gpioNum = parseInt(gpioStr, 10);
    if (INPUT_ONLY_GPIO.has(gpioNum) && OUTPUT_ROLES.has(entry.role)) {
      errors.push(
        `GPIO${gpioNum} is input-only but the plan assigns it the output role "${entry.role}".`
      );
    }
  }
  return errors;
}

/**
 * Heuristic check: every LED placement should have at least one resistor
 * in the same electrical net (sharing a breadboard column within the same
 * row-group a-e or f-j).
 *
 * This is a best-effort heuristic because full netlist analysis is complex.
 * We check if there is a resistor placement that shares at least one
 * column with the LED (indicating they are in the same net).
 */
function validateLedResistors(
  placements: PlanPlacement[],
  wires: PlanWire[]
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  const leds = placements.filter((p) => p.type === "led");
  const resistors = placements.filter((p) => p.type === "resistor");

  if (leds.length === 0) {
    return { errors, warnings };
  }

  // Build a map: column number -> set of component IDs that have a pin in that column
  // This works for breadboard terminal holes (letter + column number)
  const colToComponents = new Map<number, Set<string>>();

  function extractCol(holeId: string): number | null {
    const match = holeId.match(/^[a-j](\d+)$/);
    if (match) return parseInt(match[1], 10);
    return null;
  }

  // Track which columns each component touches
  const componentCols = new Map<string, Set<number>>();

  for (const p of placements) {
    const cols = new Set<number>();
    for (const holeId of Object.values(p.pins)) {
      const col = extractCol(holeId);
      if (col !== null) {
        cols.add(col);
        if (!colToComponents.has(col)) {
          colToComponents.set(col, new Set());
        }
        colToComponents.get(col)!.add(p.id);
      }
    }
    componentCols.set(p.id, cols);
  }

  // Also account for wires connecting columns
  // Build a union of columns connected by wires
  const wireConnectedCols = new Map<number, Set<number>>();

  for (const wire of wires) {
    const fromCol = extractCol(wire.from.hole);
    const toCol = extractCol(wire.to.hole);
    if (fromCol !== null && toCol !== null && fromCol !== toCol) {
      if (!wireConnectedCols.has(fromCol)) {
        wireConnectedCols.set(fromCol, new Set());
      }
      wireConnectedCols.get(fromCol)!.add(toCol);
      if (!wireConnectedCols.has(toCol)) {
        wireConnectedCols.set(toCol, new Set());
      }
      wireConnectedCols.get(toCol)!.add(fromCol);
    }
  }

  // For each LED, check if there is a resistor in a connected column
  for (const led of leds) {
    const ledCols = componentCols.get(led.id);
    if (!ledCols || ledCols.size === 0) continue;

    // Expand LED columns to include wire-connected columns
    const expandedCols = new Set<number>(ledCols);
    for (const col of ledCols) {
      const connected = wireConnectedCols.get(col);
      if (connected) {
        for (const c of connected) {
          expandedCols.add(c);
        }
      }
    }

    // Check if any resistor shares an expanded column with this LED
    let hasResistor = false;
    for (const resistor of resistors) {
      const resCols = componentCols.get(resistor.id);
      if (!resCols) continue;

      // Also expand resistor columns
      const expandedResCols = new Set<number>(resCols);
      for (const col of resCols) {
        const connected = wireConnectedCols.get(col);
        if (connected) {
          for (const c of connected) {
            expandedResCols.add(c);
          }
        }
      }

      // Check for overlap between LED's expanded columns and resistor's expanded columns
      for (const col of expandedCols) {
        if (expandedResCols.has(col)) {
          hasResistor = true;
          break;
        }
      }
      if (hasResistor) break;
    }

    if (!hasResistor) {
      // Downgrade to warning since the heuristic may miss complex wiring patterns
      warnings.push(
        `LED "${led.id}" (${led.variant ?? "unknown"}) may not have a current-limiting resistor in series. ` +
          `Please verify the wiring manually to prevent damage.`
      );
    }
  }

  return { errors, warnings };
}

// ── Main apply function ─────────────────────────────────────────────────

/**
 * Applies a validated AI plan to the board.
 *
 * Steps:
 * 1. Validate inventory_usage does not exceed available counts
 * 2. Check no forbidden GPIO usage (input-only pins as outputs)
 * 3. Heuristic check: every LED has a resistor in series
 * 4. If critical errors: return them, don't apply
 * 5. If OK: clear current project, apply placements then wires, load firmware code
 *
 * @param plan             - The validated AI plan object
 * @param currentPlacements - Current placements on the board (for reference, cleared before apply)
 * @param currentWires      - Current wires on the board (for reference, cleared before apply)
 * @param addPlacement     - Store callback to add a PlacedComponent
 * @param addWire          - Store callback to add a Wire
 * @param setFirmwareCode  - Store callback to set the firmware code
 * @param clearProject     - Store callback to clear the entire project state
 * @returns ApplyResult with success status, errors, and warnings
 */
export function applyPlan(
  plan: any, // validated AI plan
  currentPlacements: PlacedComponent[],
  currentWires: Wire[],
  addPlacement: (c: PlacedComponent) => void,
  addWire: (w: Wire) => void,
  setFirmwareCode: (code: string) => void,
  clearProject: () => void
): ApplyResult {
  const aiPlan = plan as AiPlan;
  const errors: string[] = [];
  const warnings: string[] = [];

  // ── Step 1: Validate inventory ────────────────────────────────────────
  const inventoryErrors = validateInventory(aiPlan.inventory_usage);
  errors.push(...inventoryErrors);

  // ── Step 2: Validate GPIO usage ───────────────────────────────────────
  const gpioErrors = validateGpioUsage(aiPlan.esp32_pin_map);
  errors.push(...gpioErrors);

  // ── Step 3: Validate LED resistors (heuristic) ────────────────────────
  const ledResult = validateLedResistors(aiPlan.placements, aiPlan.wires);
  // LED resistor issues are warnings, not hard errors, because the heuristic
  // may produce false negatives on complex wiring.
  warnings.push(...ledResult.warnings);
  errors.push(...ledResult.errors);

  // ── Step 3b: Check for duplicate hole assignments ─────────────────────
  const holeOwners = new Map<string, string>();
  for (const placement of aiPlan.placements) {
    for (const [pinName, holeId] of Object.entries(placement.pins)) {
      const existing = holeOwners.get(holeId);
      if (existing && existing !== placement.id) {
        errors.push(
          `Hole collision: "${holeId}" is used by both "${existing}" and "${placement.id}" (pin "${pinName}").`
        );
      }
      holeOwners.set(holeId, placement.id);
    }
  }

  // ── Step 4: If critical errors, abort ─────────────────────────────────
  if (errors.length > 0) {
    return { success: false, errors, warnings };
  }

  // ── Step 5: Apply plan to board ───────────────────────────────────────
  // Add any plan-level warnings
  if (aiPlan.warnings && aiPlan.warnings.length > 0) {
    warnings.push(...aiPlan.warnings.map((w) => `[AI Warning] ${w}`));
  }

  try {
    // Clear current project state
    clearProject();

    // Apply placements
    for (const p of aiPlan.placements) {
      const component: PlacedComponent = {
        id: p.id,
        type: p.type as PlacedComponent["type"],
        variant: p.variant,
        board: p.board as BoardTarget,
        pins: { ...p.pins },
        meta: p.meta ?? {},
      };
      addPlacement(component);
    }

    // Apply wires
    for (const w of aiPlan.wires) {
      const wire: Wire = {
        id: w.id,
        from: {
          board: w.from.board as BoardTarget,
          hole: w.from.hole,
        },
        to: {
          board: w.to.board as BoardTarget,
          hole: w.to.hole,
        },
        color: w.color,
        label: w.label,
      };
      addWire(wire);
    }

    // Apply firmware code
    if (aiPlan.firmware?.code) {
      setFirmwareCode(aiPlan.firmware.code);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      errors: [`Failed to apply plan to board: ${message}`],
      warnings,
    };
  }

  return { success: true, errors: [], warnings };
}

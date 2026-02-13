// ── AI Response Schema & Validator ──────────────────────────────────────
// Full Ajv JSON schema for CircuitPilot AI response validation.
// Per spec Section 6.3.

import Ajv, { type ErrorObject } from "ajv";
import addFormats from "ajv-formats";

// ── Ajv instance ────────────────────────────────────────────────────────

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// ── Hole ID regex patterns ──────────────────────────────────────────────

/** Breadboard terminal strip: rows a-j, cols 1-30 */
const TERMINAL_HOLE_PATTERN = "^[a-j]([1-9]|[12][0-9]|30)$";

/** Breadboard power rail: L+/L-/R+/R- followed by 1-30 */
const RAIL_HOLE_PATTERN = "^(L\\+|L-|R\\+|R-)([1-9]|[12][0-9]|30)$";

/** Perfboard: P(col 1-25)-(row 1-15) */
const PERFBOARD_HOLE_PATTERN = "^P([1-9]|1[0-9]|2[0-5])-([1-9]|1[0-5])$";

/** Combined hole ID pattern (any valid hole) */
const ANY_HOLE_PATTERN = `(${TERMINAL_HOLE_PATTERN.slice(1, -1)})|(${RAIL_HOLE_PATTERN.slice(1, -1)})|(${PERFBOARD_HOLE_PATTERN.slice(1, -1)})`;

// ── Sub-schemas ─────────────────────────────────────────────────────────

const holeIdSchema = {
  type: "string" as const,
  pattern: ANY_HOLE_PATTERN,
};

const boardTargetSchema = {
  type: "string" as const,
  enum: ["breadboard", "perfboard"],
};

const wireEndpointSchema = {
  type: "object" as const,
  required: ["board", "hole"],
  properties: {
    board: boardTargetSchema,
    hole: { type: "string" as const },
  },
  additionalProperties: false,
};

const placementSchema = {
  type: "object" as const,
  required: ["id", "type", "board", "pins"],
  properties: {
    id: { type: "string" as const, minLength: 1 },
    type: {
      type: "string" as const,
      enum: ["esp32", "led", "resistor", "button"],
    },
    variant: { type: "string" as const },
    board: boardTargetSchema,
    pins: {
      type: "object" as const,
      additionalProperties: holeIdSchema,
      minProperties: 1,
    },
    meta: {
      type: "object" as const,
      additionalProperties: true,
    },
  },
  additionalProperties: false,
};

const wireSchema = {
  type: "object" as const,
  required: ["id", "from", "to", "color"],
  properties: {
    id: { type: "string" as const, minLength: 1 },
    from: wireEndpointSchema,
    to: wireEndpointSchema,
    color: {
      type: "string" as const,
      enum: [
        "red",
        "black",
        "green",
        "yellow",
        "blue",
        "orange",
        "white",
        "purple",
        "brown",
        "gray",
      ],
    },
    label: { type: "string" as const },
  },
  additionalProperties: false,
};

const esp32PinMapEntrySchema = {
  type: "object" as const,
  required: ["role", "label"],
  properties: {
    role: {
      type: "string" as const,
      enum: [
        "digital_out",
        "digital_in",
        "pwm",
        "adc",
        "dac",
        "i2c_sda",
        "i2c_scl",
        "spi_mosi",
        "spi_miso",
        "spi_sck",
        "uart_tx",
        "uart_rx",
      ],
    },
    label: { type: "string" as const },
  },
  additionalProperties: false,
};

const firmwareSchema = {
  type: "object" as const,
  required: ["language", "board_fqbn", "libraries", "code"],
  properties: {
    language: {
      type: "string" as const,
      enum: ["arduino_cpp"],
    },
    board_fqbn: { type: "string" as const, minLength: 1 },
    libraries: {
      type: "array" as const,
      items: { type: "string" as const },
    },
    code: { type: "string" as const, minLength: 1 },
  },
  additionalProperties: false,
};

const uiControlSchema = {
  type: "object" as const,
  required: ["type", "component_id", "label"],
  properties: {
    type: {
      type: "string" as const,
      enum: ["indicator", "button", "slider", "toggle"],
    },
    component_id: { type: "string" as const, minLength: 1 },
    label: { type: "string" as const },
    min: { type: "number" as const },
    max: { type: "number" as const },
    step: { type: "number" as const },
  },
  additionalProperties: false,
};

const simulationSchema = {
  type: "object" as const,
  required: ["ui_controls", "expected_behavior"],
  properties: {
    ui_controls: {
      type: "array" as const,
      items: uiControlSchema,
    },
    expected_behavior: {
      type: "array" as const,
      items: { type: "string" as const },
      minItems: 1,
    },
  },
  additionalProperties: false,
};

const instructionHighlightsSchema = {
  type: "object" as const,
  properties: {
    holes: {
      type: "array" as const,
      items: { type: "string" as const },
    },
    component_id: { type: "string" as const },
    wire_id: { type: "string" as const },
  },
  additionalProperties: false,
};

const instructionStepSchema = {
  type: "object" as const,
  required: ["step", "text"],
  properties: {
    step: { type: "integer" as const, minimum: 1 },
    text: { type: "string" as const, minLength: 1 },
    highlights: instructionHighlightsSchema,
  },
  additionalProperties: false,
};

// ── Top-level schema ────────────────────────────────────────────────────

const aiPlanSchema = {
  type: "object" as const,
  required: [
    "schema_version",
    "project_name",
    "board_target",
    "summary",
    "warnings",
    "inventory_usage",
    "placements",
    "wires",
    "esp32_pin_map",
    "firmware",
    "simulation",
    "instructions",
  ],
  properties: {
    schema_version: {
      type: "string" as const,
      const: "1.0",
    },
    project_name: {
      type: "string" as const,
      minLength: 1,
      maxLength: 200,
    },
    board_target: boardTargetSchema,
    summary: {
      type: "string" as const,
      minLength: 1,
      maxLength: 2000,
    },
    warnings: {
      type: "array" as const,
      items: { type: "string" as const },
    },
    inventory_usage: {
      type: "object" as const,
      required: [
        "led_red",
        "led_green",
        "led_yellow",
        "resistor_120",
        "resistor_180",
        "resistor_4700",
        "resistor_220000",
        "resistor_1000000",
        "button_tactile_6mm",
        "wire_jumper",
      ],
      properties: {
        led_red: { type: "integer" as const, minimum: 0 },
        led_green: { type: "integer" as const, minimum: 0 },
        led_yellow: { type: "integer" as const, minimum: 0 },
        resistor_120: { type: "integer" as const, minimum: 0 },
        resistor_180: { type: "integer" as const, minimum: 0 },
        resistor_4700: { type: "integer" as const, minimum: 0 },
        resistor_220000: { type: "integer" as const, minimum: 0 },
        resistor_1000000: { type: "integer" as const, minimum: 0 },
        button_tactile_6mm: { type: "integer" as const, minimum: 0 },
        wire_jumper: { type: "integer" as const, minimum: 0 },
      },
      additionalProperties: false,
    },
    placements: {
      type: "array" as const,
      items: placementSchema,
    },
    wires: {
      type: "array" as const,
      items: wireSchema,
    },
    esp32_pin_map: {
      type: "object" as const,
      additionalProperties: esp32PinMapEntrySchema,
    },
    firmware: firmwareSchema,
    simulation: simulationSchema,
    instructions: {
      type: "array" as const,
      items: instructionStepSchema,
      minItems: 1,
    },
  },
  additionalProperties: false,
};

// ── Compiled validator ──────────────────────────────────────────────────

const compiledValidate = ajv.compile(aiPlanSchema);

// ── Public API ──────────────────────────────────────────────────────────

/**
 * Validates an AI-generated plan against the CircuitPilot schema.
 *
 * @param data - The parsed JSON object to validate
 * @returns An object with `valid` boolean and `errors` string array
 */
export function validateAiPlan(data: unknown): {
  valid: boolean;
  errors: string[];
} {
  const valid = compiledValidate(data);

  if (valid) {
    // Run additional semantic validation beyond JSON Schema
    const semanticErrors = runSemanticValidation(data as Record<string, unknown>);
    if (semanticErrors.length > 0) {
      return { valid: false, errors: semanticErrors };
    }
    return { valid: true, errors: [] };
  }

  const errors = formatAjvErrors(compiledValidate.errors ?? []);
  return { valid: false, errors };
}

// ── Error formatting ────────────────────────────────────────────────────

/**
 * Converts Ajv error objects into human-readable strings.
 */
function formatAjvErrors(ajvErrors: ErrorObject[]): string[] {
  return ajvErrors.map((err) => {
    const path = err.instancePath || "(root)";
    const message = err.message ?? "unknown error";
    const params = err.params ? ` (${JSON.stringify(err.params)})` : "";
    return `${path}: ${message}${params}`;
  });
}

// ── Semantic validation ─────────────────────────────────────────────────

/** Whitelisted GPIOs for cross-reference checks. */
const WHITELISTED_GPIO = new Set([
  4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34,
  35, 36, 39,
]);

/** Input-only GPIOs that must not be assigned output roles. */
const INPUT_ONLY_GPIO = new Set([34, 35, 36, 39]);

/** Output-type roles. */
const OUTPUT_ROLES = new Set([
  "digital_out",
  "pwm",
  "dac",
  "spi_mosi",
  "spi_sck",
  "uart_tx",
]);

/** Maximum inventory counts per key. */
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

/**
 * Runs semantic validation checks that go beyond JSON Schema:
 * - GPIO pins are whitelisted
 * - Input-only GPIOs are not assigned output roles
 * - Inventory usage does not exceed maximum counts
 * - Placement IDs are unique
 * - Wire IDs are unique
 * - No two component pins occupy the same hole
 */
function runSemanticValidation(plan: Record<string, unknown>): string[] {
  const errors: string[] = [];

  // Validate ESP32 pin map
  const pinMap = plan.esp32_pin_map as
    | Record<string, { role: string; label: string }>
    | undefined;
  if (pinMap) {
    for (const [gpioStr, entry] of Object.entries(pinMap)) {
      const gpioNum = parseInt(gpioStr, 10);
      if (isNaN(gpioNum)) {
        errors.push(`esp32_pin_map: Key "${gpioStr}" is not a valid GPIO number.`);
        continue;
      }
      if (!WHITELISTED_GPIO.has(gpioNum)) {
        errors.push(
          `esp32_pin_map: GPIO${gpioNum} is not in the whitelisted set.`
        );
      }
      if (INPUT_ONLY_GPIO.has(gpioNum) && OUTPUT_ROLES.has(entry.role)) {
        errors.push(
          `esp32_pin_map: GPIO${gpioNum} is input-only but was assigned output role "${entry.role}".`
        );
      }
    }
  }

  // Validate inventory usage
  const inventoryUsage = plan.inventory_usage as
    | Record<string, number>
    | undefined;
  if (inventoryUsage) {
    for (const [key, count] of Object.entries(inventoryUsage)) {
      const max = MAX_INVENTORY[key];
      if (max !== undefined && count > max) {
        errors.push(
          `inventory_usage: "${key}" uses ${count} but maximum available is ${max}.`
        );
      }
    }
  }

  // Validate placement ID uniqueness
  const placements = plan.placements as Array<{ id: string; pins: Record<string, string> }> | undefined;
  if (placements) {
    const placementIds = new Set<string>();
    const occupiedHoles = new Map<string, string>(); // hole -> component id

    for (const p of placements) {
      if (placementIds.has(p.id)) {
        errors.push(`placements: Duplicate placement ID "${p.id}".`);
      }
      placementIds.add(p.id);

      // Check for hole collisions
      for (const [pinName, holeId] of Object.entries(p.pins)) {
        const existing = occupiedHoles.get(holeId);
        if (existing && existing !== p.id) {
          errors.push(
            `placements: Hole "${holeId}" is used by both "${existing}" and "${p.id}" (pin "${pinName}").`
          );
        }
        occupiedHoles.set(holeId, p.id);
      }
    }
  }

  // Validate wire ID uniqueness
  const wires = plan.wires as Array<{ id: string }> | undefined;
  if (wires) {
    const wireIds = new Set<string>();
    for (const w of wires) {
      if (wireIds.has(w.id)) {
        errors.push(`wires: Duplicate wire ID "${w.id}".`);
      }
      wireIds.add(w.id);
    }
  }

  // Validate instruction step numbers are sequential
  const instructions = plan.instructions as Array<{ step: number }> | undefined;
  if (instructions) {
    for (let i = 0; i < instructions.length; i++) {
      if (instructions[i].step !== i + 1) {
        errors.push(
          `instructions: Step ${i + 1} has step number ${instructions[i].step} (expected ${i + 1}).`
        );
      }
    }
  }

  return errors;
}

// ── Re-export the raw compiled validator for advanced use ───────────────

export { compiledValidate as validatePlan };

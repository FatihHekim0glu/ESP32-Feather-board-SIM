// ── AI Plan Normalizer ──────────────────────────────────────────────────
// Normalizes AI output to canonical form so downstream consumers can
// rely on consistent casing, complete fields, and trimmed strings.

// ── All inventory keys (must match promptBuilder.ts) ────────────────────

const ALL_INVENTORY_KEYS = [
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
] as const;

// ── Valid wire colors ───────────────────────────────────────────────────

const VALID_WIRE_COLORS = new Set([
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
]);

// ── Helpers ─────────────────────────────────────────────────────────────

/**
 * Lowercases a hole ID if it matches the terminal strip pattern (letter + number).
 * Rail holes (L+1, R-3) and perfboard holes (P1-1) are left as-is since
 * their casing is already canonical.
 */
function normalizeHoleId(holeId: string): string {
  if (typeof holeId !== "string") return String(holeId);
  const trimmed = holeId.trim();
  // Terminal holes: single letter a-j followed by digits
  if (/^[A-Ja-j]\d+$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return trimmed;
}

/**
 * Normalizes a wire color to lowercase.
 * If the color is not recognized, defaults to "blue".
 */
function normalizeWireColor(color: unknown): string {
  if (typeof color !== "string") return "blue";
  const lower = color.trim().toLowerCase();
  return VALID_WIRE_COLORS.has(lower) ? lower : "blue";
}

/**
 * Safely trims a string field. Returns empty string for non-strings.
 */
function trimStr(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

/**
 * Safely coerces a value to a non-negative integer. Returns 0 for invalid values.
 */
function toNonNegInt(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.floor(val));
  }
  if (typeof val === "string") {
    const parsed = parseInt(val, 10);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }
  return 0;
}

// ── Main normalizer ─────────────────────────────────────────────────────

/**
 * Normalizes an AI-generated plan to canonical form.
 *
 * Operations performed:
 * - Lowercase all terminal strip hole IDs (a-j prefix)
 * - Fill in missing optional fields with defaults
 * - Ensure inventory_usage has all required keys with default 0
 * - Normalize wire colors to lowercase
 * - Trim all string fields
 * - Ensure arrays are arrays (not undefined/null)
 * - Coerce numeric fields to proper types
 *
 * @param raw - The raw parsed AI plan (should already pass schema validation)
 * @returns The normalized plan object
 */
export function normalizeAiPlan(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") {
    return raw;
  }

  const plan = raw as Record<string, unknown>;

  // ── Top-level string fields ─────────────────────────────────────────
  const normalized: Record<string, unknown> = {
    schema_version: trimStr(plan.schema_version) || "1.0",
    project_name: trimStr(plan.project_name) || "Untitled Project",
    board_target: trimStr(plan.board_target) || "breadboard",
    summary: trimStr(plan.summary) || "",
  };

  // ── Warnings ────────────────────────────────────────────────────────
  normalized.warnings = Array.isArray(plan.warnings)
    ? plan.warnings.map((w: unknown) => trimStr(w)).filter((w: string) => w.length > 0)
    : [];

  // ── Inventory usage (ensure all keys present) ───────────────────────
  const rawInventory =
    plan.inventory_usage && typeof plan.inventory_usage === "object"
      ? (plan.inventory_usage as Record<string, unknown>)
      : {};

  const inventoryUsage: Record<string, number> = {};
  for (const key of ALL_INVENTORY_KEYS) {
    inventoryUsage[key] = toNonNegInt(rawInventory[key]);
  }
  normalized.inventory_usage = inventoryUsage;

  // ── Placements ──────────────────────────────────────────────────────
  const rawPlacements = Array.isArray(plan.placements) ? plan.placements : [];
  normalized.placements = rawPlacements.map((p: unknown) => {
    if (!p || typeof p !== "object") return p;
    const placement = p as Record<string, unknown>;

    // Normalize pin hole IDs
    const rawPins =
      placement.pins && typeof placement.pins === "object"
        ? (placement.pins as Record<string, unknown>)
        : {};
    const normalizedPins: Record<string, string> = {};
    for (const [pinName, holeId] of Object.entries(rawPins)) {
      normalizedPins[pinName.trim()] = normalizeHoleId(String(holeId));
    }

    // Normalize meta
    const rawMeta =
      placement.meta && typeof placement.meta === "object"
        ? (placement.meta as Record<string, unknown>)
        : {};

    return {
      id: trimStr(placement.id),
      type: trimStr(placement.type),
      variant: trimStr(placement.variant),
      board: trimStr(placement.board) || "breadboard",
      pins: normalizedPins,
      meta: rawMeta,
    };
  });

  // ── Wires ───────────────────────────────────────────────────────────
  const rawWires = Array.isArray(plan.wires) ? plan.wires : [];
  normalized.wires = rawWires.map((w: unknown) => {
    if (!w || typeof w !== "object") return w;
    const wire = w as Record<string, unknown>;

    const from = wire.from as Record<string, unknown> | undefined;
    const to = wire.to as Record<string, unknown> | undefined;

    return {
      id: trimStr(wire.id),
      from: {
        board: trimStr(from?.board) || "breadboard",
        hole: normalizeHoleId(trimStr(from?.hole)),
      },
      to: {
        board: trimStr(to?.board) || "breadboard",
        hole: normalizeHoleId(trimStr(to?.hole)),
      },
      color: normalizeWireColor(wire.color),
      label: trimStr(wire.label) || undefined,
    };
  });

  // ── ESP32 pin map ───────────────────────────────────────────────────
  const rawPinMap =
    plan.esp32_pin_map && typeof plan.esp32_pin_map === "object"
      ? (plan.esp32_pin_map as Record<string, unknown>)
      : {};
  const esp32PinMap: Record<string, unknown> = {};
  for (const [gpio, entry] of Object.entries(rawPinMap)) {
    if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      esp32PinMap[gpio.trim()] = {
        role: trimStr(e.role),
        label: trimStr(e.label),
      };
    }
  }
  normalized.esp32_pin_map = esp32PinMap;

  // ── Firmware ────────────────────────────────────────────────────────
  const rawFirmware =
    plan.firmware && typeof plan.firmware === "object"
      ? (plan.firmware as Record<string, unknown>)
      : {};
  normalized.firmware = {
    language: trimStr(rawFirmware.language) || "arduino_cpp",
    board_fqbn: trimStr(rawFirmware.board_fqbn) || "esp32:esp32:featheresp32",
    libraries: Array.isArray(rawFirmware.libraries)
      ? rawFirmware.libraries.map((l: unknown) => trimStr(l)).filter((l: string) => l.length > 0)
      : [],
    code: trimStr(rawFirmware.code),
  };

  // ── Simulation ──────────────────────────────────────────────────────
  const rawSim =
    plan.simulation && typeof plan.simulation === "object"
      ? (plan.simulation as Record<string, unknown>)
      : {};
  normalized.simulation = {
    ui_controls: Array.isArray(rawSim.ui_controls)
      ? rawSim.ui_controls.map((ctrl: unknown) => {
          if (!ctrl || typeof ctrl !== "object") return ctrl;
          const c = ctrl as Record<string, unknown>;
          return {
            type: trimStr(c.type) || "indicator",
            component_id: trimStr(c.component_id),
            label: trimStr(c.label),
            ...(c.min !== undefined ? { min: Number(c.min) } : {}),
            ...(c.max !== undefined ? { max: Number(c.max) } : {}),
            ...(c.step !== undefined ? { step: Number(c.step) } : {}),
          };
        })
      : [],
    expected_behavior: Array.isArray(rawSim.expected_behavior)
      ? rawSim.expected_behavior.map((b: unknown) => trimStr(b)).filter((b: string) => b.length > 0)
      : [],
  };

  // ── Instructions ────────────────────────────────────────────────────
  const rawInstructions = Array.isArray(plan.instructions)
    ? plan.instructions
    : [];
  normalized.instructions = rawInstructions.map(
    (inst: unknown, index: number) => {
      if (!inst || typeof inst !== "object") return inst;
      const i = inst as Record<string, unknown>;

      const highlights =
        i.highlights && typeof i.highlights === "object"
          ? (i.highlights as Record<string, unknown>)
          : {};

      return {
        step: typeof i.step === "number" ? i.step : index + 1,
        text: trimStr(i.text),
        highlights: {
          holes: Array.isArray(highlights.holes)
            ? highlights.holes.map((h: unknown) => normalizeHoleId(trimStr(h)))
            : [],
          ...(highlights.component_id
            ? { component_id: trimStr(highlights.component_id) }
            : {}),
          ...(highlights.wire_id
            ? { wire_id: trimStr(highlights.wire_id) }
            : {}),
        },
      };
    }
  );

  return normalized;
}

// ── Voltage Divider Model for analogRead ──────────────────────────────────
// Evaluates the analog reading at a GPIO pin configured for ADC input.
// Implements the algorithm from Spec Section 7.6.
//
// A voltage divider uses two resistors to divide the supply voltage:
//
//       VCC (3.3V)
//        |
//       [Rtop]
//        |
//        +---- Analog Pin (Vout)
//        |
//       [Rbottom]
//        |
//       GND
//
//   Vout = VCC * (Rbottom / (Rtop + Rbottom))
//   ADC reading = round((Vout / VCC) * 4095)   (12-bit resolution)
//
// If the pin is floating (no resistors found), the reading is 0 with a warning.

import type { CircuitGraph, CircuitEdge } from "./graph";

// ── Result type ───────────────────────────────────────────────────────────

export interface VoltageDividerResult {
  /** ADC reading: 0-4095 (12-bit resolution) */
  reading: number;
  /** Computed output voltage in volts */
  voltage: number;
  /** Top resistor value (VCC to pin) in ohms, or null if not found */
  rTop: number | null;
  /** Bottom resistor value (pin to GND) in ohms, or null if not found */
  rBottom: number | null;
  /** Warning message if the configuration is problematic */
  warning: string | null;
}

// ── Constants ─────────────────────────────────────────────────────────────

/** ESP32 ADC resolution: 12 bits = 4096 levels (0-4095) */
const ADC_MAX = 4095;

/** Maximum number of BFS steps to prevent infinite loops */
const MAX_BFS_STEPS = 500;

// ── Main evaluation function ──────────────────────────────────────────────

/**
 * Evaluates the voltage divider reading at an analog input pin.
 *
 * The function traces paths from the pin hole to VCC and GND,
 * summing up resistances to compute the divider equation.
 *
 * @param graph - The circuit graph
 * @param analogPin - The GPIO pin number (for warning messages)
 * @param pinHole - The hole ID where the analog pin is connected
 * @param supplyVoltage - Supply voltage in volts (default 3.3V for ESP32)
 * @returns VoltageDividerResult with ADC reading, voltage, and warnings
 */
export function evaluateVoltageDivider(
  graph: CircuitGraph,
  analogPin: number,
  pinHole: string,
  supplyVoltage: number = 3.3
): VoltageDividerResult {
  // Find path from pin to VCC (through Rtop)
  const vccPath = findPathToVcc(graph, pinHole);

  // Find path from pin to GND (through Rbottom)
  const gndPath = findPathToGnd(graph, pinHole);

  // Case 1: Floating pin (no connection to either VCC or GND)
  if (!vccPath && !gndPath) {
    return {
      reading: 0,
      voltage: 0,
      rTop: null,
      rBottom: null,
      warning: `Floating analog input on GPIO ${analogPin}. Connect to a voltage divider for meaningful readings.`,
    };
  }

  // Case 2: Connected to VCC only (no path to GND)
  if (vccPath && !gndPath) {
    const rTop = sumResistance(vccPath);
    if (rTop === 0) {
      // Direct connection to VCC with no resistance
      return {
        reading: ADC_MAX,
        voltage: supplyVoltage,
        rTop: 0,
        rBottom: null,
        warning: `Analog pin GPIO ${analogPin} is directly connected to VCC with no voltage divider.`,
      };
    }
    // Connected to VCC through resistance but floating on GND side
    return {
      reading: ADC_MAX,
      voltage: supplyVoltage,
      rTop,
      rBottom: null,
      warning: `Analog pin GPIO ${analogPin} has no ground reference. Add a resistor to GND for voltage divider.`,
    };
  }

  // Case 3: Connected to GND only (no path to VCC)
  if (!vccPath && gndPath) {
    const rBottom = sumResistance(gndPath);
    return {
      reading: 0,
      voltage: 0,
      rTop: null,
      rBottom,
      warning: rBottom === 0
        ? `Analog pin GPIO ${analogPin} is directly connected to GND.`
        : `Analog pin GPIO ${analogPin} has no VCC reference. Add a resistor to VCC for voltage divider.`,
    };
  }

  // Case 4: Full voltage divider (paths to both VCC and GND)
  const rTop = sumResistance(vccPath!);
  const rBottom = sumResistance(gndPath!);

  // Handle edge cases
  if (rTop === 0 && rBottom === 0) {
    // Direct short between VCC and GND through the pin
    return {
      reading: Math.round(ADC_MAX / 2), // Undefined, estimate midpoint
      voltage: supplyVoltage / 2,
      rTop: 0,
      rBottom: 0,
      warning: `Short circuit detected on analog pin GPIO ${analogPin}! VCC and GND are directly connected.`,
    };
  }

  if (rTop === 0) {
    // Pin is directly connected to VCC
    return {
      reading: ADC_MAX,
      voltage: supplyVoltage,
      rTop: 0,
      rBottom,
      warning: null,
    };
  }

  if (rBottom === 0) {
    // Pin is directly connected to GND
    return {
      reading: 0,
      voltage: 0,
      rTop,
      rBottom: 0,
      warning: null,
    };
  }

  // Standard voltage divider calculation
  const vOut = supplyVoltage * (rBottom / (rTop + rBottom));
  const reading = Math.round((vOut / supplyVoltage) * ADC_MAX);

  // Clamp to valid ADC range
  const clampedReading = Math.max(0, Math.min(ADC_MAX, reading));

  let warning: string | null = null;

  // Check for unreasonably high impedance (may cause inaccurate readings)
  const totalR = rTop + rBottom;
  if (totalR > 1000000) {
    warning = `High impedance voltage divider (${formatResistance(totalR)}) on GPIO ${analogPin}. ADC readings may be inaccurate.`;
  }

  return {
    reading: clampedReading,
    voltage: vOut,
    rTop,
    rBottom,
    warning,
  };
}

// ── Path finding helpers ──────────────────────────────────────────────────

/**
 * Finds a path from the given hole to a VCC (positive supply) node.
 * Returns the edges along the path, or null if no path exists.
 */
function findPathToVcc(
  graph: CircuitGraph,
  fromHole: string
): CircuitEdge[] | null {
  return bfsToTarget(graph, fromHole, isVccNode);
}

/**
 * Finds a path from the given hole to a GND node.
 * Returns the edges along the path, or null if no path exists.
 */
function findPathToGnd(
  graph: CircuitGraph,
  fromHole: string
): CircuitEdge[] | null {
  return bfsToTarget(graph, fromHole, isGndNode);
}

/**
 * BFS from a starting hole to any node matching the target predicate.
 * Returns the path (list of edges), or null if no target is found.
 *
 * Skips LED edges (LEDs should not be part of voltage divider paths)
 * and open button edges.
 */
function bfsToTarget(
  graph: CircuitGraph,
  from: string,
  isTarget: (holeId: string) => boolean
): CircuitEdge[] | null {
  if (isTarget(from)) return [];

  const visited = new Set<string>();
  const queue: Array<{ node: string; path: CircuitEdge[] }> = [];
  let steps = 0;

  visited.add(from);
  queue.push({ node: from, path: [] });

  while (queue.length > 0 && steps < MAX_BFS_STEPS) {
    const current = queue.shift()!;
    steps++;

    const neighbors = graph.getNeighbors(current.node);

    for (const edge of neighbors) {
      // Skip LEDs (they shouldn't be part of a voltage divider path)
      if (edge.type === "led") continue;

      // Skip open buttons
      if (edge.type === "button" && edge.closed === false) continue;

      const nextNode = edge.to;
      if (visited.has(nextNode)) continue;

      const newPath = [...current.path, edge];

      if (isTarget(nextNode)) {
        return newPath;
      }

      visited.add(nextNode);
      queue.push({ node: nextNode, path: newPath });
    }
  }

  return null;
}

// ── Resistance calculation ────────────────────────────────────────────────

/**
 * Sums the total resistance along a path of edges.
 * Only counts edges that have a resistance property (resistors).
 */
function sumResistance(edges: CircuitEdge[]): number {
  let total = 0;
  for (const edge of edges) {
    if (edge.resistance != null && edge.resistance > 0) {
      total += edge.resistance;
    }
  }
  return total;
}

// ── Node type detection ───────────────────────────────────────────────────

/**
 * Determines if a hole represents a VCC (positive supply) connection.
 */
function isVccNode(holeId: string): boolean {
  // Breadboard positive power rails: L+1, R+3, etc.
  if (/^[LR]\+\d+$/.test(holeId)) return true;
  // Named VCC/3V3 holes from ESP32
  const lower = holeId.toLowerCase();
  if (lower.includes("3v3") || lower.includes("vcc")) return true;
  return false;
}

/**
 * Determines if a hole represents a GND connection.
 */
function isGndNode(holeId: string): boolean {
  // Breadboard negative power rails: L-1, R-5, etc.
  if (/^[LR]-\d+$/.test(holeId)) return true;
  // Named GND holes from ESP32
  if (holeId.toLowerCase().includes("gnd")) return true;
  return false;
}

// ── Utility ───────────────────────────────────────────────────────────────

/**
 * Formats a resistance value in human-readable form.
 */
function formatResistance(ohms: number): string {
  if (ohms >= 1000000) {
    return `${(ohms / 1000000).toFixed(1)}M\u03A9`;
  }
  if (ohms >= 1000) {
    return `${(ohms / 1000).toFixed(1)}k\u03A9`;
  }
  return `${ohms}\u03A9`;
}

// ── LED Electrical Model ──────────────────────────────────────────────────
// Evaluates whether an LED is on, its brightness, current draw, and safety.
// Implements the algorithm from Spec Section 7.4:
//
//   1. BFS from anode side to find path to a HIGH source (3.3V or GPIO HIGH)
//   2. BFS from cathode side to find path to GND (or GPIO LOW)
//   3. If both paths exist and LED is in forward bias:
//      - Sum all resistances along the path
//      - I = (Vsource - Vf) / Rtotal
//      - If Rtotal < 120 ohms, mark unsafe (no current limiting)
//      - brightness = min(I / 0.020, 1.0)  (20mA max brightness)
//      - isOn = I >= 0.001  (1mA threshold)

import type { CircuitGraph, CircuitEdge } from "./graph";
import type { PinInfo } from "../runtime/pins";

// ── Result type ───────────────────────────────────────────────────────────

export interface LedResult {
  /** Whether the LED is illuminated (current >= 1mA threshold) */
  isOn: boolean;
  /** Brightness from 0.0 (off) to 1.0 (full, 20mA+) */
  brightness: number;
  /** Current through the LED in milliamps */
  current: number;
  /** True if there is no adequate series resistor (risk of burnout) */
  isUnsafe: boolean;
  /** Warning message if applicable, null otherwise */
  warning: string | null;
}

// ── Constants ─────────────────────────────────────────────────────────────

/** Minimum current (mA) for LED to be considered "on" */
const MIN_CURRENT_MA = 1.0;

/** Maximum current (mA) for full brightness */
const MAX_CURRENT_MA = 20.0;

/** Minimum acceptable series resistance (ohms) to be considered "safe" */
const MIN_SAFE_RESISTANCE = 120;

/** Absolute maximum current before LED is destroyed (mA) */
const ABSOLUTE_MAX_CURRENT_MA = 30.0;

/** ESP32 GPIO internal output resistance (approximate, ohms) */
const GPIO_OUTPUT_RESISTANCE = 40;

// ── Main evaluation function ──────────────────────────────────────────────

/**
 * Evaluates the electrical state of a single LED in the circuit.
 *
 * @param graph - The circuit graph
 * @param ledComponentId - The component ID of the LED
 * @param anodeHole - The hole ID where the LED anode is placed
 * @param cathodeHole - The hole ID where the LED cathode is placed
 * @param forwardVoltage - The LED's forward voltage drop (Vf) in volts
 * @param pinStates - Current state of all GPIO pins
 * @param esp32PinToHole - Mapping from GPIO pin numbers to their hole IDs
 * @param supplyVoltage - Supply voltage (typically 3.3V for ESP32)
 * @returns LedResult with on/off state, brightness, current, and safety info
 */
export function evaluateLed(
  graph: CircuitGraph,
  ledComponentId: string,
  anodeHole: string,
  cathodeHole: string,
  forwardVoltage: number,
  pinStates: Map<number, PinInfo>,
  esp32PinToHole: Map<number, string>,
  supplyVoltage: number = 3.3
): LedResult {
  // Default result: LED is off
  const offResult: LedResult = {
    isOn: false,
    brightness: 0,
    current: 0,
    isUnsafe: false,
    warning: null,
  };

  // Find all potential HIGH sources and GND sinks
  const highSources = findHighSources(pinStates, esp32PinToHole, supplyVoltage);
  const gndSinks = findGndSinks(pinStates, esp32PinToHole);

  // Try to find a complete circuit path: HIGH -> anode -> cathode -> GND
  let bestResult: LedResult | null = null;

  for (const source of highSources) {
    // Find path from HIGH source to anode
    const pathToAnode = findPathAvoidingLed(
      graph, source.hole, anodeHole, ledComponentId
    );
    if (!pathToAnode) continue;

    for (const sink of gndSinks) {
      // Find path from cathode to GND sink
      const pathFromCathode = findPathAvoidingLed(
        graph, cathodeHole, sink.hole, ledComponentId
      );
      if (!pathFromCathode) continue;

      // Calculate total resistance in the circuit
      let totalResistance = 0;
      for (const edge of pathToAnode) {
        totalResistance += edge.resistance ?? 0;
      }
      for (const edge of pathFromCathode) {
        totalResistance += edge.resistance ?? 0;
      }

      // Add GPIO internal resistance
      totalResistance += GPIO_OUTPUT_RESISTANCE;

      // Calculate current: I = (V - Vf) / R
      const voltageAcrossResistors = source.voltage - forwardVoltage;
      if (voltageAcrossResistors <= 0) continue; // Not enough voltage

      const currentAmps = totalResistance > 0
        ? voltageAcrossResistors / totalResistance
        : voltageAcrossResistors / 1; // Prevent division by zero (1 ohm minimum)
      const currentMa = currentAmps * 1000;

      // Determine safety
      const externalResistance = totalResistance - GPIO_OUTPUT_RESISTANCE;
      const isUnsafe = externalResistance < MIN_SAFE_RESISTANCE;

      // Determine brightness (linear scale from 0 to 20mA)
      const brightness = Math.min(Math.max(currentMa / MAX_CURRENT_MA, 0), 1.0);
      const isOn = currentMa >= MIN_CURRENT_MA;

      // Generate warnings
      let warning: string | null = null;
      if (isUnsafe && isOn) {
        if (currentMa > ABSOLUTE_MAX_CURRENT_MA) {
          warning = `LED ${ledComponentId}: No series resistor! Current ${currentMa.toFixed(1)}mA exceeds absolute maximum. LED will burn out.`;
        } else {
          warning = `LED ${ledComponentId}: Low series resistance (${externalResistance.toFixed(0)}\u03A9). Recommended minimum: ${MIN_SAFE_RESISTANCE}\u03A9.`;
        }
      }

      const result: LedResult = {
        isOn,
        brightness,
        current: currentMa,
        isUnsafe,
        warning,
      };

      // Keep the result with the highest current (brightest path)
      if (!bestResult || currentMa > bestResult.current) {
        bestResult = result;
      }
    }
  }

  return bestResult ?? offResult;
}

// ── PWM-aware LED evaluation ──────────────────────────────────────────────

/**
 * Evaluates an LED with PWM support.
 * If the driving GPIO pin is using PWM, brightness is scaled by the duty cycle.
 *
 * @param graph - The circuit graph
 * @param ledComponentId - Component ID of the LED
 * @param anodeHole - Anode hole ID
 * @param cathodeHole - Cathode hole ID
 * @param forwardVoltage - LED forward voltage (Vf)
 * @param pinStates - Current GPIO pin states
 * @param esp32PinToHole - GPIO to hole mapping
 * @param pwmDutyFractions - Map of GPIO pin -> duty cycle fraction (0.0-1.0)
 * @param supplyVoltage - Supply voltage
 * @returns LedResult with PWM-adjusted brightness
 */
export function evaluateLedWithPwm(
  graph: CircuitGraph,
  ledComponentId: string,
  anodeHole: string,
  cathodeHole: string,
  forwardVoltage: number,
  pinStates: Map<number, PinInfo>,
  esp32PinToHole: Map<number, string>,
  pwmDutyFractions: Map<number, number>,
  supplyVoltage: number = 3.3
): LedResult {
  // First evaluate the static circuit
  const baseResult = evaluateLed(
    graph, ledComponentId, anodeHole, cathodeHole,
    forwardVoltage, pinStates, esp32PinToHole, supplyVoltage
  );

  if (!baseResult.isOn) return baseResult;

  // Find the driving GPIO pin
  const drivingPin = findDrivingPin(
    graph, anodeHole, cathodeHole, ledComponentId,
    pinStates, esp32PinToHole
  );

  if (drivingPin === null) return baseResult;

  const duty = pwmDutyFractions.get(drivingPin);
  if (duty === undefined || duty >= 1.0) return baseResult;

  // Scale brightness by PWM duty cycle
  return {
    ...baseResult,
    brightness: baseResult.brightness * duty,
    current: baseResult.current * duty,
    // Still report unsafe even at low duty
  };
}

// ── Helper: find HIGH voltage sources ─────────────────────────────────────

interface VoltageSource {
  hole: string;
  voltage: number;
}

/**
 * Finds all holes that can source HIGH voltage:
 * - ESP32 3V3/VCC pins (always 3.3V)
 * - GPIO pins configured as OUTPUT with digitalValue = HIGH
 */
function findHighSources(
  pinStates: Map<number, PinInfo>,
  esp32PinToHole: Map<number, string>,
  supplyVoltage: number
): VoltageSource[] {
  const sources: VoltageSource[] = [];

  for (const [gpioPin, holeId] of esp32PinToHole) {
    const state = pinStates.get(gpioPin);
    if (!state) continue;

    // GPIO in OUTPUT mode with HIGH value
    if (state.mode === 1 && state.digitalValue === 1) {
      sources.push({ hole: holeId, voltage: supplyVoltage });
    }
  }

  return sources;
}

/**
 * Finds all holes that can sink to GND:
 * - ESP32 GND pins
 * - GPIO pins configured as OUTPUT with digitalValue = LOW
 */
function findGndSinks(
  pinStates: Map<number, PinInfo>,
  esp32PinToHole: Map<number, string>
): VoltageSource[] {
  const sinks: VoltageSource[] = [];

  for (const [gpioPin, holeId] of esp32PinToHole) {
    const state = pinStates.get(gpioPin);
    if (!state) continue;

    // GPIO in OUTPUT mode with LOW value
    if (state.mode === 1 && state.digitalValue === 0) {
      sinks.push({ hole: holeId, voltage: 0 });
    }
  }

  return sinks;
}

// ── Helper: path finding avoiding the LED itself ──────────────────────────

/**
 * BFS from `from` to `to`, but does NOT traverse through the LED being evaluated.
 * This prevents the path from going "through" the LED we're trying to evaluate.
 */
function findPathAvoidingLed(
  graph: CircuitGraph,
  from: string,
  to: string,
  ledComponentId: string
): CircuitEdge[] | null {
  if (from === to) return [];

  const visited = new Set<string>();
  const queue: Array<{ node: string; path: CircuitEdge[] }> = [];

  visited.add(from);
  queue.push({ node: from, path: [] });

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = graph.getNeighbors(current.node);

    for (const edge of neighbors) {
      // Skip the LED we're evaluating
      if (edge.componentId === ledComponentId && edge.type === "led") {
        continue;
      }

      // Skip open buttons
      if (edge.type === "button" && edge.closed === false) {
        continue;
      }

      const nextNode = edge.to;
      if (visited.has(nextNode)) continue;

      const newPath = [...current.path, edge];

      if (nextNode === to) {
        return newPath;
      }

      visited.add(nextNode);
      queue.push({ node: nextNode, path: newPath });
    }
  }

  return null;
}

// ── Helper: find driving GPIO pin ─────────────────────────────────────────

/**
 * Identifies which GPIO pin is driving the LED by tracing paths from
 * the anode and cathode to GPIO output pins.
 */
function findDrivingPin(
  graph: CircuitGraph,
  anodeHole: string,
  cathodeHole: string,
  ledComponentId: string,
  pinStates: Map<number, PinInfo>,
  esp32PinToHole: Map<number, string>
): number | null {
  // Check each GPIO output pin to see if it's connected to the LED
  for (const [gpioPin, holeId] of esp32PinToHole) {
    const state = pinStates.get(gpioPin);
    if (!state || state.mode !== 1) continue; // Only OUTPUT pins

    // Check if this pin connects to anode (source) or cathode (sink)
    const toAnode = findPathAvoidingLed(graph, holeId, anodeHole, ledComponentId);
    const toCathode = findPathAvoidingLed(graph, holeId, cathodeHole, ledComponentId);

    if (toAnode || toCathode) {
      return gpioPin;
    }
  }

  return null;
}

// ── Button Model ──────────────────────────────────────────────────────────
// Evaluates the digital value at a GPIO pin connected to a push button.
// Implements the algorithm from Spec Section 7.5.
//
// Button wiring patterns supported:
//
//   1. INPUT_PULLUP + button to GND:
//      - Not pressed: pin reads HIGH (pulled up internally)
//      - Pressed: pin reads LOW (shorted to GND through button)
//
//   2. INPUT + external pull-down + button to VCC:
//      - Not pressed: pin reads LOW (pulled down externally)
//      - Pressed: pin reads HIGH (connected to VCC through button)
//
//   3. INPUT + external pull-up + button to GND:
//      - Not pressed: pin reads HIGH (pulled up externally)
//      - Pressed: pin reads LOW (shorted to GND through button)
//
// The model uses the circuit graph to determine the wiring topology
// and returns the correct digital value for the GPIO pin.

import type { CircuitGraph, CircuitEdge } from "./graph";

// ── Constants ─────────────────────────────────────────────────────────────

/** Pin mode values matching Arduino constants */
const PIN_INPUT = 0;
const PIN_OUTPUT = 1;
const PIN_INPUT_PULLUP = 2;

// ── Main evaluation function ──────────────────────────────────────────────

/**
 * Evaluates the digital value at a GPIO pin that is connected to a button.
 *
 * The function determines the pin's value based on:
 * - The pin mode (INPUT, OUTPUT, INPUT_PULLUP)
 * - Whether the button is currently pressed
 * - The circuit topology (connections to VCC, GND, pull-up/down resistors)
 *
 * @param graph - The circuit graph
 * @param buttonComponentId - The component ID of the button being evaluated
 * @param gpioPin - The GPIO pin number
 * @param pinMode - Pin mode: 0 (INPUT), 1 (OUTPUT), 2 (INPUT_PULLUP)
 * @param isPressed - Whether the button is currently pressed
 * @returns Digital value at the GPIO pin: 0 (LOW) or 1 (HIGH)
 */
export function evaluateButtonInput(
  graph: CircuitGraph,
  buttonComponentId: string,
  gpioPin: number,
  pinMode: number,
  isPressed: boolean
): number {
  // OUTPUT pins are not affected by buttons
  if (pinMode === PIN_OUTPUT) {
    return 0; // Output pins drive, they don't read
  }

  // INPUT_PULLUP mode: internal pull-up resistor
  if (pinMode === PIN_INPUT_PULLUP) {
    return evaluateInputPullup(graph, buttonComponentId, isPressed);
  }

  // INPUT mode: depends on external circuitry
  return evaluateInput(graph, buttonComponentId, isPressed);
}

// ── INPUT_PULLUP evaluation ───────────────────────────────────────────────

/**
 * Evaluates a button with INPUT_PULLUP mode.
 *
 * Standard wiring: button connects GPIO pin to GND.
 * - Not pressed: internal pull-up keeps pin HIGH (1)
 * - Pressed: button shorts pin to GND, pin reads LOW (0)
 *
 * This is the most common Arduino button wiring pattern.
 */
function evaluateInputPullup(
  graph: CircuitGraph,
  buttonComponentId: string,
  isPressed: boolean
): number {
  if (!isPressed) {
    // Button open: internal pull-up pulls pin HIGH
    return 1;
  }

  // Button closed: check if button provides a path to GND
  // In the standard wiring, pressing the button connects to GND
  const buttonEdge = findButtonEdge(graph, buttonComponentId);
  if (!buttonEdge) {
    // Button exists but has no edges in graph (shouldn't happen normally)
    return 1;
  }

  // When button is pressed and connected to GND, pin goes LOW
  // When button is pressed but not connected to GND, it depends on
  // what's on the other side. For simplicity and the most common case,
  // we return LOW when pressed with INPUT_PULLUP.
  return 0;
}

// ── INPUT evaluation ──────────────────────────────────────────────────────

/**
 * Evaluates a button with regular INPUT mode (no internal pull-up).
 *
 * The result depends on external circuitry:
 * - If the button connects to VCC when pressed: return HIGH (1)
 * - If the button connects to GND when pressed: return LOW (0)
 * - If floating (no external pull): return 0 (undefined, we default LOW)
 */
function evaluateInput(
  graph: CircuitGraph,
  buttonComponentId: string,
  isPressed: boolean
): number {
  if (!isPressed) {
    // Button open: pin state depends on pull-up/pull-down resistors
    // Check if there's a path to VCC through a resistor (pull-up)
    const buttonEdge = findButtonEdge(graph, buttonComponentId);
    if (!buttonEdge) return 0;

    // Find which side of the button the GPIO pin is on
    const gpioSide = buttonEdge.from;
    const otherSide = buttonEdge.to;

    // Check for pull-down resistor (GPIO side connected to GND through resistor)
    if (hasPathToGnd(graph, gpioSide, buttonComponentId)) {
      return 0; // Pulled LOW
    }

    // Check for pull-up resistor (GPIO side connected to VCC through resistor)
    if (hasPathToVcc(graph, gpioSide, buttonComponentId)) {
      return 1; // Pulled HIGH
    }

    // Floating input: default to LOW
    return 0;
  }

  // Button is pressed: determine what the button connects to
  const buttonEdge = findButtonEdge(graph, buttonComponentId);
  if (!buttonEdge) return 0;

  const gpioSide = buttonEdge.from;
  const otherSide = buttonEdge.to;

  // Check what the other side of the button connects to
  // If other side connects to VCC: pressing gives HIGH
  if (hasPathToVcc(graph, otherSide, buttonComponentId)) {
    return 1;
  }

  // If other side connects to GND: pressing gives LOW
  if (hasPathToGnd(graph, otherSide, buttonComponentId)) {
    return 0;
  }

  // No clear connection: return LOW
  return 0;
}

// ── Helper functions ──────────────────────────────────────────────────────

/**
 * Finds the button edge in the circuit graph by component ID.
 * Returns the first edge found, or null if the button isn't in the graph.
 */
function findButtonEdge(
  graph: CircuitGraph,
  buttonComponentId: string
): CircuitEdge | null {
  for (const [, edges] of graph.adjacency) {
    for (const edge of edges) {
      if (edge.componentId === buttonComponentId && edge.type === "button") {
        return edge;
      }
    }
  }
  return null;
}

/**
 * Checks if there's a path from the given hole to a GND node.
 * GND nodes are identified by rail holes ending with "-" or holes
 * named/connected to a GND source.
 *
 * @param graph - Circuit graph
 * @param fromHole - Starting hole
 * @param avoidComponentId - Component to avoid in path search
 * @returns true if a path to GND exists
 */
function hasPathToGnd(
  graph: CircuitGraph,
  fromHole: string,
  avoidComponentId: string
): boolean {
  const visited = new Set<string>();
  const stack: string[] = [fromHole];

  while (stack.length > 0) {
    const node = stack.pop()!;
    if (visited.has(node)) continue;
    visited.add(node);

    // Check if this node is a GND node
    if (isGndHole(node)) {
      return true;
    }

    for (const edge of graph.getNeighbors(node)) {
      // Skip the button we're evaluating
      if (edge.componentId === avoidComponentId && edge.type === "button") {
        continue;
      }
      // Skip open buttons
      if (edge.type === "button" && edge.closed === false) {
        continue;
      }
      if (!visited.has(edge.to)) {
        stack.push(edge.to);
      }
    }
  }

  return false;
}

/**
 * Checks if there's a path from the given hole to a VCC (3.3V) node.
 *
 * @param graph - Circuit graph
 * @param fromHole - Starting hole
 * @param avoidComponentId - Component to avoid in path search
 * @returns true if a path to VCC exists
 */
function hasPathToVcc(
  graph: CircuitGraph,
  fromHole: string,
  avoidComponentId: string
): boolean {
  const visited = new Set<string>();
  const stack: string[] = [fromHole];

  while (stack.length > 0) {
    const node = stack.pop()!;
    if (visited.has(node)) continue;
    visited.add(node);

    // Check if this node is a VCC node
    if (isVccHole(node)) {
      return true;
    }

    for (const edge of graph.getNeighbors(node)) {
      // Skip the button we're evaluating
      if (edge.componentId === avoidComponentId && edge.type === "button") {
        continue;
      }
      // Skip open buttons
      if (edge.type === "button" && edge.closed === false) {
        continue;
      }
      if (!visited.has(edge.to)) {
        stack.push(edge.to);
      }
    }
  }

  return false;
}

/**
 * Determines if a hole ID represents a GND connection.
 * Breadboard negative rails (L-, R-) are conventionally GND.
 */
function isGndHole(holeId: string): boolean {
  // Breadboard negative power rails
  if (/^[LR]-\d+$/.test(holeId)) return true;
  // Named GND holes (from ESP32 pin mapping)
  if (holeId.toLowerCase().includes("gnd")) return true;
  return false;
}

/**
 * Determines if a hole ID represents a VCC (positive supply) connection.
 * Breadboard positive rails (L+, R+) are conventionally VCC.
 */
function isVccHole(holeId: string): boolean {
  // Breadboard positive power rails
  if (/^[LR]\+\d+$/.test(holeId)) return true;
  // Named VCC/3V3 holes (from ESP32 pin mapping)
  const lower = holeId.toLowerCase();
  if (lower.includes("3v3") || lower.includes("vcc") || lower.includes("vin")) {
    return true;
  }
  return false;
}

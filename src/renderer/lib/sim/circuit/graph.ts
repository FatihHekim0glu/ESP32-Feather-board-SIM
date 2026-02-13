// ── Circuit Graph Builder ─────────────────────────────────────────────────
// Builds an adjacency-list circuit graph from placed components and wires.
// The graph represents electrical connections between breadboard holes,
// with edges typed by their connection nature (wire, resistor, LED, button, etc.).
//
// This graph is consumed by the LED model, button model, and voltage divider
// model to evaluate circuit behavior during simulation.

import type { PlacedComponent, Wire, BoardTarget } from "../../../../types/shared";
import { getConnectedHoles } from "../../../board/breadboardModel";
import { getConnectedHoles as getPerfConnectedHoles } from "../../../board/perfboardModel";

// ── Types ─────────────────────────────────────────────────────────────────

export type EdgeType = "wire" | "resistor" | "led" | "button" | "internal";

export interface CircuitEdge {
  /** Source hole ID */
  from: string;
  /** Destination hole ID */
  to: string;
  /** Type of electrical connection */
  type: EdgeType;
  /** Component ID that owns this edge (if applicable) */
  componentId?: string;
  /** Resistance in ohms (for resistors) */
  resistance?: number;
  /** Forward voltage drop (for LEDs) */
  forwardVoltage?: number;
  /** Direction indicator for diode-like components */
  direction?: "anode-cathode";
  /** Whether the connection is closed (for buttons; true = pressed) */
  closed?: boolean;
}

// ── CircuitGraph class ────────────────────────────────────────────────────

export class CircuitGraph {
  /** Adjacency list: hole ID -> list of edges from that hole */
  adjacency: Map<string, CircuitEdge[]> = new Map();

  /**
   * Adds a bidirectional edge to the graph.
   * Both endpoints get the edge added to their adjacency list.
   */
  addEdge(edge: CircuitEdge): void {
    // Add forward edge
    if (!this.adjacency.has(edge.from)) {
      this.adjacency.set(edge.from, []);
    }
    this.adjacency.get(edge.from)!.push(edge);

    // Add reverse edge (with from/to swapped, but same metadata)
    const reverseEdge: CircuitEdge = {
      ...edge,
      from: edge.to,
      to: edge.from,
    };

    // For LEDs, reverse direction reversal
    if (edge.direction === "anode-cathode") {
      reverseEdge.direction = "anode-cathode"; // keep direction label, just swap from/to
    }

    if (!this.adjacency.has(edge.to)) {
      this.adjacency.set(edge.to, []);
    }
    this.adjacency.get(edge.to)!.push(reverseEdge);
  }

  /**
   * Returns all edges connected to the given hole.
   */
  getNeighbors(node: string): CircuitEdge[] {
    return this.adjacency.get(node) ?? [];
  }

  /**
   * Returns all unique hole IDs in the graph.
   */
  getAllNodes(): string[] {
    return Array.from(this.adjacency.keys());
  }

  /**
   * BFS to find a path between two holes.
   * Optionally respects button open/closed state and LED direction.
   *
   * @param from - Starting hole ID
   * @param to - Target hole ID
   * @param respectButtons - If true, open buttons block path traversal (default: true)
   * @returns Array of edges forming the path, or null if no path exists
   */
  findPath(from: string, to: string, respectButtons: boolean = true): CircuitEdge[] | null {
    if (from === to) return [];

    const visited = new Set<string>();
    const queue: Array<{ node: string; path: CircuitEdge[] }> = [];

    visited.add(from);
    queue.push({ node: from, path: [] });

    while (queue.length > 0) {
      const current = queue.shift()!;
      const neighbors = this.getNeighbors(current.node);

      for (const edge of neighbors) {
        // Skip open buttons
        if (respectButtons && edge.type === "button" && edge.closed === false) {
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

    return null; // No path found
  }

  /**
   * Finds all holes reachable from a starting hole.
   * Useful for finding all nodes in a connected net.
   *
   * @param from - Starting hole ID
   * @param respectButtons - If true, open buttons block traversal
   * @returns Set of all reachable hole IDs
   */
  findReachable(from: string, respectButtons: boolean = true): Set<string> {
    const visited = new Set<string>();
    const stack: string[] = [from];

    while (stack.length > 0) {
      const node = stack.pop()!;
      if (visited.has(node)) continue;
      visited.add(node);

      for (const edge of this.getNeighbors(node)) {
        if (respectButtons && edge.type === "button" && edge.closed === false) {
          continue;
        }
        if (!visited.has(edge.to)) {
          stack.push(edge.to);
        }
      }
    }

    return visited;
  }

  /**
   * Finds a path between two holes, collecting resistance and voltage drops.
   * Used by the LED and voltage divider models.
   *
   * @returns Path info with total resistance and voltage drop, or null
   */
  findPathWithResistance(
    from: string,
    to: string
  ): { edges: CircuitEdge[]; totalResistance: number; totalForwardVoltage: number } | null {
    const path = this.findPath(from, to);
    if (!path) return null;

    let totalResistance = 0;
    let totalForwardVoltage = 0;

    for (const edge of path) {
      if (edge.resistance != null) {
        totalResistance += edge.resistance;
      }
      if (edge.forwardVoltage != null) {
        totalForwardVoltage += edge.forwardVoltage;
      }
    }

    return { edges: path, totalResistance, totalForwardVoltage };
  }
}

// ── Graph builder function ────────────────────────────────────────────────

/**
 * Builds a complete CircuitGraph from placed components and wires.
 *
 * The graph includes:
 * 1. Board connectivity edges (breadboard strips/rails, perfboard isolation)
 * 2. Wire edges connecting holes
 * 3. Component edges (resistors, LEDs, buttons with their properties)
 *
 * @param placements - All placed components on the board
 * @param wires - All wires connecting holes
 * @param boardTarget - "breadboard" or "perfboard"
 * @param continuousRails - Whether breadboard power rails are continuous
 * @returns A populated CircuitGraph
 */
export function buildCircuitGraph(
  placements: PlacedComponent[],
  wires: Wire[],
  boardTarget: BoardTarget,
  continuousRails: boolean
): CircuitGraph {
  const graph = new CircuitGraph();

  // Step 1: Add board connectivity as "internal" edges
  // We only add connectivity for holes that are actually used by components or wires
  const usedHoles = collectUsedHoles(placements, wires);

  for (const holeId of usedHoles) {
    let connected: string[];
    try {
      if (boardTarget === "breadboard") {
        connected = getConnectedHoles(holeId, continuousRails);
      } else {
        connected = getPerfConnectedHoles(holeId);
      }
    } catch {
      // Invalid hole ID - skip
      continue;
    }

    // Add internal edges between holes in the same breadboard strip
    for (const peer of connected) {
      if (peer !== holeId && usedHoles.has(peer)) {
        // Only add edge in one direction to avoid duplicates
        if (holeId < peer) {
          graph.addEdge({
            from: holeId,
            to: peer,
            type: "internal",
            resistance: 0,
          });
        }
      }
    }
  }

  // Step 2: Add wire edges
  for (const wire of wires) {
    graph.addEdge({
      from: wire.from.hole,
      to: wire.to.hole,
      type: "wire",
      resistance: 0,
    });
  }

  // Step 3: Add component edges
  for (const comp of placements) {
    addComponentEdges(graph, comp);
  }

  return graph;
}

// ── Helper functions ──────────────────────────────────────────────────────

/**
 * Collects all hole IDs referenced by components and wires.
 */
function collectUsedHoles(
  placements: PlacedComponent[],
  wires: Wire[]
): Set<string> {
  const holes = new Set<string>();

  for (const comp of placements) {
    for (const hole of Object.values(comp.pins)) {
      holes.add(hole);
    }
  }

  for (const wire of wires) {
    holes.add(wire.from.hole);
    holes.add(wire.to.hole);
  }

  return holes;
}

/**
 * Adds edges to the graph for a single component based on its type.
 */
function addComponentEdges(graph: CircuitGraph, comp: PlacedComponent): void {
  switch (comp.type) {
    case "resistor":
      addResistorEdges(graph, comp);
      break;
    case "led":
      addLedEdges(graph, comp);
      break;
    case "button":
      addButtonEdges(graph, comp);
      break;
    case "esp32":
      addEsp32Edges(graph, comp);
      break;
  }
}

/**
 * Adds a single edge for a resistor connecting its two pins.
 * Resistance is read from the component's meta.ohms field.
 */
function addResistorEdges(graph: CircuitGraph, comp: PlacedComponent): void {
  const pin1 = comp.pins["pin1"] || comp.pins["1"] || comp.pins["a"];
  const pin2 = comp.pins["pin2"] || comp.pins["2"] || comp.pins["b"];

  if (!pin1 || !pin2) return;

  const resistance = (comp.meta?.ohms as number) ?? 220;

  graph.addEdge({
    from: pin1,
    to: pin2,
    type: "resistor",
    componentId: comp.id,
    resistance,
  });
}

/**
 * Adds a directional edge for an LED connecting anode to cathode.
 * Forward voltage is derived from the LED color variant.
 */
function addLedEdges(graph: CircuitGraph, comp: PlacedComponent): void {
  const anode = comp.pins["anode"] || comp.pins["a"] || comp.pins["+"];
  const cathode = comp.pins["cathode"] || comp.pins["k"] || comp.pins["-"];

  if (!anode || !cathode) return;

  // Forward voltage depends on LED color
  const forwardVoltage = getLedForwardVoltage(comp.variant);

  graph.addEdge({
    from: anode,
    to: cathode,
    type: "led",
    componentId: comp.id,
    forwardVoltage,
    direction: "anode-cathode",
    resistance: 0, // LED forward resistance is negligible compared to series resistor
  });
}

/**
 * Returns the typical forward voltage for an LED based on its color.
 */
function getLedForwardVoltage(variant?: string): number {
  switch (variant) {
    case "red": return 1.8;
    case "yellow": return 2.0;
    case "green": return 2.2;
    case "blue": return 3.0;
    case "white": return 3.2;
    default: return 2.0; // Default forward voltage
  }
}

/**
 * Adds an edge for a button connecting its two pins.
 * The edge is marked as open (closed=false) by default.
 * The button model will evaluate whether it's pressed.
 */
function addButtonEdges(graph: CircuitGraph, comp: PlacedComponent): void {
  const pinA = comp.pins["pinA"] || comp.pins["1"] || comp.pins["a"];
  const pinB = comp.pins["pinB"] || comp.pins["2"] || comp.pins["b"];

  if (!pinA || !pinB) return;

  graph.addEdge({
    from: pinA,
    to: pinB,
    type: "button",
    componentId: comp.id,
    resistance: 0,
    closed: false, // Default: not pressed
  });
}

/**
 * Adds internal edges for the ESP32 module.
 * Each GPIO pin is connected to its corresponding hole.
 * Also connects VCC (3V3) and GND pins.
 */
function addEsp32Edges(graph: CircuitGraph, comp: PlacedComponent): void {
  // ESP32 pins are mapped to holes in the pins record.
  // The ESP32 is a source/sink, not a passive component, so we don't add
  // resistance edges. The pin states are managed by the PinManager.
  //
  // We do add internal zero-resistance edges between pins that are
  // electrically connected on the module (e.g., all GND pins share a net).
  const gndPins: string[] = [];
  const vccPins: string[] = [];

  for (const [pinName, holeId] of Object.entries(comp.pins)) {
    const lower = pinName.toLowerCase();
    if (lower === "gnd" || lower.startsWith("gnd")) {
      gndPins.push(holeId);
    } else if (lower === "3v3" || lower === "vcc" || lower === "vin") {
      vccPins.push(holeId);
    }
  }

  // Connect all GND pins together
  for (let i = 1; i < gndPins.length; i++) {
    graph.addEdge({
      from: gndPins[0],
      to: gndPins[i],
      type: "internal",
      componentId: comp.id,
      resistance: 0,
    });
  }

  // Connect all VCC pins together
  for (let i = 1; i < vccPins.length; i++) {
    graph.addEdge({
      from: vccPins[0],
      to: vccPins[i],
      type: "internal",
      componentId: comp.id,
      resistance: 0,
    });
  }
}

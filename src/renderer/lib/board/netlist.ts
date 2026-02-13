// ── Netlist Builder ─────────────────────────────────────────────────────
// Union-Find based netlist construction.
// Merges nets from:
//   1. Board connectivity (breadboard strips / rails, or perfboard isolation)
//   2. Component pin placements (e.g., two pins of a resistor)
//   3. Wires connecting holes across the board

import type { PlacedComponent, Wire, BoardTarget } from "../../types/shared";
import * as breadboardModel from "./breadboardModel";
import * as perfboardModel from "./perfboardModel";

// ── Union-Find (Disjoint Set) ───────────────────────────────────────────

export class UnionFind {
  private parent: Map<string, string> = new Map();
  private rank: Map<string, number> = new Map();

  /**
   * Ensures the element exists in the structure.
   * If it does not exist, it becomes its own root with rank 0.
   */
  private ensure(x: string): void {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      this.rank.set(x, 0);
    }
  }

  /**
   * Finds the representative (root) of the set containing `x`.
   * Uses path compression for amortized near-constant time.
   */
  find(x: string): string {
    this.ensure(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    // Path compression
    let current = x;
    while (current !== root) {
      const next = this.parent.get(current)!;
      this.parent.set(current, root);
      current = next;
    }
    return root;
  }

  /**
   * Merges the sets containing `x` and `y`.
   * Uses union by rank to keep trees shallow.
   */
  union(x: string, y: string): void {
    const rootX = this.find(x);
    const rootY = this.find(y);
    if (rootX === rootY) return;

    const rankX = this.rank.get(rootX)!;
    const rankY = this.rank.get(rootY)!;

    if (rankX < rankY) {
      this.parent.set(rootX, rootY);
    } else if (rankX > rankY) {
      this.parent.set(rootY, rootX);
    } else {
      this.parent.set(rootY, rootX);
      this.rank.set(rootX, rankX + 1);
    }
  }

  /**
   * Returns true if `x` and `y` are in the same set.
   */
  connected(x: string, y: string): boolean {
    return this.find(x) === this.find(y);
  }

  /**
   * Returns all elements that share the same representative as `x`.
   */
  getGroup(x: string): Set<string> {
    const root = this.find(x);
    const group = new Set<string>();
    for (const key of this.parent.keys()) {
      if (this.find(key) === root) {
        group.add(key);
      }
    }
    return group;
  }

  /**
   * Returns all elements tracked by this union-find.
   */
  getAllElements(): string[] {
    return Array.from(this.parent.keys());
  }
}

// ── Board model accessor ────────────────────────────────────────────────

function getBoardModel(boardTarget: BoardTarget) {
  return boardTarget === "breadboard" ? breadboardModel : perfboardModel;
}

// ── Netlist builder ─────────────────────────────────────────────────────

/**
 * Builds a complete netlist from placements, wires, and the target board's
 * inherent connectivity rules.
 *
 * @param placements - All placed components on the board
 * @param wires - All wires connecting holes
 * @param boardTarget - "breadboard" or "perfboard"
 * @param continuousRails - Whether breadboard rails are continuous (default: false)
 * @returns A map from each representative hole ID to the set of all hole IDs in that net
 */
export function buildNetlist(
  placements: PlacedComponent[],
  wires: Wire[],
  boardTarget: BoardTarget,
  continuousRails: boolean = false
): Map<string, Set<string>> {
  const uf = new UnionFind();
  const model = getBoardModel(boardTarget);

  // Step 1: Collect all holes that are actually in use.
  // We avoid merging all 830 holes upfront; instead we only merge holes
  // that are referenced by components or wires, plus their board-connected peers.
  const referencedHoles = new Set<string>();

  for (const comp of placements) {
    if (comp.board !== boardTarget) continue;
    for (const holeId of Object.values(comp.pins)) {
      referencedHoles.add(holeId);
    }
  }

  for (const wire of wires) {
    if (wire.from.board === boardTarget) {
      referencedHoles.add(wire.from.hole);
    }
    if (wire.to.board === boardTarget) {
      referencedHoles.add(wire.to.hole);
    }
  }

  // Step 2: For every referenced hole, union it with all holes that are
  // electrically connected by the board's inherent connectivity.
  for (const holeId of referencedHoles) {
    let connected: string[];
    if (boardTarget === "breadboard") {
      connected = breadboardModel.getConnectedHoles(holeId, continuousRails);
    } else {
      connected = perfboardModel.getConnectedHoles(holeId);
    }
    for (const peer of connected) {
      uf.union(holeId, peer);
    }
  }

  // Step 3: Merge nets connected by wires.
  // A wire between two holes on the same board directly unions them.
  // A wire between different boards is still tracked (both endpoints are
  // registered) but they union together as a cross-board net.
  for (const wire of wires) {
    uf.union(wire.from.hole, wire.to.hole);
  }

  // Step 4: Merge nets connected by component pins.
  // Component pins that share internal connectivity (like a wire or a
  // closed switch) are NOT merged here - that is a simulation concern.
  // However, each pin occupies a hole, and those holes participate in
  // board connectivity which was already handled in Step 2.
  // We still ensure each pin hole is registered in the union-find.
  for (const comp of placements) {
    for (const holeId of Object.values(comp.pins)) {
      uf.find(holeId); // ensures the hole is in the UF structure
    }
  }

  // Step 5: Build the result map: representative -> set of hole IDs.
  const result = new Map<string, Set<string>>();
  for (const element of uf.getAllElements()) {
    const rep = uf.find(element);
    if (!result.has(rep)) {
      result.set(rep, new Set<string>());
    }
    result.get(rep)!.add(element);
  }

  return result;
}

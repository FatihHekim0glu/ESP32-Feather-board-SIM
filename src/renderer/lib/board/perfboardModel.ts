// ── Perfboard Model ─────────────────────────────────────────────────────
// Spec Section 4.3
//
// 25 columns x 15 rows, 2.54 mm pitch.
// Every hole is electrically isolated - each hole is its own net.
// Total holes: 25 x 15 = 375

import { isPerfboardHole, formatPerfboardHole } from "./ids";

const MIN_COL = 1;
const MAX_COL = 25;
const MIN_ROW = 1;
const MAX_ROW = 15;

/**
 * Returns the net identifier for a perfboard hole.
 * Since every hole is isolated, the net is simply the hole ID itself.
 */
export function getNet(holeId: string): string {
  if (!isPerfboardHole(holeId)) {
    throw new Error(`Invalid perfboard hole ID: "${holeId}"`);
  }
  return holeId;
}

/**
 * Returns the list of holes connected to the given hole.
 * On a perfboard, every hole is isolated, so this always returns
 * an array containing only the given hole.
 */
export function getConnectedHoles(holeId: string): string[] {
  if (!isPerfboardHole(holeId)) {
    throw new Error(`Invalid perfboard hole ID: "${holeId}"`);
  }
  return [holeId];
}

/**
 * Returns all 375 perfboard hole IDs in deterministic order:
 * P1-1, P1-2, ..., P1-15, P2-1, ..., P25-15
 */
export function getAllHoleIds(): string[] {
  const holes: string[] = [];
  for (let col = MIN_COL; col <= MAX_COL; col++) {
    for (let row = MIN_ROW; row <= MAX_ROW; row++) {
      holes.push(formatPerfboardHole(col, row));
    }
  }
  return holes;
}

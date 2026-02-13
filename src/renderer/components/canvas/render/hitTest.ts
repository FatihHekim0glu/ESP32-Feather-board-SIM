// ── Spatial Hit Testing ─────────────────────────────────────────────────
// Fast grid-based lookup for the nearest hole to a given canvas coordinate.

import {
  holeToPixel,
  HOLE_SPACING,
  BOARD_PADDING,
  TERMINAL_COLS,
  TERMINAL_ROWS,
  RAIL_POSITIONS,
  PERFBOARD_COLS,
  PERFBOARD_ROWS,
} from "./geometry";

// ── Internal grid cell map ──────────────────────────────────────────────

/**
 * Divides the canvas into square cells of CELL_SIZE and assigns each hole
 * to its enclosing cell. Queries only need to check the 3x3 neighbourhood
 * around the target point instead of all 830+ holes.
 */
const CELL_SIZE = HOLE_SPACING; // one hole-spacing per cell

interface SpatialEntry {
  id: string;
  x: number;
  y: number;
}

type SpatialGrid = Map<string, SpatialEntry[]>;

function cellKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function coordToCell(v: number): number {
  return Math.floor(v / CELL_SIZE);
}

/**
 * Builds the spatial grid lazily on first access, then caches it.
 * The breadboard layout is static so this never changes at runtime.
 */
let _grid: SpatialGrid | null = null;
let _allIds: string[] | null = null;

function ensureGrid(): SpatialGrid {
  if (_grid) return _grid;

  const grid: SpatialGrid = new Map();
  const ids: string[] = [];

  const insert = (id: string) => {
    const pos = holeToPixel(id);
    if (!pos) return;
    ids.push(id);
    const cx = coordToCell(pos.x);
    const cy = coordToCell(pos.y);
    const key = cellKey(cx, cy);
    const bucket = grid.get(key);
    const entry: SpatialEntry = { id, x: pos.x, y: pos.y };
    if (bucket) {
      bucket.push(entry);
    } else {
      grid.set(key, [entry]);
    }
  };

  // Terminal holes a1..j63
  const rows = "abcdefghij";
  for (let ri = 0; ri < TERMINAL_ROWS; ri++) {
    for (let col = 1; col <= TERMINAL_COLS; col++) {
      insert(`${rows[ri]}${col}`);
    }
  }

  // Rail holes
  const rails = ["L+", "L-", "R+", "R-"] as const;
  for (const prefix of rails) {
    for (let idx = 1; idx <= RAIL_POSITIONS; idx++) {
      insert(`${prefix}${idx}`);
    }
  }

  // Perfboard holes
  for (let col = 1; col <= PERFBOARD_COLS; col++) {
    for (let row = 1; row <= PERFBOARD_ROWS; row++) {
      insert(`P${col}-${row}`);
    }
  }

  _grid = grid;
  _allIds = ids;
  return grid;
}

/** Returns all hole IDs that have been indexed. */
export function getAllHoleIds(): string[] {
  ensureGrid();
  return _allIds!;
}

// ── Public API ──────────────────────────────────────────────────────────

/**
 * Finds the nearest hole to the given canvas coordinates.
 *
 * @param canvasX  X coordinate in canvas space (after un-transforming
 *                 stage scale + offset).
 * @param canvasY  Y coordinate in canvas space.
 * @param allHoleIds  Ignored -- kept for interface compatibility. The
 *                    spatial grid already contains every hole.
 * @param snapRadius  Maximum distance in pixels (default 10).
 * @returns The hole ID of the nearest hole, or null if nothing is within
 *          snap radius.
 */
export function findNearestHole(
  canvasX: number,
  canvasY: number,
  _allHoleIds?: string[],
  snapRadius: number = 10
): string | null {
  const grid = ensureGrid();
  const snapSq = snapRadius * snapRadius;

  const cx = coordToCell(canvasX);
  const cy = coordToCell(canvasY);

  let bestId: string | null = null;
  let bestDistSq = Infinity;

  // Check 3x3 neighbourhood of cells
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const bucket = grid.get(cellKey(cx + dx, cy + dy));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const entry = bucket[i];
        const ex = canvasX - entry.x;
        const ey = canvasY - entry.y;
        const distSq = ex * ex + ey * ey;
        if (distSq < snapSq && distSq < bestDistSq) {
          bestDistSq = distSq;
          bestId = entry.id;
        }
      }
    }
  }

  return bestId;
}

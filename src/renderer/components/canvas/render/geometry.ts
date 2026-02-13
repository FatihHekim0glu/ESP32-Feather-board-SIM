// ── Breadboard & Perfboard Coordinate Geometry ─────────────────────────
// Converts hole IDs to canvas pixel coordinates and vice-versa.

import {
  parseTerminalHole,
  parseRailHole,
  parsePerfboardHole,
} from "../../../lib/board/ids";

// ── Grid Constants ──────────────────────────────────────────────────────

/** Pixels between adjacent holes (representing 2.54 mm pitch) */
export const HOLE_SPACING = 18;

/** Padding around the board perimeter */
export const BOARD_PADDING = 40;

/** Gap between power rail and terminal strip */
export const RAIL_GAP = 12;

/** Height of the center trench separating rows e and f (full row gap) */
export const TRENCH_HEIGHT = HOLE_SPACING;

// ── Breadboard dimensional constants ────────────────────────────────────

/** Terminal columns 1..30 */
export const TERMINAL_COLS = 30;

/** Terminal rows a..j */
export const TERMINAL_ROWS = 10;

/** Power rail positions per rail */
export const RAIL_POSITIONS = 30;

/** Row letter to zero-based index */
const ROW_INDEX: Record<string, number> = {
  a: 0,
  b: 1,
  c: 2,
  d: 3,
  e: 4,
  f: 5,
  g: 6,
  h: 7,
  i: 8,
  j: 9,
};

// ── Derived Y reference positions ───────────────────────────────────────

/** Y of the L+ rail (very top power rail) */
const RAIL_L_PLUS_Y = BOARD_PADDING;

/** Y of the L- rail */
const RAIL_L_MINUS_Y = BOARD_PADDING + HOLE_SPACING * 0.6;

/** Y origin for the first terminal row (row a) */
const TERMINAL_Y_ORIGIN = BOARD_PADDING + RAIL_GAP + HOLE_SPACING;

/** Y of the last upper row (row e) */
const ROW_E_Y = TERMINAL_Y_ORIGIN + 4 * HOLE_SPACING;

/** Y origin for row f (below trench) */
const ROW_F_Y = ROW_E_Y + TRENCH_HEIGHT;

/** Y of the last terminal row (row j) */
const ROW_J_Y = ROW_F_Y + 4 * HOLE_SPACING;

/** Y of the R+ rail (bottom power rail) */
const RAIL_R_PLUS_Y = ROW_J_Y + RAIL_GAP + HOLE_SPACING;

/** Y of the R- rail */
const RAIL_R_MINUS_Y = RAIL_R_PLUS_Y + HOLE_SPACING * 0.6;

// ── Board Dimensions ────────────────────────────────────────────────────

/** Total canvas width for the breadboard */
export const BOARD_WIDTH =
  BOARD_PADDING * 2 + (TERMINAL_COLS - 1) * HOLE_SPACING;

/** Total canvas height for the breadboard */
export const BOARD_HEIGHT = RAIL_R_MINUS_Y + BOARD_PADDING;

/** Perfboard columns and rows */
export const PERFBOARD_COLS = 25;
export const PERFBOARD_ROWS = 15;

/** Total canvas width for the perfboard */
export const PERFBOARD_WIDTH =
  BOARD_PADDING * 2 + (PERFBOARD_COLS - 1) * HOLE_SPACING;

/** Total canvas height for the perfboard */
export const PERFBOARD_HEIGHT =
  BOARD_PADDING * 2 + (PERFBOARD_ROWS - 1) * HOLE_SPACING;

// ── Trench geometry for external use ────────────────────────────────────

/** Y coordinate of the center trench line (midpoint between row e and row f) */
export const TRENCH_Y = (ROW_E_Y + ROW_F_Y) / 2;

/** Y coordinate of the bottom edge of the center trench */
export const TRENCH_BOTTOM_Y = TRENCH_Y + 2;

// ── Hole → Pixel ────────────────────────────────────────────────────────

/**
 * Converts any valid hole ID to canvas pixel coordinates.
 * Returns null if the ID is unrecognised.
 */
export function holeToPixel(
  holeId: string
): { x: number; y: number } | null {
  // Terminal holes: a1 .. j30
  const terminal = parseTerminalHole(holeId);
  if (terminal) {
    const { row, col } = terminal;
    const ri = ROW_INDEX[row];
    const x = BOARD_PADDING + (col - 1) * HOLE_SPACING;
    let y: number;
    if (ri <= 4) {
      // rows a-e (above trench)
      y = TERMINAL_Y_ORIGIN + ri * HOLE_SPACING;
    } else {
      // rows f-j (below trench)
      y = ROW_F_Y + (ri - 5) * HOLE_SPACING;
    }
    return { x, y };
  }

  // Rail holes: L+1..L+30, L-1..L-30, R+1..R+30, R-1..R-30
  const rail = parseRailHole(holeId);
  if (rail) {
    const { side, polarity, index } = rail;
    const x = BOARD_PADDING + (index - 1) * HOLE_SPACING;
    let y: number;
    if (side === "L") {
      y = polarity === "+" ? RAIL_L_PLUS_Y : RAIL_L_MINUS_Y;
    } else {
      y = polarity === "+" ? RAIL_R_PLUS_Y : RAIL_R_MINUS_Y;
    }
    return { x, y };
  }

  // Perfboard holes: P1-1 .. P25-15
  const perf = parsePerfboardHole(holeId);
  if (perf) {
    const { col, row } = perf;
    const x = BOARD_PADDING + (col - 1) * HOLE_SPACING;
    const y = BOARD_PADDING + (row - 1) * HOLE_SPACING;
    return { x, y };
  }

  return null;
}

// ── Pixel → Nearest Hole ────────────────────────────────────────────────

/**
 * Given canvas coordinates, returns the ID of the nearest hole within
 * `snapRadius` pixels, or null if nothing is close enough.
 *
 * Uses grid math for O(1) lookup rather than brute-force iteration.
 */
export function pixelToNearestHole(
  x: number,
  y: number,
  snapRadius: number = 10
): string | null {
  const snapSq = snapRadius * snapRadius;
  let bestId: string | null = null;
  let bestDist = Infinity;

  const checkCandidate = (id: string | null, px: number, py: number) => {
    if (!id) return;
    const dx = x - px;
    const dy = y - py;
    const distSq = dx * dx + dy * dy;
    if (distSq < snapSq && distSq < bestDist) {
      bestDist = distSq;
      bestId = id;
    }
  };

  // ── Terminal grid candidates ──────────────────────────────────────
  // Estimate column from x
  const colF = (x - BOARD_PADDING) / HOLE_SPACING + 1;
  const colMin = Math.max(1, Math.floor(colF) - 1);
  const colMax = Math.min(TERMINAL_COLS, Math.ceil(colF) + 1);

  const rows = "abcdefghij";
  for (let col = colMin; col <= colMax; col++) {
    for (let ri = 0; ri < 10; ri++) {
      const px = BOARD_PADDING + (col - 1) * HOLE_SPACING;
      const py =
        ri <= 4
          ? TERMINAL_Y_ORIGIN + ri * HOLE_SPACING
          : ROW_F_Y + (ri - 5) * HOLE_SPACING;
      checkCandidate(`${rows[ri]}${col}`, px, py);
    }
  }

  // ── Rail candidates ───────────────────────────────────────────────
  const railColF = (x - BOARD_PADDING) / HOLE_SPACING + 1;
  const railMin = Math.max(1, Math.floor(railColF) - 1);
  const railMax = Math.min(RAIL_POSITIONS, Math.ceil(railColF) + 1);

  for (let idx = railMin; idx <= railMax; idx++) {
    const px = BOARD_PADDING + (idx - 1) * HOLE_SPACING;
    checkCandidate(`L+${idx}`, px, RAIL_L_PLUS_Y);
    checkCandidate(`L-${idx}`, px, RAIL_L_MINUS_Y);
    checkCandidate(`R+${idx}`, px, RAIL_R_PLUS_Y);
    checkCandidate(`R-${idx}`, px, RAIL_R_MINUS_Y);
  }

  // ── Perfboard candidates ──────────────────────────────────────────
  const pfColF = (x - BOARD_PADDING) / HOLE_SPACING + 1;
  const pfRowF = (y - BOARD_PADDING) / HOLE_SPACING + 1;
  const pfColMin = Math.max(1, Math.floor(pfColF) - 1);
  const pfColMax = Math.min(PERFBOARD_COLS, Math.ceil(pfColF) + 1);
  const pfRowMin = Math.max(1, Math.floor(pfRowF) - 1);
  const pfRowMax = Math.min(PERFBOARD_ROWS, Math.ceil(pfRowF) + 1);

  for (let c = pfColMin; c <= pfColMax; c++) {
    for (let r = pfRowMin; r <= pfRowMax; r++) {
      const px = BOARD_PADDING + (c - 1) * HOLE_SPACING;
      const py = BOARD_PADDING + (r - 1) * HOLE_SPACING;
      checkCandidate(`P${c}-${r}`, px, py);
    }
  }

  return bestId;
}

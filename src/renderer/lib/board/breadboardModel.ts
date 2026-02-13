// ── Breadboard Electrical Connectivity Model ────────────────────────────
// Spec Section 4.2
//
// Terminal strips: cols 1-63, rows a-e (top node) and f-j (bottom node).
// Each column has two independent 5-hole nets separated by the trench.
//
// Power rails: L+, L-, R+, R- each with 50 holes.
// Split-rail mode (default): segment A (1-25) and segment B (26-50) are
// independent. Continuous mode: all 50 holes in a rail share one net.
//
// Total holes: 10 rows x 63 cols = 630 terminal + 4 rails x 50 = 200 rail = 830

import {
  isTerminalHole,
  isRailHole,
  parseTerminalHole,
  parseRailHole,
  formatTerminalHole,
  formatRailHole,
} from "./ids";

// ── Row group constants ─────────────────────────────────────────────────

const TOP_ROWS = ["a", "b", "c", "d", "e"] as const;
const BOTTOM_ROWS = ["f", "g", "h", "i", "j"] as const;
const ALL_ROWS = [...TOP_ROWS, ...BOTTOM_ROWS];
const SIDES = ["L", "R"] as const;
const POLARITIES = ["+", "-"] as const;

const MIN_COL = 1;
const MAX_COL = 63;
const MIN_RAIL = 1;
const MAX_RAIL = 50;
const RAIL_SPLIT = 25; // segment A: 1-25, segment B: 26-50

// ── Net ID generation ───────────────────────────────────────────────────

/**
 * Returns the net group identifier for a given breadboard hole.
 *
 * Terminal holes: "T<col>-top" or "T<col>-bot"
 * Rail holes (split): "R-<side><polarity>-A" or "R-<side><polarity>-B"
 * Rail holes (continuous): would need the continuousRails flag, but getNet
 * always uses split semantics. Use getConnectedHoles for continuous awareness.
 */
export function getNet(holeId: string): string {
  const terminal = parseTerminalHole(holeId);
  if (terminal) {
    const isTop = TOP_ROWS.includes(terminal.row as (typeof TOP_ROWS)[number]);
    return `T${terminal.col}-${isTop ? "top" : "bot"}`;
  }

  const rail = parseRailHole(holeId);
  if (rail) {
    const segment = rail.index <= RAIL_SPLIT ? "A" : "B";
    return `R-${rail.side}${rail.polarity}-${segment}`;
  }

  throw new Error(`Invalid breadboard hole ID: "${holeId}"`);
}

/**
 * Returns all hole IDs electrically connected to the given hole on the
 * breadboard, including the hole itself.
 *
 * @param holeId - A valid breadboard hole ID
 * @param continuousRails - If true, rail segments A and B are merged (default: false)
 */
export function getConnectedHoles(
  holeId: string,
  continuousRails: boolean = false
): string[] {
  const terminal = parseTerminalHole(holeId);
  if (terminal) {
    const isTop = TOP_ROWS.includes(terminal.row as (typeof TOP_ROWS)[number]);
    const groupRows = isTop ? TOP_ROWS : BOTTOM_ROWS;
    return groupRows.map((r) => formatTerminalHole(r, terminal.col));
  }

  const rail = parseRailHole(holeId);
  if (rail) {
    const holes: string[] = [];

    if (continuousRails) {
      // All 50 holes in this rail are connected
      for (let i = MIN_RAIL; i <= MAX_RAIL; i++) {
        holes.push(
          formatRailHole(
            rail.side as "L" | "R",
            rail.polarity as "+" | "-",
            i
          )
        );
      }
    } else {
      // Split mode: only the segment containing this hole
      const inA = rail.index <= RAIL_SPLIT;
      const start = inA ? MIN_RAIL : RAIL_SPLIT + 1;
      const end = inA ? RAIL_SPLIT : MAX_RAIL;
      for (let i = start; i <= end; i++) {
        holes.push(
          formatRailHole(
            rail.side as "L" | "R",
            rail.polarity as "+" | "-",
            i
          )
        );
      }
    }

    return holes;
  }

  throw new Error(`Invalid breadboard hole ID: "${holeId}"`);
}

/**
 * Returns true if the given ID is a breadboard rail hole.
 */
export { isRailHole };

/**
 * Returns all 830 breadboard hole IDs in deterministic order:
 * terminal holes (a1..j63) then rail holes (L+1..R-50).
 */
export function getAllHoleIds(): string[] {
  const holes: string[] = [];

  // Terminal strip: iterate cols, then rows within each col
  for (let col = MIN_COL; col <= MAX_COL; col++) {
    for (const row of ALL_ROWS) {
      holes.push(formatTerminalHole(row, col));
    }
  }

  // Power rails: L+, L-, R+, R-
  for (const side of SIDES) {
    for (const polarity of POLARITIES) {
      for (let i = MIN_RAIL; i <= MAX_RAIL; i++) {
        holes.push(formatRailHole(side, polarity, i));
      }
    }
  }

  return holes;
}

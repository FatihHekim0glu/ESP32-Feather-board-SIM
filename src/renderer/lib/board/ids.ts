// ── Hole ID System ──────────────────────────────────────────────────────
// Validators, parsers, and formatters for all board hole ID formats.
// Spec Section 4.1

// ── Regex patterns ──────────────────────────────────────────────────────

/** Breadboard terminal strip: rows a-j, cols 1-30 */
const TERMINAL_RE = /^[a-j]([1-9]|[12][0-9]|30)$/;

/** Breadboard power rails: L+/L-/R+/R- 1-30 */
const RAIL_RE = /^(L\+|L-|R\+|R-)([1-9]|[12][0-9]|30)$/;

/** Perfboard: P(col 1-25)-(row 1-15) */
const PERFBOARD_RE = /^P([1-9]|1[0-9]|2[0-5])-([1-9]|1[0-5])$/;

// ── Validators ──────────────────────────────────────────────────────────

/**
 * Returns true if `id` matches the terminal strip hole pattern (a1..j30).
 */
export function isTerminalHole(id: string): boolean {
  return TERMINAL_RE.test(id);
}

/**
 * Returns true if `id` matches the power rail hole pattern (L+1..R-30).
 */
export function isRailHole(id: string): boolean {
  return RAIL_RE.test(id);
}

/**
 * Returns true if `id` matches the perfboard hole pattern (P1-1..P25-15).
 */
export function isPerfboardHole(id: string): boolean {
  return PERFBOARD_RE.test(id);
}

/**
 * Returns true if `id` is any valid hole identifier.
 */
export function isValidHoleId(id: string): boolean {
  return isTerminalHole(id) || isRailHole(id) || isPerfboardHole(id);
}

// ── Parsers ─────────────────────────────────────────────────────────────

/**
 * Parses a terminal strip hole ID into its row letter and column number.
 * Returns null if the ID is not a valid terminal hole.
 */
export function parseTerminalHole(
  id: string
): { row: string; col: number } | null {
  if (!TERMINAL_RE.test(id)) return null;
  const row = id[0];
  const col = parseInt(id.slice(1), 10);
  return { row, col };
}

/**
 * Parses a rail hole ID into side (L/R), polarity (+/-), and index (1-30).
 * Returns null if the ID is not a valid rail hole.
 */
export function parseRailHole(
  id: string
): { side: "L" | "R"; polarity: "+" | "-"; index: number } | null {
  if (!RAIL_RE.test(id)) return null;
  const side = id[0] as "L" | "R";
  const polarity = id[1] as "+" | "-";
  const index = parseInt(id.slice(2), 10);
  return { side, polarity, index };
}

/**
 * Parses a perfboard hole ID into column and row numbers.
 * Returns null if the ID is not a valid perfboard hole.
 */
export function parsePerfboardHole(
  id: string
): { col: number; row: number } | null {
  if (!PERFBOARD_RE.test(id)) return null;
  const match = id.match(/^P(\d+)-(\d+)$/);
  if (!match) return null;
  const col = parseInt(match[1], 10);
  const row = parseInt(match[2], 10);
  return { col, row };
}

// ── Formatters ──────────────────────────────────────────────────────────

/**
 * Formats a terminal strip hole ID from row letter and column number.
 * Throws if the resulting ID would be invalid.
 */
export function formatTerminalHole(row: string, col: number): string {
  const id = `${row}${col}`;
  if (!TERMINAL_RE.test(id)) {
    throw new RangeError(
      `Invalid terminal hole parameters: row="${row}", col=${col}`
    );
  }
  return id;
}

/**
 * Formats a rail hole ID from side, polarity, and index.
 * Throws if the resulting ID would be invalid.
 */
export function formatRailHole(
  side: "L" | "R",
  polarity: "+" | "-",
  index: number
): string {
  const id = `${side}${polarity}${index}`;
  if (!RAIL_RE.test(id)) {
    throw new RangeError(
      `Invalid rail hole parameters: side="${side}", polarity="${polarity}", index=${index}`
    );
  }
  return id;
}

/**
 * Formats a perfboard hole ID from column and row numbers.
 * Throws if the resulting ID would be invalid.
 */
export function formatPerfboardHole(col: number, row: number): string {
  const id = `P${col}-${row}`;
  if (!PERFBOARD_RE.test(id)) {
    throw new RangeError(
      `Invalid perfboard hole parameters: col=${col}, row=${row}`
    );
  }
  return id;
}

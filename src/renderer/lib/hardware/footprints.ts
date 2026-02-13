// ── Component Footprints ────────────────────────────────────────────────
// Spec Section 4.5 - Physical footprint calculations for placing
// components on the breadboard.
//
// Each footprint function computes pin-label to hole-ID mappings
// based on an anchor position on the board.

import { formatTerminalHole } from "../board/ids";
import { LEFT_HEADER, RIGHT_HEADER } from "./pinout";

// ── Constants ───────────────────────────────────────────────────────────

const MIN_COL = 1;
const MAX_COL = 63;
const TERMINAL_ROWS_TOP = ["a", "b", "c", "d", "e"];
const TERMINAL_ROWS_BOT = ["f", "g", "h", "i", "j"];

// ── ESP32 Footprint ─────────────────────────────────────────────────────

/**
 * Computes the ESP32 HUZZAH32 Feather footprint on a breadboard.
 *
 * The ESP32 straddles the trench between rows e and f:
 *   - Left header (16 pins) -> row e, columns anchorCol .. anchorCol+15
 *   - Right header (12 pins) -> row f, columns anchorCol .. anchorCol+11
 *
 * Pin labels are taken from the pinout definition.
 *
 * @param anchorCol - The leftmost column of the ESP32 placement (1-based)
 * @returns A mapping of pin label -> hole ID
 */
export function computeEsp32Footprint(
  anchorCol: number
): Record<string, string> {
  const footprint: Record<string, string> = {};

  // Left header: 16 pins along row e, starting at anchorCol
  for (let i = 0; i < LEFT_HEADER.length; i++) {
    const col = anchorCol + i;
    const holeId = formatTerminalHole("e", col);
    footprint[LEFT_HEADER[i].label] = holeId;
  }

  // Right header: 12 pins along row f, starting at anchorCol
  for (let i = 0; i < RIGHT_HEADER.length; i++) {
    const col = anchorCol + i;
    const holeId = formatTerminalHole("f", col);
    footprint[RIGHT_HEADER[i].label] = holeId;
  }

  return footprint;
}

/**
 * Validates whether the ESP32 can be placed at the given anchor column.
 *
 * The left header spans 16 columns (anchorCol to anchorCol+15) and
 * the right header spans 12 columns (anchorCol to anchorCol+11).
 * The left header is the widest, so the last column used is anchorCol+15.
 *
 * @param anchorCol - The leftmost column of the ESP32 placement
 * @returns true if the placement is within bounds
 */
export function validateEsp32Placement(anchorCol: number): boolean {
  if (anchorCol < MIN_COL) return false;
  // Left header uses 16 pins: anchorCol + 15 must be <= MAX_COL
  if (anchorCol + 15 > MAX_COL) return false;
  return true;
}

// ── Button Footprint ────────────────────────────────────────────────────

/**
 * Computes the 6mm tactile push button footprint on a breadboard.
 *
 * The button straddles the trench. Given anchor column N:
 *   - pin1 = d(N)   (top-left)
 *   - pin2 = e(N)   (bottom-left, same strip as pin1 trench side)
 *   - pin3 = f(N+2) (top-right, across trench)
 *   - pin4 = g(N+2) (bottom-right)
 *
 * Internal connections:
 *   pin1-pin2 are always connected (same side of button)
 *   pin3-pin4 are always connected (same side of button)
 * When pressed:
 *   pin1/pin2 bridge to pin3/pin4
 *
 * @param anchorCol - The column for the left pair of pins (N)
 * @returns A mapping of pin name -> hole ID
 */
export function computeButtonFootprint(
  anchorCol: number
): Record<string, string> {
  return {
    pin1: formatTerminalHole("d", anchorCol),
    pin2: formatTerminalHole("e", anchorCol),
    pin3: formatTerminalHole("f", anchorCol + 2),
    pin4: formatTerminalHole("g", anchorCol + 2),
  };
}

/**
 * Validates whether a button can be placed at the given anchor column.
 *
 * The button uses columns N and N+2, both must be within 1..63.
 *
 * @param anchorCol - The column for the left pair of pins
 * @returns true if the placement is within bounds
 */
export function validateButtonPlacement(anchorCol: number): boolean {
  if (anchorCol < MIN_COL) return false;
  if (anchorCol + 2 > MAX_COL) return false;
  return true;
}

// ── LED Footprint ───────────────────────────────────────────────────────

/**
 * Computes the LED footprint given explicit anode and cathode holes.
 *
 * LEDs have 2 pins:
 *   - anode (longer leg, positive)
 *   - cathode (shorter leg, negative / flat side)
 *
 * @param anodeHole - The hole ID for the anode pin
 * @param cathodeHole - The hole ID for the cathode pin
 * @returns A mapping of pin name -> hole ID
 */
export function computeLedFootprint(
  anodeHole: string,
  cathodeHole: string
): Record<string, string> {
  return {
    anode: anodeHole,
    cathode: cathodeHole,
  };
}

// ── Resistor Footprint ──────────────────────────────────────────────────

/**
 * Computes the resistor footprint given explicit from and to holes.
 *
 * Resistors have 2 pins (non-polarized):
 *   - from (pin 1)
 *   - to (pin 2)
 *
 * @param fromHole - The hole ID for the first pin
 * @param toHole - The hole ID for the second pin
 * @returns A mapping of pin name -> hole ID
 */
export function computeResistorFootprint(
  fromHole: string,
  toHole: string
): Record<string, string> {
  return {
    from: fromHole,
    to: toHole,
  };
}

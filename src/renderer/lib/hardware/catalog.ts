// ── Hardware Catalog ────────────────────────────────────────────────────
// Spec Section 0.1 - Fixed inventory of components available in CircuitPilot.
//
// Each entry defines the component type, variant, human-readable label,
// total inventory count, electrical characteristics, and footprint info.

import type { ComponentType } from "../../types/shared";

// ── Catalog item type ───────────────────────────────────────────────────

export interface CatalogItem {
  type: ComponentType | "wire";
  variant: string;
  label: string;
  total: number; // Infinity for unlimited
  specs: Record<string, unknown>;
}

// ── Catalog data ────────────────────────────────────────────────────────

export const CATALOG: CatalogItem[] = [
  // ── ESP32 ──
  {
    type: "esp32",
    variant: "huzzah32",
    label: "ESP32 HUZZAH32 Feather",
    total: 1,
    specs: {
      manufacturer: "Adafruit",
      formFactor: "feather",
      leftPinCount: 16,
      rightPinCount: 12,
      voltage: 3.3,
    },
  },

  // ── LEDs ──
  {
    type: "led",
    variant: "red",
    label: "Red LED",
    total: 5,
    specs: {
      color: "red",
      forwardVoltage: 1.8,
      maxCurrentMa: 20,
      wavelengthNm: 620,
      pinCount: 2,
      pins: ["anode", "cathode"],
    },
  },
  {
    type: "led",
    variant: "green",
    label: "Green LED",
    total: 5,
    specs: {
      color: "green",
      forwardVoltage: 2.2,
      maxCurrentMa: 20,
      wavelengthNm: 525,
      pinCount: 2,
      pins: ["anode", "cathode"],
    },
  },
  {
    type: "led",
    variant: "yellow",
    label: "Yellow LED",
    total: 5,
    specs: {
      color: "yellow",
      forwardVoltage: 2.0,
      maxCurrentMa: 20,
      wavelengthNm: 590,
      pinCount: 2,
      pins: ["anode", "cathode"],
    },
  },

  // ── Resistors ──
  {
    type: "resistor",
    variant: "120",
    label: "120\u2126 Resistor",
    total: 12,
    specs: {
      resistance: 120,
      tolerancePercent: 5,
      powerWatts: 0.25,
      pinCount: 2,
      pins: ["from", "to"],
    },
  },
  {
    type: "resistor",
    variant: "180",
    label: "180\u2126 Resistor",
    total: 1,
    specs: {
      resistance: 180,
      tolerancePercent: 5,
      powerWatts: 0.25,
      pinCount: 2,
      pins: ["from", "to"],
    },
  },
  {
    type: "resistor",
    variant: "4700",
    label: "4.7k\u2126 Resistor",
    total: 1,
    specs: {
      resistance: 4700,
      tolerancePercent: 5,
      powerWatts: 0.25,
      pinCount: 2,
      pins: ["from", "to"],
    },
  },
  {
    type: "resistor",
    variant: "220000",
    label: "220k\u2126 Resistor",
    total: 1,
    specs: {
      resistance: 220000,
      tolerancePercent: 5,
      powerWatts: 0.25,
      pinCount: 2,
      pins: ["from", "to"],
    },
  },
  {
    type: "resistor",
    variant: "1000000",
    label: "1M\u2126 Resistor",
    total: 1,
    specs: {
      resistance: 1000000,
      tolerancePercent: 5,
      powerWatts: 0.25,
      pinCount: 2,
      pins: ["from", "to"],
    },
  },

  // ── Push Button ──
  {
    type: "button",
    variant: "tactile_6mm",
    label: "Push Button (6mm tactile, 4-pin)",
    total: 1,
    specs: {
      formFactor: "6mm_tactile",
      pinCount: 4,
      pins: ["pin1", "pin2", "pin3", "pin4"],
      internalConnections: [
        ["pin1", "pin2"],
        ["pin3", "pin4"],
      ],
      pressConnections: [
        ["pin1", "pin3"],
        ["pin2", "pin4"],
      ],
    },
  },

  // ── Wires (unlimited) ──
  {
    type: "wire",
    variant: "jumper",
    label: "Jumper Wire",
    total: Infinity,
    specs: {
      pinCount: 2,
      pins: ["from", "to"],
    },
  },
];

// ── Lookup function ─────────────────────────────────────────────────────

/**
 * Returns the catalog item matching the given type and variant,
 * or undefined if no match is found.
 */
export function getInventoryItem(
  type: ComponentType | "wire",
  variant: string
): CatalogItem | undefined {
  return CATALOG.find((item) => item.type === type && item.variant === variant);
}

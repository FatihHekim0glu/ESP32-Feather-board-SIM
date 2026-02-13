// ── Canvas Color Palette ────────────────────────────────────────────────
// Centralised color constants used by every Konva layer.

export const COLORS = {
  // ── Board ───────────────────────────────────────────────────────────
  boardBg: "#f0ead6",
  boardBgLight: "#f5f0e0",
  boardBorder: "#c8c0a8",
  boardShadow: "#a8a090",
  holeFill: "#2a2a2a",
  holeStroke: "#1a1a1a",
  holeRing: "#4a4a4a",
  holeHighlight: "#6a6a6a",
  holeHover: "#00b8d4",
  railPositive: "#dc2626",
  railNegative: "#2563eb",
  trench: "#3a3028",
  trenchLine: "#2a2018",
  trenchEdge: "#6b5f4f",

  // ── ESP32 ───────────────────────────────────────────────────────────
  esp32Board: "#1a1a1a",
  esp32BoardEdge: "#2a2a2a",
  esp32Pin: "#c5a035",
  esp32PinHighlight: "#dbb84a",
  esp32PinShadow: "#8b7020",
  esp32Label: "#e8e8e8",
  esp32RfShield: "#b0b0b0",
  esp32RfShieldEdge: "#909090",
  esp32Usb: "#c0c0c0",
  esp32UsbEdge: "#909090",
  esp32Jst: "#f0f0f0",
  esp32JstEdge: "#c0c0c0",

  // ── LED ─────────────────────────────────────────────────────────────
  ledRed: "#ef4444",
  ledGreen: "#22c55e",
  ledYellow: "#eab308",
  ledGlow: "#ffffff",

  // ── Resistor ────────────────────────────────────────────────────────
  resistorBody: "#c4a882",
  resistorStripe: "#333333",

  // ── Button ──────────────────────────────────────────────────────────
  buttonBody: "#444444",
  buttonTop: "#666666",
  buttonPressed: "#555555",

  // ── Wires ───────────────────────────────────────────────────────────
  wireDefault: "#888888",
  wireRed: "#ef4444",
  wireBlack: "#333333",
  wireGreen: "#22c55e",
  wireBlue: "#3b82f6",
  wireYellow: "#eab308",
  wireOrange: "#f97316",
  wireWhite: "#e5e7eb",

  // ── Selection & Highlights ──────────────────────────────────────────
  selectionHighlight: "#00b8d4",
  netHighlight: "#fbbf24",
  errorHighlight: "#ef4444",

  // ── Perfboard ───────────────────────────────────────────────────────
  perfboardBg: "#2d5a27",
  perfboardPad: "#c0a050",

  // ── Labels ──────────────────────────────────────────────────────────
  labelText: "#555555",
  labelTextOnBoard: "#444444",
} as const;

/** Canonical wire colour name → hex value lookup */
export const WIRE_COLORS: Record<string, string> = {
  red: COLORS.wireRed,
  black: COLORS.wireBlack,
  green: COLORS.wireGreen,
  blue: COLORS.wireBlue,
  yellow: COLORS.wireYellow,
  orange: COLORS.wireOrange,
  white: COLORS.wireWhite,
  default: COLORS.wireDefault,
};

/**
 * Resolves a wire colour string (name or hex) to its hex value.
 * Falls back to wireDefault if not recognised.
 */
export function resolveWireColor(color: string): string {
  if (color.startsWith("#")) return color;
  return WIRE_COLORS[color.toLowerCase()] ?? COLORS.wireDefault;
}

/** LED variant name → fill colour */
export const LED_COLORS: Record<string, string> = {
  red: COLORS.ledRed,
  green: COLORS.ledGreen,
  yellow: COLORS.ledYellow,
};

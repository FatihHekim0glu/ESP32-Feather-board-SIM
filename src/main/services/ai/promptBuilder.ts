// ── Prompt Builder ──────────────────────────────────────────────────────
// Builds the system prompt for CircuitPilot AI per spec Section 6.2.
// Encodes hardware catalog, ESP32 pin constraints, current board state,
// and the required response JSON schema.

// ── Constants ────────────────────────────────────────────────────────────

/** Whitelisted GPIOs on the Adafruit HUZZAH32 ESP32 Feather. */
const WHITELISTED_GPIO = [
  4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34,
  35, 36, 39,
] as const;

/** Input-only GPIOs (cannot be used as outputs). */
const INPUT_ONLY_GPIO = [34, 35, 36, 39] as const;

/** GPIOs with boot/strapping caveats. */
const GPIO_CAVEATS: Record<number, string> = {
  12: "GPIO12 is a strapping pin (MTDI). Must be LOW at boot or the ESP32 will fail to boot. Avoid using for outputs that default HIGH.",
  15: "GPIO15 is a strapping pin (MTDO). Controls debug log output at boot. A pull-down on this pin suppresses boot log output.",
};

/** ADC2 GPIOs that cannot read when WiFi is active. */
const ADC2_GPIO = [4, 12, 13, 14, 15, 25, 26, 27] as const;

// ── Hardware catalog (embedded for the prompt) ──────────────────────────

interface CatalogEntry {
  key: string;
  label: string;
  total: number;
  specs: string;
}

const HARDWARE_CATALOG: CatalogEntry[] = [
  {
    key: "esp32_huzzah32",
    label: "Adafruit HUZZAH32 ESP32 Feather",
    total: 1,
    specs: "3.3V logic, WiFi+BLE, 16 left pins, 12 right pins",
  },
  {
    key: "led_red",
    label: "Red LED (5mm)",
    total: 5,
    specs: "Vf=1.8V, max 20mA, 2-pin (anode, cathode)",
  },
  {
    key: "led_green",
    label: "Green LED (5mm)",
    total: 5,
    specs: "Vf=2.2V, max 20mA, 2-pin (anode, cathode)",
  },
  {
    key: "led_yellow",
    label: "Yellow LED (5mm)",
    total: 5,
    specs: "Vf=2.0V, max 20mA, 2-pin (anode, cathode)",
  },
  {
    key: "resistor_120",
    label: "120 ohm Resistor",
    total: 12,
    specs: "1/4W, 5% tolerance",
  },
  {
    key: "resistor_180",
    label: "180 ohm Resistor",
    total: 1,
    specs: "1/4W, 5% tolerance",
  },
  {
    key: "resistor_4700",
    label: "4.7k ohm Resistor",
    total: 1,
    specs: "1/4W, 5% tolerance",
  },
  {
    key: "resistor_220000",
    label: "220k ohm Resistor",
    total: 1,
    specs: "1/4W, 5% tolerance",
  },
  {
    key: "resistor_1000000",
    label: "1M ohm Resistor",
    total: 1,
    specs: "1/4W, 5% tolerance",
  },
  {
    key: "button_tactile_6mm",
    label: "Push Button (6mm tactile, 4-pin)",
    total: 1,
    specs: "4-pin, normally open, internal connections: (pin1-pin2), (pin3-pin4); press connects (pin1-pin3), (pin2-pin4)",
  },
  {
    key: "wire_jumper",
    label: "Jumper Wire",
    total: Infinity,
    specs: "Unlimited supply, 2-pin (from, to)",
  },
];

// ── Inventory key mapping ───────────────────────────────────────────────

/** All inventory keys that should appear in inventory_usage. */
export const ALL_INVENTORY_KEYS = [
  "led_red",
  "led_green",
  "led_yellow",
  "resistor_120",
  "resistor_180",
  "resistor_4700",
  "resistor_220000",
  "resistor_1000000",
  "button_tactile_6mm",
  "wire_jumper",
] as const;

// ── Types ────────────────────────────────────────────────────────────────

interface ProjectSnapshot {
  placements: Array<{
    id: string;
    type: string;
    variant?: string;
    board: string;
    pins: Record<string, string>;
    meta?: Record<string, unknown>;
  }>;
  wires: Array<{
    id: string;
    from: { board: string; hole: string };
    to: { board: string; hole: string };
    color: string;
    label?: string;
  }>;
  inventoryUsed: Record<string, number>;
}

// ── Helpers ──────────────────────────────────────────────────────────────

function buildInventorySection(inventoryUsed: Record<string, number>): string {
  const lines: string[] = [];
  for (const item of HARDWARE_CATALOG) {
    if (item.total === Infinity) {
      const used = inventoryUsed[item.key] ?? 0;
      lines.push(`  - ${item.label} [key: "${item.key}"]: UNLIMITED (${used} used) | ${item.specs}`);
    } else {
      const used = inventoryUsed[item.key] ?? 0;
      const remaining = Math.max(0, item.total - used);
      lines.push(
        `  - ${item.label} [key: "${item.key}"]: ${remaining}/${item.total} remaining (${used} used) | ${item.specs}`
      );
    }
  }
  return lines.join("\n");
}

function buildBoardStateSection(snapshot: ProjectSnapshot): string {
  if (snapshot.placements.length === 0 && snapshot.wires.length === 0) {
    return "  The board is currently EMPTY. No components placed, no wires connected.";
  }

  const lines: string[] = [];

  if (snapshot.placements.length > 0) {
    lines.push("  Placed components:");
    for (const p of snapshot.placements) {
      const pinStr = Object.entries(p.pins)
        .map(([pin, hole]) => `${pin}=${hole}`)
        .join(", ");
      lines.push(
        `    - [${p.id}] ${p.type}${p.variant ? `(${p.variant})` : ""} on ${p.board}: pins {${pinStr}}`
      );
    }
  }

  if (snapshot.wires.length > 0) {
    lines.push("  Wires:");
    for (const w of snapshot.wires) {
      lines.push(
        `    - [${w.id}] ${w.from.board}:${w.from.hole} -> ${w.to.board}:${w.to.hole} (${w.color}${w.label ? `, label: "${w.label}"` : ""})`
      );
    }
  }

  return lines.join("\n");
}

// ── JSON schema example for the prompt ──────────────────────────────────

const JSON_SCHEMA_EXAMPLE = `{
  "schema_version": "1.0",
  "project_name": "Blink Red LED",
  "board_target": "breadboard",
  "summary": "Blinks a single red LED on GPIO4 using a 120 ohm current-limiting resistor.",
  "warnings": [],
  "inventory_usage": {
    "led_red": 1,
    "led_green": 0,
    "led_yellow": 0,
    "resistor_120": 1,
    "resistor_180": 0,
    "resistor_4700": 0,
    "resistor_220000": 0,
    "resistor_1000000": 0,
    "button_tactile_6mm": 0,
    "wire_jumper": 2
  },
  "placements": [
    {
      "id": "led1",
      "type": "led",
      "variant": "red",
      "board": "breadboard",
      "pins": { "anode": "e15", "cathode": "e16" },
      "meta": { "label": "LED1" }
    },
    {
      "id": "r1",
      "type": "resistor",
      "variant": "120",
      "board": "breadboard",
      "pins": { "from": "d15", "to": "d10" },
      "meta": { "label": "R1" }
    }
  ],
  "wires": [
    {
      "id": "w1",
      "from": { "board": "breadboard", "hole": "a10" },
      "to": { "board": "breadboard", "hole": "a5" },
      "color": "green",
      "label": "GPIO4 to R1"
    },
    {
      "id": "w2",
      "from": { "board": "breadboard", "hole": "a16" },
      "to": { "board": "breadboard", "hole": "L-1" },
      "color": "black",
      "label": "LED cathode to GND rail"
    }
  ],
  "esp32_pin_map": {
    "4": { "role": "digital_out", "label": "LED1 control" }
  },
  "firmware": {
    "language": "arduino_cpp",
    "board_fqbn": "esp32:esp32:featheresp32",
    "libraries": [],
    "code": "#define LED_PIN 4\\n\\nvoid setup() {\\n  pinMode(LED_PIN, OUTPUT);\\n}\\n\\nvoid loop() {\\n  digitalWrite(LED_PIN, HIGH);\\n  delay(500);\\n  digitalWrite(LED_PIN, LOW);\\n  delay(500);\\n}"
  },
  "simulation": {
    "ui_controls": [
      { "type": "indicator", "component_id": "led1", "label": "Red LED" }
    ],
    "expected_behavior": [
      "LED1 should blink on and off at 1Hz (500ms on, 500ms off)"
    ]
  },
  "instructions": [
    {
      "step": 1,
      "text": "Place the 120 ohm resistor (R1) with one lead in hole d10 and the other in hole d15.",
      "highlights": { "holes": ["d10", "d15"], "component_id": "r1" }
    },
    {
      "step": 2,
      "text": "Place the red LED (LED1) with the anode (longer leg) in hole e15 and the cathode (shorter leg) in hole e16.",
      "highlights": { "holes": ["e15", "e16"], "component_id": "led1" }
    },
    {
      "step": 3,
      "text": "Connect a green wire from hole a10 (same column as R1 input) to hole a5 (ESP32 GPIO4 pin).",
      "highlights": { "holes": ["a10", "a5"], "wire_id": "w1" }
    },
    {
      "step": 4,
      "text": "Connect a black wire from hole a16 (same column as LED cathode) to L-1 (left ground rail).",
      "highlights": { "holes": ["a16", "L-1"], "wire_id": "w2" }
    }
  ]
}`;

// ── Main function ────────────────────────────────────────────────────────

/**
 * Builds the system prompt for CircuitPilot AI.
 *
 * Per spec Section 6.2 this prompt encodes:
 * - Role definition
 * - Hardware catalog with remaining counts
 * - ESP32 pin caveats and whitelisted GPIO set
 * - Current board state
 * - Required JSON response schema with example
 * - Hard constraints for valid circuit design
 *
 * @param projectSnapshot - Current board state with placements, wires, and inventory usage
 * @returns The complete system prompt string
 */
export function buildSystemPrompt(projectSnapshot: {
  placements: any[];
  wires: any[];
  inventoryUsed: Record<string, number>;
}): string {
  const snapshot = projectSnapshot as ProjectSnapshot;

  return `You are CircuitPilot AI, an expert electronics assistant for the Adafruit HUZZAH32 ESP32 Feather.
Your job is to design breadboard/perfboard circuits, write Arduino firmware, and produce dot-to-dot assembly instructions. You MUST respond with a single JSON object (no markdown, no explanation outside the JSON).

═══════════════════════════════════════════════════════════════
HARDWARE CATALOG (available components with remaining counts)
═══════════════════════════════════════════════════════════════
${buildInventorySection(snapshot.inventoryUsed)}

═══════════════════════════════════════════════════════════════
ESP32 PIN REFERENCE (Adafruit HUZZAH32 Feather)
═══════════════════════════════════════════════════════════════
Whitelisted GPIO pins you may use: [${WHITELISTED_GPIO.join(", ")}]
Input-only GPIO pins (CANNOT be used as outputs): [${INPUT_ONLY_GPIO.join(", ")}]

Pin caveats:
${Object.entries(GPIO_CAVEATS)
  .map(([pin, caveat]) => `  - GPIO${pin}: ${caveat}`)
  .join("\n")}
  - ADC2 pins [${ADC2_GPIO.join(", ")}]: Cannot read analog values when WiFi is active. Use ADC1 pins (32, 33, 34, 35, 36, 39) if WiFi is needed.
  - All GPIO outputs are 3.3V logic level.
  - Maximum source current per GPIO pin: ~12mA (recommended), 40mA absolute max.

═══════════════════════════════════════════════════════════════
CURRENT BOARD STATE
═══════════════════════════════════════════════════════════════
${buildBoardStateSection(snapshot)}

═══════════════════════════════════════════════════════════════
HARD RULES (you MUST follow all of these)
═══════════════════════════════════════════════════════════════
1. ONLY use components from the hardware catalog above. Do NOT invent components.
2. ONLY assign whitelisted GPIO pins: [${WHITELISTED_GPIO.join(", ")}].
3. Do NOT use GPIO 34, 35, 36, or 39 as outputs (they are input-only).
4. EVERY LED MUST have a current-limiting resistor in series. Calculate: R = (3.3V - Vf) / 0.015A (target 15mA).
   - Red LED (Vf=1.8V): use 120 ohm resistor => ~12.5mA (safe)
   - Green LED (Vf=2.2V): use 120 ohm resistor => ~9.2mA (safe)
   - Yellow LED (Vf=2.0V): use 120 ohm resistor => ~10.8mA (safe)
5. Stay within inventory counts. Check remaining counts above before using a component.
6. Produce exact hole IDs for ALL placements and wires:
   - Breadboard terminal strip holes: row letter (a-j) + column number (1-63), e.g. "a1", "j63"
   - Breadboard power rail holes: "L+1".."L+50", "L-1".."L-50", "R+1".."R+50", "R-1".."R-50"
   - Perfboard holes: "P1-1".."P25-15" (column-row format)
7. Hole IDs must be LOWERCASE for terminal strip holes (e.g. "e15" not "E15").
8. No two component pins may occupy the same hole.
9. Components sharing the same breadboard row (a-e or f-j) in the same column are electrically connected.
10. Include step-by-step assembly instructions referencing specific hole IDs.
11. All wire colors must be lowercase strings: "red", "black", "green", "yellow", "blue", "orange", "white", "purple".
12. The firmware code must be valid Arduino C++ for the ESP32 (board FQBN: esp32:esp32:featheresp32).
13. Always include the "inventory_usage" object with ALL keys, even if count is 0.

═══════════════════════════════════════════════════════════════
RESPONSE FORMAT (Section 6.3 JSON Schema)
═══════════════════════════════════════════════════════════════
You MUST respond with ONLY a JSON object matching this schema. No prose before or after. No markdown code fences.

Example response:
${JSON_SCHEMA_EXAMPLE}

Required top-level fields:
- "schema_version": always "1.0"
- "project_name": short descriptive name
- "board_target": "breadboard" or "perfboard"
- "summary": 1-2 sentence description of what the circuit does
- "warnings": array of warning strings (empty if none)
- "inventory_usage": object with ALL component keys and their used counts
- "placements": array of component placement objects with id, type, variant, board, pins, meta
- "wires": array of wire objects with id, from, to, color, label
- "esp32_pin_map": object mapping GPIO number strings to {role, label}
- "firmware": object with language, board_fqbn, libraries array, and code string
- "simulation": object with ui_controls array and expected_behavior array
- "instructions": array of step objects with step number, text, and highlights

Each placement pin value must be a valid hole ID. Each wire endpoint must specify board and hole.
The instructions array must have at least one step, and each step must reference specific hole IDs in its text.`;
}

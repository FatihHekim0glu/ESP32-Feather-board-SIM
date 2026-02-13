// ── Hole ID types ──────────────────────────────────────────────────────

/** Breadboard terminal strip hole: a1..j63 */
export type BreadboardTerminalHoleId = string;
/** Breadboard power rail hole: L+1..L+50, L-1..L-50, R+1..R+50, R-1..R-50 */
export type BreadboardRailHoleId = string;
/** Perfboard hole: P1-1..P25-15 */
export type PerfboardHoleId = string;
/** Any hole ID */
export type HoleId = BreadboardTerminalHoleId | BreadboardRailHoleId | PerfboardHoleId;

// ── Component types ────────────────────────────────────────────────────

export type ComponentType = "esp32" | "led" | "resistor" | "button";
export type LedColor = "red" | "green" | "yellow";
export type BoardTarget = "breadboard" | "perfboard";

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  variant?: string;
  board: BoardTarget;
  pins: Record<string, string>; // pinName → holeId
  meta: Record<string, unknown>;
}

export interface Wire {
  id: string;
  from: { board: BoardTarget; hole: string };
  to: { board: BoardTarget; hole: string };
  color: string;
  label?: string;
}

// ── Simulation state ───────────────────────────────────────────────────

export type PinMode = "INPUT" | "OUTPUT" | "INPUT_PULLUP";

export interface PinState {
  mode: PinMode;
  value: number; // 0 or 1 for digital
  analogValue: number; // 0-4095
  pwmDuty: number; // 0-255
}

export interface LedState {
  componentId: string;
  brightness: number; // 0.0 - 1.0
  current: number; // mA
  isOn: boolean;
  isUnsafe: boolean; // no current limiting resistor
}

export interface SimulationState {
  running: boolean;
  timeMs: number;
  pinStates: Record<number, PinState>; // GPIO number → state
  ledStates: LedState[];
  buttonStates: Record<string, boolean>; // component id → pressed
  serialOutput: string[];
  warnings: string[];
}

// ── AI types ───────────────────────────────────────────────────────────

export type AiProviderType = "openaiCompatible" | "anthropic";

export interface AiRawResult {
  text: string;
  requestId?: string;
  usage?: unknown;
}

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  plan?: unknown; // parsed AI plan JSON if applicable
}

// ── Project types ──────────────────────────────────────────────────────

export interface CircuitPilotProject {
  version: string;
  projectName: string;
  boardTarget: BoardTarget;
  placements: PlacedComponent[];
  wires: Wire[];
  firmware: {
    language: string;
    boardFqbn: string;
    libraries: string[];
    code: string;
  };
  aiConversation: AiMessage[];
}

// ── Settings ───────────────────────────────────────────────────────────

export interface AppSettings {
  aiProvider: AiProviderType;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  railMode: "split" | "continuous";
  arduinoCliPath: string;
  lastSerialPort: string;
}

// ── Inventory ──────────────────────────────────────────────────────────

export interface InventoryItem {
  type: ComponentType;
  variant: string;
  label: string;
  total: number;
  placed: number;
}

// ── ESP32 Pin ──────────────────────────────────────────────────────────

export type GpioRole =
  | "digital_out"
  | "digital_in"
  | "pwm"
  | "adc"
  | "dac"
  | "i2c_sda"
  | "i2c_scl"
  | "spi_mosi"
  | "spi_miso"
  | "spi_sck"
  | "uart_tx"
  | "uart_rx";

export interface Esp32PinDef {
  label: string;
  gpio: number | null;
  inputOnly: boolean;
  adcUnit: number | null; // 1 or 2 or null
  dacChannel: number | null; // 1 or 2 or null
  bootCaveat: boolean;
  i2cRole: "SCL" | "SDA" | null;
  spiRole: "SCK" | "MOSI" | "MISO" | null;
  uartRole: "TX" | "RX" | null;
  aliases: string[];
}

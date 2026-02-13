import { create } from "zustand";
import type {
  PlacedComponent,
  Wire,
  AiMessage,
  SimulationState,
  BoardTarget,
  AppSettings,
} from "../types/shared";

// ── UI Slice ───────────────────────────────────────────────────────────

type ToolMode = "select" | "wire" | "delete";

interface UiSlice {
  toolMode: ToolMode;
  selectedComponentId: string | null;
  hoveredHoleId: string | null;
  wireStartHole: string | null;
  zoom: number;
  panX: number;
  panY: number;
  showSettings: boolean;

  setToolMode(mode: ToolMode): void;
  selectComponent(id: string | null): void;
  setHoveredHole(id: string | null): void;
  setWireStart(hole: string | null): void;
  setZoom(zoom: number): void;
  setPan(x: number, y: number): void;
  setShowSettings(show: boolean): void;
}

// ── Project Slice ──────────────────────────────────────────────────────

interface ProjectSlice {
  projectName: string;
  boardTarget: BoardTarget;
  placements: PlacedComponent[];
  wires: Wire[];
  firmwareCode: string;

  setProjectName(name: string): void;
  setBoardTarget(target: BoardTarget): void;
  addPlacement(component: PlacedComponent): void;
  removePlacement(id: string): void;
  updatePlacement(id: string, update: Partial<PlacedComponent>): void;
  addWire(wire: Wire): void;
  removeWire(id: string): void;
  setFirmwareCode(code: string): void;
  clearProject(): void;
  loadProject(data: {
    projectName: string;
    boardTarget: BoardTarget;
    placements: PlacedComponent[];
    wires: Wire[];
    firmwareCode: string;
  }): void;
}

// ── AI Slice ───────────────────────────────────────────────────────────

interface AiSlice {
  aiMessages: AiMessage[];
  aiLoading: boolean;

  addAiMessage(msg: AiMessage): void;
  setAiLoading(loading: boolean): void;
  clearAiMessages(): void;
}

// ── Simulation Slice ───────────────────────────────────────────────────

interface SimSlice {
  simState: SimulationState;

  setSimState(state: SimulationState): void;
  setSimRunning(running: boolean): void;
  appendSerialOutput(line: string): void;
  clearSerialOutput(): void;
  setButtonPressed(componentId: string, pressed: boolean): void;
}

// ── Serial Slice ───────────────────────────────────────────────────────

interface SerialSlice {
  serialPorts: string[];
  serialConnected: string | null;
  serialOutput: string[];
  serialBaud: number;

  setSerialPorts(ports: string[]): void;
  setSerialConnected(port: string | null): void;
  appendSerialLine(line: string): void;
  clearSerialMonitor(): void;
  setSerialBaud(baud: number): void;
}

// ── Combined Store ─────────────────────────────────────────────────────

export type AppStore = UiSlice & ProjectSlice & AiSlice & SimSlice & SerialSlice;

const defaultSimState: SimulationState = {
  running: false,
  timeMs: 0,
  pinStates: {},
  ledStates: [],
  buttonStates: {},
  serialOutput: [],
  warnings: [],
};

export const useAppStore = create<AppStore>((set, get) => ({
  // ── UI ───
  toolMode: "select",
  selectedComponentId: null,
  hoveredHoleId: null,
  wireStartHole: null,
  zoom: 1,
  panX: 0,
  panY: 0,
  showSettings: false,

  setToolMode: (mode) => set({ toolMode: mode, wireStartHole: null }),
  selectComponent: (id) => set({ selectedComponentId: id }),
  setHoveredHole: (id) => set({ hoveredHoleId: id }),
  setWireStart: (hole) => set({ wireStartHole: hole }),
  setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(5, zoom)) }),
  setPan: (x, y) => set({ panX: x, panY: y }),
  setShowSettings: (show) => set({ showSettings: show }),

  // ── Project ───
  projectName: "Untitled Project",
  boardTarget: "breadboard",
  placements: [],
  wires: [],
  firmwareCode: `// CircuitPilot - Arduino Sketch
void setup() {
  // Initialize pins here
}

void loop() {
  // Main loop
}
`,

  setProjectName: (name) => set({ projectName: name }),
  setBoardTarget: (target) => set({ boardTarget: target }),
  addPlacement: (component) =>
    set((s) => ({ placements: [...s.placements, component] })),
  removePlacement: (id) =>
    set((s) => ({
      placements: s.placements.filter((c) => c.id !== id),
      selectedComponentId:
        s.selectedComponentId === id ? null : s.selectedComponentId,
    })),
  updatePlacement: (id, update) =>
    set((s) => ({
      placements: s.placements.map((c) =>
        c.id === id ? { ...c, ...update } : c
      ),
    })),
  addWire: (wire) => set((s) => ({ wires: [...s.wires, wire] })),
  removeWire: (id) =>
    set((s) => ({ wires: s.wires.filter((w) => w.id !== id) })),
  setFirmwareCode: (code) => set({ firmwareCode: code }),
  clearProject: () =>
    set({
      projectName: "Untitled Project",
      boardTarget: "breadboard",
      placements: [],
      wires: [],
      firmwareCode: `void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n`,
      aiMessages: [],
      simState: defaultSimState,
    }),
  loadProject: (data) => set(data),

  // ── AI ───
  aiMessages: [],
  aiLoading: false,

  addAiMessage: (msg) =>
    set((s) => ({ aiMessages: [...s.aiMessages, msg] })),
  setAiLoading: (loading) => set({ aiLoading: loading }),
  clearAiMessages: () => set({ aiMessages: [] }),

  // ── Simulation ───
  simState: defaultSimState,

  setSimState: (state) => set({ simState: state }),
  setSimRunning: (running) =>
    set((s) => ({ simState: { ...s.simState, running } })),
  appendSerialOutput: (line) =>
    set((s) => ({
      simState: {
        ...s.simState,
        serialOutput: [...s.simState.serialOutput, line].slice(-500),
      },
    })),
  clearSerialOutput: () =>
    set((s) => ({ simState: { ...s.simState, serialOutput: [] } })),
  setButtonPressed: (componentId, pressed) =>
    set((s) => ({
      simState: {
        ...s.simState,
        buttonStates: { ...s.simState.buttonStates, [componentId]: pressed },
      },
    })),

  // ── Serial ───
  serialPorts: [],
  serialConnected: null,
  serialOutput: [],
  serialBaud: 115200,

  setSerialPorts: (ports) => set({ serialPorts: ports }),
  setSerialConnected: (port) => set({ serialConnected: port }),
  appendSerialLine: (line) =>
    set((s) => ({
      serialOutput: [...s.serialOutput, line].slice(-1000),
    })),
  clearSerialMonitor: () => set({ serialOutput: [] }),
  setSerialBaud: (baud) => set({ serialBaud: baud }),
}));

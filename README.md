# CircuitPilot

AI-powered breadboard designer + ESP32 Arduino simulator for a fixed hardware kit.

CircuitPilot is a cross-platform desktop application that lets you design, simulate, and program circuits using the Adafruit HUZZAH32 ESP32 Feather board with a fixed set of components.

## Features

- **Interactive Breadboard Canvas**: Pixel-accurate 830-hole breadboard with dot-to-dot wiring using Konva.js
- **AI Circuit Designer**: Configurable AI integration (OpenAI-compatible + Anthropic) that generates complete circuit layouts with validated JSON plans
- **Arduino Simulation Engine**: PEG-parser-based Arduino C++ subset interpreter with cooperative scheduling, LED brightness modeling, button input, and voltage divider analysis
- **Code Editor**: Monaco-based Arduino C++ editor with syntax highlighting and autocomplete
- **Real Hardware Upload**: Serial communication and sketch compilation/upload via arduino-cli
- **Fixed Hardware Kit**: ESP32 HUZZAH32, breadboard, LEDs (red/green/yellow), resistors, push button - all with accurate electrical models

## Hardware Kit

| Component | Quantity | Specs |
|-----------|----------|-------|
| ESP32 HUZZAH32 Feather | 1 | 3.3V logic, WiFi+BLE |
| Red LED (3mm) | 5 | Vf=1.8V, 20mA max |
| Green LED (3mm) | 5 | Vf=2.2V, 20mA max |
| Yellow LED (3mm) | 5 | Vf=2.0V, 20mA max |
| 120Ω Resistor | 12 | 1/4W |
| 180Ω Resistor | 1 | 1/4W |
| 4.7kΩ Resistor | 1 | 1/4W |
| 220kΩ Resistor | 1 | 1/4W |
| 1MΩ Resistor | 1 | 1/4W |
| Push Button | 1 | 6mm tactile, 4-pin |
| Breadboard | 1 | 830 tie-points |
| Perfboard | 1 | 25x15, 2.54mm pitch |
| USB-C Cable | 1 | Programming + serial |

## Prerequisites

- **Node.js** 22.x LTS
- **pnpm** 10.x

## Getting Started

```bash
# Clone the repository
git clone <repo-url> circuitpilot
cd circuitpilot

# Install dependencies
pnpm install

# Run in development mode
pnpm dev
```

## Building

```bash
# Build for production
pnpm build

# Create distributable packages
pnpm dist
```

This produces:
- **macOS**: `.dmg` installer
- **Windows**: NSIS `.exe` installer

## Arduino CLI Setup

CircuitPilot can automatically download and configure `arduino-cli`. On first upload:

1. Open **Settings** (gear icon)
2. Click **Download Arduino CLI** or specify a custom path
3. The ESP32 core will be installed automatically

## Tech Stack

- **Electron** 40.4.x + **electron-vite** 5.x
- **React** 19.x + **TypeScript** 5.9.x
- **Konva.js** 10.x + **react-konva** 19.x
- **TailwindCSS** 3.4.x
- **Monaco Editor** 0.55.x
- **Zustand** 5.x (state management)
- **Ajv** 8.x (JSON schema validation)
- **serialport** 13.x (hardware communication)
- **Peggy** 4.x (PEG parser generator)

## Project Structure

```
src/
  main/           # Electron main process
    services/     # AI, Arduino CLI, Serial
    store/        # Settings + project persistence
  preload/        # Context bridge API
  renderer/       # React frontend
    components/   # UI components (layout, canvas, AI, editor)
    lib/          # Domain logic
      hardware/   # Catalog, pinout, footprints
      board/      # Breadboard/perfboard models, netlist
      sim/        # Simulation engine (VM, circuit analysis)
      ai/         # Plan normalization and application
    state/        # Zustand store
```

## License

UNLICENSED - Private project

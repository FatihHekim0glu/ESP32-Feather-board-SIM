// ── ComponentsLayer ──────────────────────────────────────────────────────
// Renders every placed component (ESP32, LED, resistor, button) from the
// Zustand store. Each component is individually clickable for selection.

import { Group, Rect, Circle, Line, Text, Shape } from "react-konva";
import { Fragment, useCallback, useMemo } from "react";
import { useAppStore } from "../../../state/useAppStore";
import type { PlacedComponent, LedState } from "../../../types/shared";
import { holeToPixel, HOLE_SPACING, TRENCH_HEIGHT } from "../render/geometry";
import { COLORS, LED_COLORS } from "../render/palette";

// ── Helpers ─────────────────────────────────────────────────────────────

function pinPos(comp: PlacedComponent, pinName: string): { x: number; y: number } | null {
  const holeId = comp.pins[pinName];
  if (!holeId) return null;
  return holeToPixel(holeId);
}

// ── Component ───────────────────────────────────────────────────────────

export function ComponentsLayer() {
  const placements = useAppStore((s) => s.placements);
  const selectedId = useAppStore((s) => s.selectedComponentId);
  const selectComponent = useAppStore((s) => s.selectComponent);
  const ledStates = useAppStore((s) => s.simState.ledStates);
  const buttonStates = useAppStore((s) => s.simState.buttonStates);
  const simRunning = useAppStore((s) => s.simState.running);
  const setButtonPressed = useAppStore((s) => s.setButtonPressed);

  const handleSelect = useCallback(
    (id: string) => {
      selectComponent(id);
    },
    [selectComponent]
  );

  return (
    <Group>
      {placements.map((comp) => {
        const isSelected = comp.id === selectedId;
        switch (comp.type) {
          case "esp32":
            return (
              <Esp32Shape
                key={comp.id}
                comp={comp}
                isSelected={isSelected}
                onSelect={handleSelect}
              />
            );
          case "led":
            return (
              <LedShape
                key={comp.id}
                comp={comp}
                isSelected={isSelected}
                onSelect={handleSelect}
                ledState={ledStates.find((ls) => ls.componentId === comp.id) ?? null}
              />
            );
          case "resistor":
            return (
              <ResistorShape
                key={comp.id}
                comp={comp}
                isSelected={isSelected}
                onSelect={handleSelect}
              />
            );
          case "button":
            return (
              <ButtonShape
                key={comp.id}
                comp={comp}
                isSelected={isSelected}
                onSelect={handleSelect}
                pressed={!!buttonStates[comp.id]}
                simRunning={simRunning}
                onPress={() => setButtonPressed(comp.id, true)}
                onRelease={() => setButtonPressed(comp.id, false)}
              />
            );
          default:
            return null;
        }
      })}
    </Group>
  );
}

// ── ESP32 ────────────────────────────────────────────────────────────────
// Realistic Adafruit HUZZAH32 ESP32 Feather board rendering.
// Black PCB with gold through-hole pads, USB-C, RF shield, JST connector,
// STEMMA QT port, SMD components, mounting holes, and silkscreen labels.

interface Esp32Props {
  comp: PlacedComponent;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

const ESP32_PIN_COUNT = 16; // pins per side for HUZZAH32
const ESP32_BOARD_W = 6 * HOLE_SPACING; // 7 holes wide: pin + 5 gaps + pin
const ESP32_PIN_SPACING = HOLE_SPACING;

function Esp32Shape({ comp, isSelected, onSelect }: Esp32Props) {
  const anchor = pinPos(comp, "anchor");
  if (!anchor) return null;

  // The ESP32 board height spans enough rows to hold its pins
  const boardH = (ESP32_PIN_COUNT - 1) * ESP32_PIN_SPACING + HOLE_SPACING;
  const boardX = anchor.x - ESP32_BOARD_W / 2;
  const boardY = anchor.y - HOLE_SPACING * 0.5;

  // Pin positions: left column and right column (centered for circular pads)
  const leftPins: { x: number; y: number }[] = [];
  const rightPins: { x: number; y: number }[] = [];

  for (let i = 0; i < ESP32_PIN_COUNT; i++) {
    const py = boardY + HOLE_SPACING * 0.5 + i * ESP32_PIN_SPACING;
    leftPins.push({ x: boardX, y: py });
    rightPins.push({ x: boardX + ESP32_BOARD_W, y: py });
  }

  // Pin labels (abbreviated GPIO names for HUZZAH32)
  const leftLabels = [
    "RST", "3V3", "NC", "GND", "A0", "A1", "A2", "A3",
    "A4", "A5", "SCK", "MO", "MI", "RX", "TX", "D21",
  ];
  const rightLabels = [
    "BAT", "EN", "USB", "D13", "D12", "D27", "D33", "D15",
    "D32", "D14", "SCL", "SDA", "", "", "", "",
  ];

  return (
    <Group onClick={() => onSelect(comp.id)}>
      {/* ── PCB body ─────────────────────────────────────────────────── */}
      <Rect
        x={boardX}
        y={boardY}
        width={ESP32_BOARD_W}
        height={boardH}
        fill={COLORS.esp32Board}
        stroke={COLORS.esp32BoardEdge}
        strokeWidth={1.5}
        cornerRadius={3}
        shadowColor="#000000"
        shadowBlur={4}
        shadowOffsetX={1}
        shadowOffsetY={2}
        shadowOpacity={0.3}
      />

      {/* ── Selection glow ───────────────────────────────────────────── */}
      {isSelected && (
        <Rect
          x={boardX - 3}
          y={boardY - 3}
          width={ESP32_BOARD_W + 6}
          height={boardH + 6}
          stroke={COLORS.selectionHighlight}
          strokeWidth={2}
          cornerRadius={5}
          dash={[6, 3]}
          listening={false}
        />
      )}

      {/* ── USB-C connector (top-left) ───────────────────────────────── */}
      <Rect
        x={boardX + 4}
        y={boardY - 5}
        width={12}
        height={7}
        fill={COLORS.esp32Usb}
        stroke={COLORS.esp32UsbEdge}
        strokeWidth={0.8}
        cornerRadius={[2, 2, 0, 0]}
        listening={false}
      />
      {/* USB port opening */}
      <Rect
        x={boardX + 6}
        y={boardY - 4}
        width={8}
        height={3}
        fill="#3a3a3a"
        cornerRadius={1}
        listening={false}
      />
      {/* USB metallic sheen */}
      <Rect
        x={boardX + 5}
        y={boardY - 5}
        width={10}
        height={0.8}
        fill="rgba(255,255,255,0.25)"
        listening={false}
      />

      {/* ── JST battery connector (top-right) ────────────────────────── */}
      <Rect
        x={boardX + ESP32_BOARD_W - 16}
        y={boardY + 4}
        width={10}
        height={6}
        fill={COLORS.esp32Jst}
        stroke={COLORS.esp32JstEdge}
        strokeWidth={0.5}
        cornerRadius={1}
        listening={false}
      />

      {/* ── ESP32 RF Shield Module (right half) ──────────────────────── */}
      <Rect
        x={boardX + ESP32_BOARD_W * 0.35}
        y={boardY + boardH * 0.12}
        width={ESP32_BOARD_W * 0.58}
        height={boardH * 0.32}
        fill={COLORS.esp32RfShield}
        stroke={COLORS.esp32RfShieldEdge}
        strokeWidth={0.8}
        cornerRadius={1}
        listening={false}
      />
      {/* Shield stamp text */}
      <Text
        x={boardX + ESP32_BOARD_W * 0.35}
        y={boardY + boardH * 0.12 + boardH * 0.14}
        text="ESP32"
        fontSize={5}
        fontFamily="sans-serif"
        fill="#707070"
        width={ESP32_BOARD_W * 0.58}
        align="center"
        listening={false}
      />

      {/* ── STEMMA QT connector (left side) ──────────────────────────── */}
      <Rect
        x={boardX + 2}
        y={boardY + 16}
        width={8}
        height={5}
        fill="#1a1a1a"
        stroke="#333333"
        strokeWidth={0.5}
        cornerRadius={0.5}
        listening={false}
      />
      {/* STEMMA QT gold pins (2x2 grid) */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          ctx.fillStyle = COLORS.esp32Pin;
          const qx = boardX + 4;
          const qy = boardY + 17.5;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 2; c++) {
              ctx.beginPath();
              ctx.arc(qx + c * 3, qy + r * 2, 0.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.fillStrokeShape(shape);
        }}
      />

      {/* ── Decorative SMD components ────────────────────────────────── */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          const smds = [
            { x: boardX + 8, y: boardY + boardH * 0.48, w: 3, h: 1.5, fill: "#2a2a1a" },
            { x: boardX + 12, y: boardY + boardH * 0.48, w: 3, h: 1.5, fill: "#2a2a1a" },
            { x: boardX + 8, y: boardY + boardH * 0.52, w: 2, h: 1.5, fill: "#4a3a1a" },
            { x: boardX + 16, y: boardY + boardH * 0.45, w: 3, h: 1.5, fill: "#2a2a1a" },
            { x: boardX + 12, y: boardY + boardH * 0.55, w: 1.5, h: 1.5, fill: "#cc3333" },
            { x: boardX + 8, y: boardY + boardH * 0.58, w: 3, h: 1.5, fill: "#2a2a1a" },
          ];
          for (const s of smds) {
            ctx.fillStyle = s.fill;
            ctx.fillRect(s.x, s.y, s.w, s.h);
          }
          ctx.fillStrokeShape(shape);
        }}
      />

      {/* ── Mounting holes (4 corners) ───────────────────────────────── */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          const corners = [
            { x: boardX + 4, y: boardY + 4 },
            { x: boardX + ESP32_BOARD_W - 4, y: boardY + 4 },
            { x: boardX + 4, y: boardY + boardH - 4 },
            { x: boardX + ESP32_BOARD_W - 4, y: boardY + boardH - 4 },
          ];
          for (const c of corners) {
            // Gold ring
            ctx.fillStyle = COLORS.esp32Pin;
            ctx.beginPath();
            ctx.arc(c.x, c.y, 2.5, 0, Math.PI * 2);
            ctx.fill();
            // Dark center
            ctx.fillStyle = COLORS.esp32Board;
            ctx.beginPath();
            ctx.arc(c.x, c.y, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStrokeShape(shape);
        }}
      />

      {/* ── Gold through-hole pads ───────────────────────────────────── */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          // Pre-create gold pad gradient
          const goldGrad = ctx.createRadialGradient(-0.3, -0.3, 0.5, 0, 0, 3.5);
          goldGrad.addColorStop(0, COLORS.esp32PinHighlight);
          goldGrad.addColorStop(0.6, COLORS.esp32Pin);
          goldGrad.addColorStop(1, COLORS.esp32PinShadow);

          const allPins = [...leftPins, ...rightPins];
          for (const p of allPins) {
            ctx.save();
            ctx.translate(p.x, p.y);

            // Shadow beneath pad
            ctx.fillStyle = "rgba(0,0,0,0.15)";
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();

            // Gold ring
            ctx.fillStyle = goldGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
            ctx.fill();

            // Drill hole center
            ctx.fillStyle = COLORS.esp32Board;
            ctx.beginPath();
            ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
          }

          ctx.fillStrokeShape(shape);
        }}
      />

      {/* ── Pin labels (left side) ───────────────────────────────────── */}
      {leftPins.map((p, i) => (
        <Text
          key={`ll${i}`}
          x={boardX + 3}
          y={p.y - 4}
          text={leftLabels[i] ?? ""}
          fontSize={5.5}
          fontFamily="monospace"
          fill={COLORS.esp32Label}
          listening={false}
        />
      ))}

      {/* ── Pin labels (right side) ──────────────────────────────────── */}
      {rightPins.map((p, i) => (
        <Text
          key={`rl${i}`}
          x={boardX + ESP32_BOARD_W - 22}
          y={p.y - 4}
          text={rightLabels[i] ?? ""}
          fontSize={5.5}
          fontFamily="monospace"
          fill={COLORS.esp32Label}
          align="right"
          width={18}
          listening={false}
        />
      ))}

      {/* ── Silkscreen: Adafruit branding ────────────────────────────── */}
      <Text
        x={boardX + 4}
        y={boardY + 6}
        text="Adafruit"
        fontSize={4}
        fontFamily="monospace"
        fill={COLORS.esp32Label}
        listening={false}
      />

      {/* ── Silkscreen: HUZZAH32 label ───────────────────────────────── */}
      <Text
        x={boardX + 4}
        y={boardY + 11}
        text="HUZZAH32"
        fontSize={3.5}
        fontFamily="monospace"
        fontStyle="bold"
        fill={COLORS.esp32Label}
        listening={false}
      />
    </Group>
  );
}

// ── LED ──────────────────────────────────────────────────────────────────
// Coloured dome/circle with two lead lines to holes.

interface LedProps {
  comp: PlacedComponent;
  isSelected: boolean;
  onSelect: (id: string) => void;
  ledState: LedState | null;
}

const LED_RADIUS = 5;
const LEAD_STROKE = 1.5;

function LedShape({ comp, isSelected, onSelect, ledState }: LedProps) {
  const anodePos = pinPos(comp, "anode");
  if (!anodePos) return null;

  const cathodePos = pinPos(comp, "cathode");
  const color = LED_COLORS[comp.variant ?? "red"] ?? COLORS.ledRed;
  const brightness = ledState?.brightness ?? 0;
  const isOn = ledState?.isOn ?? false;

  // LED dome center: between anode and cathode, or just above anode
  const cx = anodePos.x;
  const cy = cathodePos
    ? (anodePos.y + cathodePos.y) / 2
    : anodePos.y - HOLE_SPACING * 0.5;

  return (
    <Group onClick={() => onSelect(comp.id)}>
      {/* Selection ring */}
      {isSelected && (
        <Circle
          x={cx}
          y={cy}
          radius={LED_RADIUS + 4}
          stroke={COLORS.selectionHighlight}
          strokeWidth={2}
          dash={[4, 2]}
          listening={false}
        />
      )}

      {/* Leads */}
      <Line
        points={[anodePos.x, anodePos.y, cx, cy]}
        stroke="#aaa"
        strokeWidth={LEAD_STROKE}
        listening={false}
      />
      {cathodePos && (
        <Line
          points={[cathodePos.x, cathodePos.y, cx, cy]}
          stroke="#aaa"
          strokeWidth={LEAD_STROKE}
          listening={false}
        />
      )}

      {/* Glow effect when on */}
      {isOn && brightness > 0 && (
        <Circle
          x={cx}
          y={cy}
          radius={LED_RADIUS + 6}
          fill={color}
          opacity={brightness * 0.35}
          listening={false}
        />
      )}

      {/* LED dome */}
      <Circle
        x={cx}
        y={cy}
        radius={LED_RADIUS}
        fill={color}
        opacity={isOn ? 0.4 + brightness * 0.6 : 0.5}
        stroke={color}
        strokeWidth={1}
      />

      {/* Bright center highlight when lit */}
      {isOn && brightness > 0.2 && (
        <Circle
          x={cx}
          y={cy}
          radius={LED_RADIUS * 0.4}
          fill={COLORS.ledGlow}
          opacity={brightness * 0.7}
          listening={false}
        />
      )}

      {/* Unsafe warning (no resistor) */}
      {ledState?.isUnsafe && (
        <Text
          x={cx + LED_RADIUS + 2}
          y={cy - 4}
          text="!"
          fontSize={10}
          fontFamily="monospace"
          fontStyle="bold"
          fill={COLORS.errorHighlight}
          listening={false}
        />
      )}
    </Group>
  );
}

// ── Resistor ─────────────────────────────────────────────────────────────
// Small rectangular body with value label and two leads.

interface ResistorProps {
  comp: PlacedComponent;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

const RESISTOR_W = 24;
const RESISTOR_H = 10;

function ResistorShape({ comp, isSelected, onSelect }: ResistorProps) {
  const lead1Pos = pinPos(comp, "lead1");
  if (!lead1Pos) return null;

  const lead2Pos = pinPos(comp, "lead2");

  // Body center: midpoint of leads, or offset from lead1
  const cx = lead2Pos
    ? (lead1Pos.x + lead2Pos.x) / 2
    : lead1Pos.x + HOLE_SPACING * 2;
  const cy = lead2Pos
    ? (lead1Pos.y + lead2Pos.y) / 2
    : lead1Pos.y;

  // Determine rotation angle between leads
  let angle = 0;
  if (lead2Pos) {
    angle = Math.atan2(lead2Pos.y - lead1Pos.y, lead2Pos.x - lead1Pos.x) * (180 / Math.PI);
  }

  // Format resistance value
  const variant = comp.variant ?? "220";
  const ohms = parseInt(variant, 10);
  let label = `${variant}\u03A9`;
  if (ohms >= 1_000_000) label = `${(ohms / 1_000_000).toFixed(ohms % 1_000_000 === 0 ? 0 : 1)}M\u03A9`;
  else if (ohms >= 1_000) label = `${(ohms / 1_000).toFixed(ohms % 1_000 === 0 ? 0 : 1)}k\u03A9`;

  return (
    <Group onClick={() => onSelect(comp.id)}>
      {/* Selection glow */}
      {isSelected && (
        <Rect
          x={cx - RESISTOR_W / 2 - 3}
          y={cy - RESISTOR_H / 2 - 3}
          width={RESISTOR_W + 6}
          height={RESISTOR_H + 6}
          stroke={COLORS.selectionHighlight}
          strokeWidth={2}
          cornerRadius={4}
          dash={[4, 2]}
          rotation={angle}
          offsetX={0}
          offsetY={0}
          listening={false}
        />
      )}

      {/* Lead wires */}
      <Line
        points={[lead1Pos.x, lead1Pos.y, cx - RESISTOR_W / 2, cy]}
        stroke="#aaa"
        strokeWidth={LEAD_STROKE}
        listening={false}
      />
      {lead2Pos && (
        <Line
          points={[lead2Pos.x, lead2Pos.y, cx + RESISTOR_W / 2, cy]}
          stroke="#aaa"
          strokeWidth={LEAD_STROKE}
          listening={false}
        />
      )}

      {/* Resistor body */}
      <Rect
        x={cx - RESISTOR_W / 2}
        y={cy - RESISTOR_H / 2}
        width={RESISTOR_W}
        height={RESISTOR_H}
        fill={COLORS.resistorBody}
        stroke={COLORS.resistorStripe}
        strokeWidth={1}
        cornerRadius={2}
      />

      {/* Color stripes (decorative) */}
      {[0.2, 0.4, 0.6, 0.8].map((frac, i) => (
        <Rect
          key={i}
          x={cx - RESISTOR_W / 2 + RESISTOR_W * frac - 1}
          y={cy - RESISTOR_H / 2 + 1}
          width={2}
          height={RESISTOR_H - 2}
          fill={i === 3 ? "#c4a050" : COLORS.resistorStripe}
          listening={false}
        />
      ))}

      {/* Value label */}
      <Text
        x={cx - RESISTOR_W / 2}
        y={cy + RESISTOR_H / 2 + 2}
        text={label}
        fontSize={7}
        fontFamily="monospace"
        fill={COLORS.labelText}
        width={RESISTOR_W}
        align="center"
        listening={false}
      />
    </Group>
  );
}

// ── Button ───────────────────────────────────────────────────────────────
// Tactile pushbutton: square body with 4 pin circles.

interface ButtonProps {
  comp: PlacedComponent;
  isSelected: boolean;
  onSelect: (id: string) => void;
  pressed: boolean;
  simRunning: boolean;
  onPress: () => void;
  onRelease: () => void;
}

const BTN_SIZE = 20;
const BTN_TOP_SIZE = 12;
const BTN_PIN_R = 2.2;

function ButtonShape({
  comp,
  isSelected,
  onSelect,
  pressed,
  simRunning,
  onPress,
  onRelease,
}: ButtonProps) {
  const pin1Pos = pinPos(comp, "pin1");
  if (!pin1Pos) return null;

  // Button center: offset from pin1
  const cx = pin1Pos.x + HOLE_SPACING * 0.5;
  const cy = pin1Pos.y + HOLE_SPACING * 0.5;

  // Four pin positions around the body
  const pins = [
    { x: cx - HOLE_SPACING * 0.5, y: cy - HOLE_SPACING * 0.5 },
    { x: cx + HOLE_SPACING * 0.5, y: cy - HOLE_SPACING * 0.5 },
    { x: cx - HOLE_SPACING * 0.5, y: cy + HOLE_SPACING * 0.5 },
    { x: cx + HOLE_SPACING * 0.5, y: cy + HOLE_SPACING * 0.5 },
  ];

  const handleClick = useCallback(() => {
    if (simRunning) {
      // Toggle button press
      onPress();
      // Release after 200ms (simulating momentary push)
      setTimeout(() => onRelease(), 200);
    }
    onSelect(comp.id);
  }, [simRunning, onPress, onRelease, onSelect, comp.id]);

  return (
    <Group onClick={handleClick}>
      {/* Selection glow */}
      {isSelected && (
        <Rect
          x={cx - BTN_SIZE / 2 - 3}
          y={cy - BTN_SIZE / 2 - 3}
          width={BTN_SIZE + 6}
          height={BTN_SIZE + 6}
          stroke={COLORS.selectionHighlight}
          strokeWidth={2}
          cornerRadius={3}
          dash={[4, 2]}
          listening={false}
        />
      )}

      {/* Pin circles */}
      {pins.map((p, i) => (
        <Circle
          key={i}
          x={p.x}
          y={p.y}
          radius={BTN_PIN_R}
          fill={COLORS.esp32Pin}
          listening={false}
        />
      ))}

      {/* Body */}
      <Rect
        x={cx - BTN_SIZE / 2}
        y={cy - BTN_SIZE / 2}
        width={BTN_SIZE}
        height={BTN_SIZE}
        fill={COLORS.buttonBody}
        stroke="#333"
        strokeWidth={1}
        cornerRadius={2}
      />

      {/* Top cap (depresses when pressed) */}
      <Rect
        x={cx - BTN_TOP_SIZE / 2}
        y={cy - BTN_TOP_SIZE / 2 + (pressed ? 1 : 0)}
        width={BTN_TOP_SIZE}
        height={BTN_TOP_SIZE}
        fill={pressed ? COLORS.buttonPressed : COLORS.buttonTop}
        cornerRadius={2}
        listening={false}
      />

      {/* Small circle in cap center */}
      <Circle
        x={cx}
        y={cy + (pressed ? 1 : 0)}
        radius={3}
        stroke="#888"
        strokeWidth={0.5}
        listening={false}
      />
    </Group>
  );
}

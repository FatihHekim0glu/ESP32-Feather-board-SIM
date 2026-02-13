// ── InteractionLayer ─────────────────────────────────────────────────────
// Handles hover detection, tooltips, wire-drawing mode, selection clearing,
// and keyboard-driven deletion. This is the topmost interactive layer.

import { Group, Circle, Line, Rect, Text } from "react-konva";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import Konva from "konva";
import { useAppStore } from "../../../state/useAppStore";
import type { Wire } from "../../../types/shared";
import { findNearestHole } from "../render/hitTest";
import { holeToPixel } from "../render/geometry";
import { COLORS } from "../render/palette";

// ── Constants ───────────────────────────────────────────────────────────

const HOVER_RADIUS = 5;
const SNAP_RADIUS = 14;
const WIRE_PREVIEW_STROKE = 2;
const WIRE_PREVIEW_DASH = [6, 4];
const TOOLTIP_OFFSET_X = 14;
const TOOLTIP_OFFSET_Y = -20;
const TOOLTIP_PAD = 4;
const TOOLTIP_FONT_SIZE = 10;

// ── Props ───────────────────────────────────────────────────────────────

interface InteractionLayerProps {
  stageRef: RefObject<Konva.Stage | null>;
}

// ── Component ───────────────────────────────────────────────────────────

export function InteractionLayer({ stageRef }: InteractionLayerProps) {
  const toolMode = useAppStore((s) => s.toolMode);
  const hoveredHoleId = useAppStore((s) => s.hoveredHoleId);
  const setHoveredHole = useAppStore((s) => s.setHoveredHole);
  const wireStartHole = useAppStore((s) => s.wireStartHole);
  const setWireStart = useAppStore((s) => s.setWireStart);
  const addWire = useAppStore((s) => s.addWire);
  const selectComponent = useAppStore((s) => s.selectComponent);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const removePlacement = useAppStore((s) => s.removePlacement);
  const removeWire = useAppStore((s) => s.removeWire);
  const boardTarget = useAppStore((s) => s.boardTarget);
  const wires = useAppStore((s) => s.wires);
  const setToolMode = useAppStore((s) => s.setToolMode);

  // Current mouse position in canvas coordinates (for wire preview)
  const [mouseCanvasPos, setMouseCanvasPos] = useState<{ x: number; y: number } | null>(null);

  // ── Hover detection ─────────────────────────────────────────────────

  const handleMouseMove = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = stageRef.current;
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      // Convert screen pointer to canvas coordinates
      const transform = stage.getAbsoluteTransform().copy().invert();
      const canvasPos = transform.point(pointer);

      setMouseCanvasPos(canvasPos);

      const nearest = findNearestHole(canvasPos.x, canvasPos.y, undefined, SNAP_RADIUS);
      setHoveredHole(nearest);
    },
    [stageRef, setHoveredHole]
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredHole(null);
    setMouseCanvasPos(null);
  }, [setHoveredHole]);

  // ── Click handling ──────────────────────────────────────────────────

  const handleClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      // Only handle left clicks
      if (e.evt.button !== 0) return;

      const stage = stageRef.current;
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const transform = stage.getAbsoluteTransform().copy().invert();
      const canvasPos = transform.point(pointer);
      const clickedHole = findNearestHole(canvasPos.x, canvasPos.y, undefined, SNAP_RADIUS);

      if (toolMode === "wire") {
        handleWireClick(clickedHole, e.evt.shiftKey);
        return;
      }

      if (toolMode === "delete") {
        // In delete mode, check if we clicked a wire
        if (clickedHole) {
          const wireOnHole = wires.find(
            (w) => w.from.hole === clickedHole || w.to.hole === clickedHole
          );
          if (wireOnHole) {
            removeWire(wireOnHole.id);
            return;
          }
        }
        return;
      }

      // Select mode: clicking empty space clears selection
      // (component/wire clicks are handled by their own layers)
      if (toolMode === "select") {
        // Only clear if we didn't click on a Konva shape from another layer
        // The click event will bubble through if nothing above consumed it
        if (!clickedHole) {
          selectComponent(null);
        }
      }
    },
    [toolMode, stageRef, wires, removeWire, selectComponent]
  );

  // ── Wire drawing ──────────────────────────────────────────────────

  const handleWireClick = useCallback(
    (clickedHole: string | null, shiftKey: boolean) => {
      if (!clickedHole) return;

      if (!wireStartHole) {
        // First click: set start
        setWireStart(clickedHole);
        return;
      }

      // Second click: complete wire if different hole
      if (clickedHole === wireStartHole) return;

      const wireId = `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      addWire({
        id: wireId,
        from: { board: boardTarget, hole: wireStartHole },
        to: { board: boardTarget, hole: clickedHole },
        color: "default",
      });

      if (shiftKey) {
        // Chain mode: end becomes new start
        setWireStart(clickedHole);
      } else {
        setWireStart(null);
      }
    },
    [wireStartHole, setWireStart, addWire, boardTarget]
  );

  // ── Keyboard shortcuts ────────────────────────────────────────────

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // ESC: cancel wire drawing or clear selection
      if (e.key === "Escape") {
        if (wireStartHole) {
          setWireStart(null);
        } else if (selectedComponentId) {
          selectComponent(null);
        } else if (toolMode !== "select") {
          setToolMode("select");
        }
        return;
      }

      // Delete / Backspace: remove selected component or wire
      if (e.key === "Delete" || e.key === "Backspace") {
        if (!selectedComponentId) return;
        // Prevent browser back navigation
        e.preventDefault();

        // Check if it is a wire
        const isWire = wires.some((w) => w.id === selectedComponentId);
        if (isWire) {
          removeWire(selectedComponentId);
        } else {
          removePlacement(selectedComponentId);
        }
        selectComponent(null);
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    wireStartHole,
    setWireStart,
    selectedComponentId,
    selectComponent,
    removePlacement,
    removeWire,
    wires,
    toolMode,
    setToolMode,
  ]);

  // ── Derived render data ───────────────────────────────────────────

  const hoveredPos = hoveredHoleId ? holeToPixel(hoveredHoleId) : null;
  const wireStartPos = wireStartHole ? holeToPixel(wireStartHole) : null;

  // Wire preview: from wireStart to current mouse position (or hovered hole)
  const previewEndPos = hoveredPos ?? mouseCanvasPos;

  // Build preview points using Manhattan routing
  let previewPoints: number[] | null = null;
  if (wireStartPos && previewEndPos && toolMode === "wire") {
    const sx = wireStartPos.x;
    const sy = wireStartPos.y;
    const ex = previewEndPos.x;
    const ey = previewEndPos.y;
    if (sx === ex || sy === ey) {
      previewPoints = [sx, sy, ex, ey];
    } else {
      previewPoints = [sx, sy, sx, ey, ex, ey];
    }
  }

  // Net info for tooltip (find which wires connect to hovered hole)
  const netInfo = hoveredHoleId
    ? getNetInfoForHole(hoveredHoleId, wires)
    : null;

  // Tooltip text
  const tooltipText = hoveredHoleId
    ? netInfo
      ? `${hoveredHoleId} [net: ${netInfo}]`
      : hoveredHoleId
    : null;

  return (
    <Group
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    >
      {/* Full-canvas invisible rect for event capture */}
      <Rect
        x={-10000}
        y={-10000}
        width={20000}
        height={20000}
        fill="transparent"
      />

      {/* Hovered hole highlight */}
      {hoveredPos && (
        <Circle
          x={hoveredPos.x}
          y={hoveredPos.y}
          radius={HOVER_RADIUS}
          fill={COLORS.holeHover}
          opacity={0.7}
          listening={false}
        />
      )}

      {/* Wire start marker */}
      {wireStartPos && toolMode === "wire" && (
        <Circle
          x={wireStartPos.x}
          y={wireStartPos.y}
          radius={HOVER_RADIUS + 2}
          stroke={COLORS.selectionHighlight}
          strokeWidth={2}
          fill={COLORS.selectionHighlight}
          opacity={0.5}
          listening={false}
        />
      )}

      {/* Wire preview line */}
      {previewPoints && (
        <Line
          points={previewPoints}
          stroke={COLORS.selectionHighlight}
          strokeWidth={WIRE_PREVIEW_STROKE}
          dash={WIRE_PREVIEW_DASH}
          opacity={0.7}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}

      {/* Tooltip */}
      {tooltipText && hoveredPos && (
        <HoleTooltip
          text={tooltipText}
          x={hoveredPos.x + TOOLTIP_OFFSET_X}
          y={hoveredPos.y + TOOLTIP_OFFSET_Y}
        />
      )}
    </Group>
  );
}

// ── Tooltip sub-component ───────────────────────────────────────────────

interface HoleTooltipProps {
  text: string;
  x: number;
  y: number;
}

function HoleTooltip({ text, x, y }: HoleTooltipProps) {
  const textWidth = text.length * (TOOLTIP_FONT_SIZE * 0.6);
  const bgWidth = textWidth + TOOLTIP_PAD * 2;
  const bgHeight = TOOLTIP_FONT_SIZE + TOOLTIP_PAD * 2;

  return (
    <Group x={x} y={y} listening={false}>
      {/* Background */}
      <Rect
        x={0}
        y={0}
        width={bgWidth}
        height={bgHeight}
        fill="#1e1e1e"
        opacity={0.9}
        cornerRadius={3}
      />
      {/* Text */}
      <Text
        x={TOOLTIP_PAD}
        y={TOOLTIP_PAD}
        text={text}
        fontSize={TOOLTIP_FONT_SIZE}
        fontFamily="monospace"
        fill="#e0e0e0"
      />
    </Group>
  );
}

// ── Net info helper ─────────────────────────────────────────────────────

/**
 * Returns a short label describing the net connected to a hole, or null
 * if the hole has no wires.
 */
function getNetInfoForHole(holeId: string, wires: Wire[]): string | null {
  const connected = wires.filter(
    (w) => w.from.hole === holeId || w.to.hole === holeId
  );
  if (connected.length === 0) return null;

  // Collect all unique holes in this net (BFS)
  const visited = new Set<string>();
  const queue = [holeId];
  visited.add(holeId);

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const w of wires) {
      let neighbor: string | null = null;
      if (w.from.hole === current) neighbor = w.to.hole;
      else if (w.to.hole === current) neighbor = w.from.hole;
      if (neighbor && !visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  const others = [...visited].filter((h) => h !== holeId);
  if (others.length === 0) return null;
  if (others.length <= 3) return others.join(", ");
  return `${others.slice(0, 3).join(", ")} +${others.length - 3}`;
}

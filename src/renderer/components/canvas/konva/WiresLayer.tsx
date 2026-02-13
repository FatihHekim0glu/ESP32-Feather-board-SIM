// ── WiresLayer ──────────────────────────────────────────────────────────
// Renders all wires with Manhattan (orthogonal L-shaped) routing.
// Clicking a wire highlights the entire electrical net via BFS.

import { Group, Line, Shape } from "react-konva";
import { useCallback, useMemo } from "react";
import { useAppStore } from "../../../state/useAppStore";
import type { Wire } from "../../../types/shared";
import { holeToPixel } from "../render/geometry";
import { COLORS, resolveWireColor } from "../render/palette";

// ── Wire drawing constants ──────────────────────────────────────────────

const WIRE_STROKE = 2.5;
const WIRE_SELECTED_STROKE = 4;
const WIRE_HIT_STROKE = 8; // wider invisible hit area
const NET_HIGHLIGHT_STROKE = 3;

// ── Manhattan Routing ───────────────────────────────────────────────────

/**
 * Returns the points array for a Manhattan-routed wire between two holes.
 * The path goes horizontal-first, then vertical:
 *   start → (start.x, end.y) → end
 *
 * If start and end share the same x or y, the result is a straight line.
 */
function manhattanPoints(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): number[] {
  if (startX === endX || startY === endY) {
    // Straight line (horizontal or vertical)
    return [startX, startY, endX, endY];
  }
  // L-shaped: horizontal first, then vertical
  return [startX, startY, startX, endY, endX, endY];
}

// ── Net BFS ─────────────────────────────────────────────────────────────

/**
 * Given a set of wires and a starting hole, finds all holes reachable
 * through the wire graph (the electrical net).
 */
function findNetHoles(wires: Wire[], startHole: string): Set<string> {
  // Build adjacency list
  const adj = new Map<string, Set<string>>();
  for (const w of wires) {
    const a = w.from.hole;
    const b = w.to.hole;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  }

  // BFS
  const visited = new Set<string>();
  const queue = [startHole];
  visited.add(startHole);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adj.get(current);
    if (!neighbors) continue;
    for (const n of neighbors) {
      if (!visited.has(n)) {
        visited.add(n);
        queue.push(n);
      }
    }
  }

  return visited;
}

/**
 * Returns the set of wire IDs that belong to the same net as the given wire.
 */
function findNetWireIds(wires: Wire[], wire: Wire): Set<string> {
  const netHoles = findNetHoles(wires, wire.from.hole);
  const ids = new Set<string>();
  for (const w of wires) {
    if (netHoles.has(w.from.hole) || netHoles.has(w.to.hole)) {
      ids.add(w.id);
    }
  }
  return ids;
}

// ── Component ───────────────────────────────────────────────────────────

export function WiresLayer() {
  const wires = useAppStore((s) => s.wires);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const selectComponent = useAppStore((s) => s.selectComponent);

  // Compute which wires are part of the highlighted net (when a wire is selected)
  const highlightedNetIds = useMemo(() => {
    if (!selectedComponentId) return new Set<string>();
    const selectedWire = wires.find((w) => w.id === selectedComponentId);
    if (!selectedWire) return new Set<string>();
    return findNetWireIds(wires, selectedWire);
  }, [wires, selectedComponentId]);

  const handleWireClick = useCallback(
    (wireId: string) => {
      selectComponent(wireId);
    },
    [selectComponent]
  );

  return (
    <Group>
      {wires.map((wire) => {
        const startPos = holeToPixel(wire.from.hole);
        const endPos = holeToPixel(wire.to.hole);
        if (!startPos || !endPos) return null;

        const isSelected = wire.id === selectedComponentId;
        const isInNet = highlightedNetIds.has(wire.id);
        const color = resolveWireColor(wire.color);

        const points = manhattanPoints(
          startPos.x,
          startPos.y,
          endPos.x,
          endPos.y
        );

        return (
          <WireShape
            key={wire.id}
            wireId={wire.id}
            points={points}
            color={color}
            isSelected={isSelected}
            isInNet={isInNet}
            onClick={handleWireClick}
          />
        );
      })}
    </Group>
  );
}

// ── Individual Wire ─────────────────────────────────────────────────────

interface WireShapeProps {
  wireId: string;
  points: number[];
  color: string;
  isSelected: boolean;
  isInNet: boolean;
  onClick: (id: string) => void;
}

function WireShape({
  wireId,
  points,
  color,
  isSelected,
  isInNet,
  onClick,
}: WireShapeProps) {
  const handleClick = useCallback(() => onClick(wireId), [onClick, wireId]);

  return (
    <Group onClick={handleClick}>
      {/* Net highlight glow (behind the wire) */}
      {isInNet && !isSelected && (
        <Line
          points={points}
          stroke={COLORS.netHighlight}
          strokeWidth={NET_HIGHLIGHT_STROKE + 2}
          opacity={0.4}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}

      {/* Selected glow */}
      {isSelected && (
        <Line
          points={points}
          stroke={COLORS.selectionHighlight}
          strokeWidth={WIRE_SELECTED_STROKE + 4}
          opacity={0.35}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}

      {/* Main wire line */}
      <Line
        points={points}
        stroke={color}
        strokeWidth={isSelected ? WIRE_SELECTED_STROKE : WIRE_STROKE}
        lineCap="round"
        lineJoin="round"
        listening={false}
      />

      {/* Invisible wider hit area for easier clicking */}
      <Line
        points={points}
        stroke="transparent"
        strokeWidth={WIRE_HIT_STROKE}
        lineCap="round"
        lineJoin="round"
      />

      {/* Junction dots at endpoints */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          ctx.fillStyle = color;
          // Start dot
          ctx.beginPath();
          ctx.arc(points[0], points[1], 3, 0, Math.PI * 2);
          ctx.fill();
          // End dot
          const ex = points[points.length - 2];
          const ey = points[points.length - 1];
          ctx.beginPath();
          ctx.arc(ex, ey, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStrokeShape(shape);
        }}
      />
    </Group>
  );
}

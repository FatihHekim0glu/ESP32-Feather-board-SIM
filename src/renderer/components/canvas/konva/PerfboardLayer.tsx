// ── PerfboardLayer ──────────────────────────────────────────────────────
// Renders the 25x15 perfboard with copper pads on a green PCB.

import { Group, Rect, Shape, Text } from "react-konva";
import { useMemo } from "react";
import {
  HOLE_SPACING,
  BOARD_PADDING,
  PERFBOARD_COLS,
  PERFBOARD_ROWS,
  PERFBOARD_WIDTH,
  PERFBOARD_HEIGHT,
  holeToPixel,
} from "../render/geometry";
import { COLORS } from "../render/palette";

// ── Pad dimensions ──────────────────────────────────────────────────────
const PAD_OUTER_R = 4.0; // copper pad outer radius
const PAD_INNER_R = 1.8; // drill hole inner radius

// ── Pre-compute hole positions ──────────────────────────────────────────

interface PadPos {
  x: number;
  y: number;
}

function usePadPositions(): PadPos[] {
  return useMemo(() => {
    const pads: PadPos[] = [];
    for (let col = 1; col <= PERFBOARD_COLS; col++) {
      for (let row = 1; row <= PERFBOARD_ROWS; row++) {
        const pos = holeToPixel(`P${col}-${row}`);
        if (pos) pads.push(pos);
      }
    }
    return pads;
  }, []);
}

// ── Column / Row labels ─────────────────────────────────────────────────

function useColLabels(): { col: number; x: number }[] {
  return useMemo(() => {
    const labels: { col: number; x: number }[] = [];
    for (let col = 1; col <= PERFBOARD_COLS; col++) {
      if (col === 1 || col % 5 === 0 || col === PERFBOARD_COLS) {
        labels.push({
          col,
          x: BOARD_PADDING + (col - 1) * HOLE_SPACING,
        });
      }
    }
    return labels;
  }, []);
}

function useRowLabels(): { row: number; y: number }[] {
  return useMemo(() => {
    const labels: { row: number; y: number }[] = [];
    for (let row = 1; row <= PERFBOARD_ROWS; row++) {
      if (row === 1 || row % 5 === 0 || row === PERFBOARD_ROWS) {
        labels.push({
          row,
          y: BOARD_PADDING + (row - 1) * HOLE_SPACING,
        });
      }
    }
    return labels;
  }, []);
}

// ── Component ───────────────────────────────────────────────────────────

export function PerfboardLayer() {
  const pads = usePadPositions();
  const colLabels = useColLabels();
  const rowLabels = useRowLabels();

  return (
    <Group>
      {/* Green PCB body */}
      <Rect
        x={BOARD_PADDING - 16}
        y={BOARD_PADDING - 16}
        width={PERFBOARD_WIDTH - BOARD_PADDING * 2 + 32}
        height={PERFBOARD_HEIGHT - BOARD_PADDING * 2 + 32}
        fill={COLORS.perfboardBg}
        stroke="#1e4620"
        strokeWidth={2}
        cornerRadius={4}
        listening={false}
      />

      {/* Batch-draw all copper pads */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          for (let i = 0; i < pads.length; i++) {
            const p = pads[i];

            // Outer copper pad
            ctx.fillStyle = COLORS.perfboardPad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, PAD_OUTER_R, 0, Math.PI * 2);
            ctx.fill();

            // Inner drill hole
            ctx.fillStyle = COLORS.perfboardBg;
            ctx.beginPath();
            ctx.arc(p.x, p.y, PAD_INNER_R, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStrokeShape(shape);
        }}
      />

      {/* Column labels along the top */}
      {colLabels.map((lbl) => (
        <Text
          key={`c${lbl.col}`}
          x={lbl.x - 4}
          y={BOARD_PADDING - 28}
          text={String(lbl.col)}
          fontSize={8}
          fontFamily="monospace"
          fill={COLORS.labelText}
          listening={false}
          align="center"
        />
      ))}

      {/* Row labels along the left */}
      {rowLabels.map((lbl) => (
        <Text
          key={`r${lbl.row}`}
          x={BOARD_PADDING - 28}
          y={lbl.y - 5}
          text={String(lbl.row)}
          fontSize={8}
          fontFamily="monospace"
          fill={COLORS.labelText}
          listening={false}
        />
      ))}
    </Group>
  );
}

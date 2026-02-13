// ── BreadboardLayer ─────────────────────────────────────────────────────
// Renders the full 830-hole breadboard as static Konva shapes.
// Uses custom sceneFunc with radial gradients for photorealistic holes.

import { Group, Rect, Shape, Text } from "react-konva";
import { useMemo } from "react";
import {
  HOLE_SPACING,
  BOARD_PADDING,
  BOARD_WIDTH,
  BOARD_HEIGHT,
  TERMINAL_COLS,
  RAIL_POSITIONS,
  TRENCH_Y,
  holeToPixel,
} from "../render/geometry";
import { COLORS } from "../render/palette";

// ── Hole radius ─────────────────────────────────────────────────────────
const HOLE_R = 3.5;
const RAIL_MARKER_R = 1.8;

// ── Pre-compute all hole positions once ─────────────────────────────────

interface HolePos {
  x: number;
  y: number;
}

function useTerminalHoles(): HolePos[] {
  return useMemo(() => {
    const positions: HolePos[] = [];
    const rows = "abcdefghij";
    for (let ri = 0; ri < 10; ri++) {
      for (let col = 1; col <= TERMINAL_COLS; col++) {
        const pos = holeToPixel(`${rows[ri]}${col}`);
        if (pos) positions.push(pos);
      }
    }
    return positions;
  }, []);
}

interface RailHolePos extends HolePos {
  polarity: "+" | "-";
}

function useRailHoles(): RailHolePos[] {
  return useMemo(() => {
    const positions: RailHolePos[] = [];
    const rails = [
      { prefix: "L+", polarity: "+" as const },
      { prefix: "L-", polarity: "-" as const },
      { prefix: "R+", polarity: "+" as const },
      { prefix: "R-", polarity: "-" as const },
    ];
    for (const rail of rails) {
      for (let idx = 1; idx <= RAIL_POSITIONS; idx++) {
        const pos = holeToPixel(`${rail.prefix}${idx}`);
        if (pos) positions.push({ ...pos, polarity: rail.polarity });
      }
    }
    return positions;
  }, []);
}

// ── Column label positions (show 1, 5, 10, 15 ... 60, 63) ──────────────

const COL_LABELS = useMemoStatic(() => {
  const labels: { col: number; x: number }[] = [];
  for (let col = 1; col <= TERMINAL_COLS; col++) {
    if (col === 1 || col % 5 === 0 || col === TERMINAL_COLS) {
      labels.push({
        col,
        x: BOARD_PADDING + (col - 1) * HOLE_SPACING,
      });
    }
  }
  return labels;
});

function useMemoStatic<T>(fn: () => T): T {
  // Static data computed once at module level
  return fn();
}

// ── Row labels ──────────────────────────────────────────────────────────

const ROW_LABELS = (() => {
  const rows = "abcdefghij";
  const labels: { letter: string; y: number }[] = [];
  for (let ri = 0; ri < 10; ri++) {
    const pos = holeToPixel(`${rows[ri]}1`);
    if (pos) labels.push({ letter: rows[ri], y: pos.y });
  }
  return labels;
})();

// ── Component ───────────────────────────────────────────────────────────

export function BreadboardLayer() {
  const terminalHoles = useTerminalHoles();
  const railHoles = useRailHoles();

  return (
    <Group>
      {/* Board body with 3D shadow */}
      <Rect
        x={BOARD_PADDING - 18}
        y={BOARD_PADDING - 18}
        width={BOARD_WIDTH - BOARD_PADDING * 2 + 36}
        height={BOARD_HEIGHT - BOARD_PADDING * 2 + 36}
        fill={COLORS.boardBg}
        stroke={COLORS.boardBorder}
        strokeWidth={2}
        cornerRadius={8}
        shadowColor={COLORS.boardShadow}
        shadowBlur={8}
        shadowOffsetX={2}
        shadowOffsetY={3}
        shadowOpacity={0.4}
        listening={false}
      />

      {/* Inner bevel highlight */}
      <Rect
        x={BOARD_PADDING - 16}
        y={BOARD_PADDING - 16}
        width={BOARD_WIDTH - BOARD_PADDING * 2 + 32}
        height={BOARD_HEIGHT - BOARD_PADDING * 2 + 32}
        stroke="#ffffff"
        strokeWidth={1}
        opacity={0.12}
        cornerRadius={7}
        listening={false}
      />

      {/* Simple center trench line (between rows e and f) */}
      <Rect
        x={BOARD_PADDING - 12}
        y={TRENCH_Y - 1}
        width={BOARD_WIDTH - BOARD_PADDING * 2 + 24}
        height={2}
        fill="#3a3028"
        cornerRadius={1}
        listening={false}
      />

      {/* Rail color guide lines (left side markers) */}
      <RailGuideLines />

      {/* Power rail stripe lines */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          const startX = BOARD_PADDING - 12;
          const endX = BOARD_WIDTH - BOARD_PADDING + 12;
          const breakStart = BOARD_PADDING + 14 * HOLE_SPACING;
          const breakEnd = BOARD_PADDING + 15 * HOLE_SPACING;

          // Get rail Y positions from holeToPixel
          const railPositions = [
            { id: "L+1", color: COLORS.railPositive },
            { id: "L-1", color: COLORS.railNegative },
            { id: "R+1", color: COLORS.railPositive },
            { id: "R-1", color: COLORS.railNegative },
          ];

          ctx.globalAlpha = 0.5;
          for (const rail of railPositions) {
            const pos = holeToPixel(rail.id);
            if (!pos) continue;
            ctx.fillStyle = rail.color;
            // Left segment (before break)
            ctx.fillRect(startX, pos.y - 1, breakStart - startX, 2);
            // Right segment (after break)
            ctx.fillRect(breakEnd, pos.y - 1, endX - breakEnd, 2);
          }
          ctx.globalAlpha = 1.0;

          // Add +/- symbols along stripes at intervals
          ctx.font = "bold 7px monospace";
          const symbolCols = [5, 15, 25];
          for (const rail of railPositions) {
            const pos = holeToPixel(rail.id);
            if (!pos) continue;
            ctx.fillStyle = rail.color;
            ctx.globalAlpha = 0.6;
            const symbol = rail.color === COLORS.railPositive ? "+" : "\u2212";
            for (const col of symbolCols) {
              const sx = BOARD_PADDING + (col - 1) * HOLE_SPACING;
              ctx.fillText(symbol, sx - 2, pos.y + 3);
            }
          }
          ctx.globalAlpha = 1.0;

          ctx.fillStrokeShape(shape);
        }}
      />

      {/* 3D holes with radial gradients */}
      <Shape
        listening={false}
        sceneFunc={(ctx, shape) => {
          // Pre-create gradient templates (centered at origin)
          const shadowGrad = ctx.createRadialGradient(0, 0, HOLE_R * 0.7, 0, 0, HOLE_R + 1.2);
          shadowGrad.addColorStop(0, "transparent");
          shadowGrad.addColorStop(0.6, "rgba(0,0,0,0.15)");
          shadowGrad.addColorStop(1, "rgba(0,0,0,0.3)");

          const ringGrad = ctx.createRadialGradient(-0.5, -0.5, HOLE_R * 0.3, 0, 0, HOLE_R);
          ringGrad.addColorStop(0, COLORS.holeHighlight);
          ringGrad.addColorStop(0.5, COLORS.holeRing);
          ringGrad.addColorStop(0.85, "#3a3a3a");
          ringGrad.addColorStop(1, COLORS.holeStroke);

          // Draw terminal holes
          for (let i = 0; i < terminalHoles.length; i++) {
            const h = terminalHoles[i];
            ctx.save();
            ctx.translate(h.x, h.y);

            // Pass 1: Shadow ring
            ctx.fillStyle = shadowGrad;
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R + 1.2, 0, Math.PI * 2);
            ctx.fill();

            // Pass 2: Metallic ring
            ctx.fillStyle = ringGrad;
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R, 0, Math.PI * 2);
            ctx.fill();

            // Pass 3: Dark center void
            ctx.fillStyle = "#0a0a0a";
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R * 0.45, 0, Math.PI * 2);
            ctx.fill();

            // Pass 4: Specular highlight arc (upper-left)
            ctx.strokeStyle = "rgba(255,255,255,0.12)";
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(-0.3, -0.3, HOLE_R * 0.75, Math.PI * 1.2, Math.PI * 1.8);
            ctx.stroke();

            ctx.restore();
          }

          // Draw rail holes (same gradient + polarity dot)
          for (let i = 0; i < railHoles.length; i++) {
            const h = railHoles[i];
            ctx.save();
            ctx.translate(h.x, h.y);

            // Shadow ring
            ctx.fillStyle = shadowGrad;
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R + 1.2, 0, Math.PI * 2);
            ctx.fill();

            // Metallic ring
            ctx.fillStyle = ringGrad;
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R, 0, Math.PI * 2);
            ctx.fill();

            // Dark center
            ctx.fillStyle = "#0a0a0a";
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R * 0.45, 0, Math.PI * 2);
            ctx.fill();

            // Polarity dot
            ctx.fillStyle = h.polarity === "+" ? COLORS.railPositive : COLORS.railNegative;
            ctx.beginPath();
            ctx.arc(0, 0, HOLE_R * 0.35, 0, Math.PI * 2);
            ctx.fill();

            // Specular highlight
            ctx.strokeStyle = "rgba(255,255,255,0.12)";
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(-0.3, -0.3, HOLE_R * 0.75, Math.PI * 1.2, Math.PI * 1.8);
            ctx.stroke();

            ctx.restore();
          }

          ctx.fillStrokeShape(shape);
        }}
      />

      {/* Row labels (a-j) on the left */}
      {ROW_LABELS.map((lbl) => (
        <Text
          key={`row-l-${lbl.letter}`}
          x={BOARD_PADDING - 14}
          y={lbl.y - 5}
          text={lbl.letter}
          fontSize={10}
          fontFamily="monospace"
          fill={COLORS.labelTextOnBoard}
          listening={false}
        />
      ))}

      {/* Row labels (a-j) on the right */}
      {ROW_LABELS.map((lbl) => (
        <Text
          key={`row-r-${lbl.letter}`}
          x={BOARD_WIDTH - BOARD_PADDING + 20}
          y={lbl.y - 5}
          text={lbl.letter}
          fontSize={10}
          fontFamily="monospace"
          fill={COLORS.labelTextOnBoard}
          listening={false}
        />
      ))}

      {/* Column labels along the top */}
      {COL_LABELS.map((lbl) => (
        <Text
          key={`col-t-${lbl.col}`}
          x={lbl.x - 4}
          y={BOARD_PADDING - 34}
          text={String(lbl.col)}
          fontSize={8}
          fontFamily="monospace"
          fill={COLORS.labelTextOnBoard}
          listening={false}
          align="center"
        />
      ))}

      {/* Column labels along the bottom */}
      {COL_LABELS.map((lbl) => (
        <Text
          key={`col-b-${lbl.col}`}
          x={lbl.x - 4}
          y={BOARD_HEIGHT - BOARD_PADDING + 24}
          text={String(lbl.col)}
          fontSize={8}
          fontFamily="monospace"
          fill={COLORS.labelTextOnBoard}
          listening={false}
          align="center"
        />
      ))}

      {/* Rail polarity labels */}
      <RailLabels />
    </Group>
  );
}

// ── Rail guide lines (colored strips beside rail rows) ──────────────────

function RailGuideLines() {
  const railY = useMemo(() => {
    const lp = holeToPixel("L+1");
    const lm = holeToPixel("L-1");
    const rp = holeToPixel("R+1");
    const rm = holeToPixel("R-1");
    return { lp: lp?.y ?? 0, lm: lm?.y ?? 0, rp: rp?.y ?? 0, rm: rm?.y ?? 0 };
  }, []);

  const left = BOARD_PADDING - 14;
  const right = BOARD_WIDTH - BOARD_PADDING + 10;
  const w = 4;

  return (
    <>
      {/* Left side guide lines */}
      <Rect x={left} y={railY.lp - 4} width={w} height={8} fill={COLORS.railPositive} cornerRadius={2} listening={false} />
      <Rect x={left} y={railY.lm - 4} width={w} height={8} fill={COLORS.railNegative} cornerRadius={2} listening={false} />
      <Rect x={left} y={railY.rp - 4} width={w} height={8} fill={COLORS.railPositive} cornerRadius={2} listening={false} />
      <Rect x={left} y={railY.rm - 4} width={w} height={8} fill={COLORS.railNegative} cornerRadius={2} listening={false} />
      {/* Right side guide lines */}
      <Rect x={right} y={railY.lp - 4} width={w} height={8} fill={COLORS.railPositive} cornerRadius={2} listening={false} />
      <Rect x={right} y={railY.lm - 4} width={w} height={8} fill={COLORS.railNegative} cornerRadius={2} listening={false} />
      <Rect x={right} y={railY.rp - 4} width={w} height={8} fill={COLORS.railPositive} cornerRadius={2} listening={false} />
      <Rect x={right} y={railY.rm - 4} width={w} height={8} fill={COLORS.railNegative} cornerRadius={2} listening={false} />
    </>
  );
}

// ── Rail polarity labels (+, -, +, -) on both sides ─────────────────────

function RailLabels() {
  const railY = useMemo(() => {
    const lp = holeToPixel("L+1");
    const lm = holeToPixel("L-1");
    const rp = holeToPixel("R+1");
    const rm = holeToPixel("R-1");
    return { lp: lp?.y ?? 0, lm: lm?.y ?? 0, rp: rp?.y ?? 0, rm: rm?.y ?? 0 };
  }, []);

  const labelXLeft = BOARD_PADDING - 26;
  const labelXRight = BOARD_WIDTH - BOARD_PADDING + 18;

  return (
    <>
      {/* Left side labels */}
      <Text x={labelXLeft} y={railY.lp - 5} text="+" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railPositive} listening={false} />
      <Text x={labelXLeft} y={railY.lm - 5} text="-" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railNegative} listening={false} />
      <Text x={labelXLeft} y={railY.rp - 5} text="+" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railPositive} listening={false} />
      <Text x={labelXLeft} y={railY.rm - 5} text="-" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railNegative} listening={false} />
      {/* Right side labels */}
      <Text x={labelXRight} y={railY.lp - 5} text="+" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railPositive} listening={false} />
      <Text x={labelXRight} y={railY.lm - 5} text="-" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railNegative} listening={false} />
      <Text x={labelXRight} y={railY.rp - 5} text="+" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railPositive} listening={false} />
      <Text x={labelXRight} y={railY.rm - 5} text="-" fontSize={11} fontFamily="monospace" fontStyle="bold" fill={COLORS.railNegative} listening={false} />
    </>
  );
}

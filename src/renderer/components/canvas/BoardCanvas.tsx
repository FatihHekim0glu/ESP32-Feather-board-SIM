// ── BoardCanvas ─────────────────────────────────────────────────────────
// Root Konva Stage with zoom, pan, drop-from-inventory, and layered
// rendering of breadboard / perfboard, components, wires, interaction.

import { Stage, Layer } from "react-konva";
import {
  useRef,
  useState,
  useCallback,
  useEffect,
  type DragEvent as ReactDragEvent,
} from "react";
import Konva from "konva";
import { useAppStore } from "../../state/useAppStore";
import { BreadboardLayer } from "./konva/BreadboardLayer";
import { PerfboardLayer } from "./konva/PerfboardLayer";
import { ComponentsLayer } from "./konva/ComponentsLayer";
import { WiresLayer } from "./konva/WiresLayer";
import { InteractionLayer } from "./konva/InteractionLayer";
import { pixelToNearestHole, BOARD_WIDTH, BOARD_HEIGHT } from "./render/geometry";

// ── Constants ───────────────────────────────────────────────────────────

const MIN_SCALE = 0.2;
const MAX_SCALE = 5.0;
const ZOOM_SPEED = 1.08; // multiplier per wheel tick

// ── Component ───────────────────────────────────────────────────────────

export function BoardCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);

  // Container dimensions tracked via ResizeObserver
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Camera state
  const [scale, setScaleLocal] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  // Middle-button / space-drag state
  const [isPanning, setIsPanning] = useState(false);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const panStart = useRef({ x: 0, y: 0, stageX: 0, stageY: 0 });

  const boardTarget = useAppStore((s) => s.boardTarget);
  const addPlacement = useAppStore((s) => s.addPlacement);
  const setZoom = useAppStore((s) => s.setZoom);
  const setPan = useAppStore((s) => s.setPan);

  // ── Resize Observer ─────────────────────────────────────────────────

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    ro.observe(container);

    // Initial measurement
    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setDimensions({
        width: Math.floor(rect.width),
        height: Math.floor(rect.height),
      });
    }

    return () => ro.disconnect();
  }, []);

  // ── Space key tracking (for space+click panning) ────────────────────

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        setIsSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpaceDown(false);
        setIsPanning(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // ── Zoom (mouse wheel) ─────────────────────────────────────────────

  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      const oldScale = scale;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const direction = e.evt.deltaY < 0 ? 1 : -1;
      const newScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, direction > 0 ? oldScale * ZOOM_SPEED : oldScale / ZOOM_SPEED)
      );

      // Zoom centred on cursor
      const mousePointTo = {
        x: (pointer.x - position.x) / oldScale,
        y: (pointer.y - position.y) / oldScale,
      };

      const newPos = {
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      };

      setScaleLocal(newScale);
      setPosition(newPos);
      setZoom(newScale);
      setPan(newPos.x, newPos.y);
    },
    [scale, position, setZoom, setPan]
  );

  // ── Pan (middle mouse or space+left click) ──────────────────────────

  const handleMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const isMiddle = e.evt.button === 1;
      const isSpaceLeft = isSpaceDown && e.evt.button === 0;

      if (isMiddle || isSpaceLeft) {
        e.evt.preventDefault();
        setIsPanning(true);
        panStart.current = {
          x: e.evt.clientX,
          y: e.evt.clientY,
          stageX: position.x,
          stageY: position.y,
        };
      }
    },
    [isSpaceDown, position]
  );

  const handleMouseMove = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!isPanning) return;
      const dx = e.evt.clientX - panStart.current.x;
      const dy = e.evt.clientY - panStart.current.y;
      const newPos = {
        x: panStart.current.stageX + dx,
        y: panStart.current.stageY + dy,
      };
      setPosition(newPos);
      setPan(newPos.x, newPos.y);
    },
    [isPanning, setPan]
  );

  const handleMouseUp = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.evt.button === 1 || isPanning) {
        setIsPanning(false);
      }
    },
    [isPanning]
  );

  // ── Drop from inventory ─────────────────────────────────────────────

  const handleDragOver = useCallback((e: ReactDragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDrop = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("text/plain");
      if (!raw) return;

      let parsed: { type: string; variant: string };
      try {
        parsed = JSON.parse(raw);
      } catch {
        return;
      }

      // "wire" items are handled via the wire tool, not placement
      if (parsed.type === "wire") {
        useAppStore.getState().setToolMode("wire");
        return;
      }

      const stage = stageRef.current;
      if (!stage) return;
      const container = containerRef.current;
      if (!container) return;

      // Convert screen coordinates → stage (canvas) coordinates
      const containerRect = container.getBoundingClientRect();
      const stageX = (e.clientX - containerRect.left - position.x) / scale;
      const stageY = (e.clientY - containerRect.top - position.y) / scale;

      // Find nearest hole to snap placement
      const nearestHole = pixelToNearestHole(stageX, stageY, 30);
      if (!nearestHole) return;

      // Build pin map based on component type
      const pins: Record<string, string> = {};
      if (parsed.type === "esp32") {
        // ESP32 straddles the trench; anchor pin is the top-left
        pins["anchor"] = nearestHole;
      } else if (parsed.type === "led") {
        // LED occupies two vertically adjacent holes (anode + cathode)
        pins["anode"] = nearestHole;
        // Cathode will be assigned by the store / validation logic
      } else if (parsed.type === "resistor") {
        pins["lead1"] = nearestHole;
      } else if (parsed.type === "button") {
        pins["pin1"] = nearestHole;
      }

      const id = `${parsed.type}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      addPlacement({
        id,
        type: parsed.type as any,
        variant: parsed.variant,
        board: boardTarget,
        pins,
        meta: {},
      });
    },
    [position, scale, boardTarget, addPlacement]
  );

  // ── Cursor style ──────────────────────────────────────────────────

  const cursorStyle = isPanning
    ? "grabbing"
    : isSpaceDown
    ? "grab"
    : "default";

  // ── Render ──────────────────────────────────────────────────────────

  return (
    <div
      ref={containerRef}
      className="absolute inset-0"
      style={{ cursor: cursorStyle }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <Stage
        ref={stageRef}
        width={dimensions.width}
        height={dimensions.height}
        scaleX={scale}
        scaleY={scale}
        x={position.x}
        y={position.y}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onContextMenu={(e) => e.evt.preventDefault()}
      >
        {/* Layer 1 : Board background */}
        <Layer listening={false}>
          {boardTarget === "breadboard" ? (
            <BreadboardLayer />
          ) : (
            <PerfboardLayer />
          )}
        </Layer>

        {/* Layer 2 : Placed components */}
        <Layer>
          <ComponentsLayer />
        </Layer>

        {/* Layer 3 : Wires */}
        <Layer>
          <WiresLayer />
        </Layer>

        {/* Layer 4 : Interactive overlays (hover, wire preview, tooltips) */}
        <Layer>
          <InteractionLayer stageRef={stageRef} />
        </Layer>
      </Stage>
    </div>
  );
}

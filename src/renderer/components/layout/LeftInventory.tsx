import { Cpu, Lightbulb, ToggleLeft, Cable, CircleDot } from "lucide-react";
import { useAppStore } from "../../state/useAppStore";

interface InventoryEntry {
  type: string;
  variant: string;
  label: string;
  total: number;
  icon: React.ReactNode;
}

const INVENTORY: InventoryEntry[] = [
  { type: "esp32", variant: "huzzah32", label: "ESP32 HUZZAH32", total: 1, icon: <Cpu size={16} /> },
  { type: "led", variant: "red", label: "Red LED", total: 5, icon: <Lightbulb size={16} className="text-red-400" /> },
  { type: "led", variant: "green", label: "Green LED", total: 5, icon: <Lightbulb size={16} className="text-green-400" /> },
  { type: "led", variant: "yellow", label: "Yellow LED", total: 5, icon: <Lightbulb size={16} className="text-yellow-400" /> },
  { type: "resistor", variant: "120", label: "120\u03A9 Resistor", total: 12, icon: <CircleDot size={16} className="text-orange-300" /> },
  { type: "resistor", variant: "180", label: "180\u03A9 Resistor", total: 1, icon: <CircleDot size={16} className="text-orange-300" /> },
  { type: "resistor", variant: "4700", label: "4.7k\u03A9 Resistor", total: 1, icon: <CircleDot size={16} className="text-orange-300" /> },
  { type: "resistor", variant: "220000", label: "220k\u03A9 Resistor", total: 1, icon: <CircleDot size={16} className="text-orange-300" /> },
  { type: "resistor", variant: "1000000", label: "1M\u03A9 Resistor", total: 1, icon: <CircleDot size={16} className="text-orange-300" /> },
  { type: "button", variant: "tactile", label: "Push Button", total: 1, icon: <ToggleLeft size={16} className="text-blue-300" /> },
  { type: "wire", variant: "wire", label: "Wire", total: Infinity, icon: <Cable size={16} className="text-gray-300" /> },
];

export function LeftInventory() {
  const placements = useAppStore((s) => s.placements);

  function getPlacedCount(type: string, variant: string): number {
    return placements.filter((p) => p.type === type && p.variant === variant).length;
  }

  return (
    <div className="w-72 bg-gray-900 border-r border-gray-700 flex flex-col shrink-0">
      <div className="px-3 py-2 border-b border-gray-700">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Inventory</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {INVENTORY.map((item) => {
          const placed = getPlacedCount(item.type, item.variant);
          const remaining = item.total === Infinity ? Infinity : item.total - placed;
          const depleted = remaining <= 0 && item.total !== Infinity;

          return (
            <div
              key={`${item.type}-${item.variant}`}
              draggable={!depleted}
              className={`flex items-center gap-2 px-3 py-2 rounded text-sm cursor-grab active:cursor-grabbing
                ${depleted ? "opacity-40 cursor-not-allowed" : "hover:bg-gray-800"}`}
              onDragStart={(e) => {
                if (depleted) { e.preventDefault(); return; }
                e.dataTransfer.setData("text/plain", JSON.stringify({ type: item.type, variant: item.variant }));
              }}
            >
              {item.icon}
              <span className="flex-1 truncate">{item.label}</span>
              <span className={`text-xs font-mono ${depleted ? "text-red-400" : "text-gray-500"}`}>
                {item.total === Infinity ? "\u221E" : `${remaining}/${item.total}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

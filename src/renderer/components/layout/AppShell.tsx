import { TopBar } from "./TopBar";
import { BottomBar } from "./BottomBar";
import { LeftInventory } from "./LeftInventory";
import { RightPanel } from "./RightPanel";
import { BoardCanvas } from "../canvas/BoardCanvas";

export function AppShell() {
  return (
    <div className="h-screen flex flex-col bg-gray-900 text-gray-100">
      <TopBar />
      <div className="flex-1 flex overflow-hidden">
        <LeftInventory />
        <div className="flex-1 relative bg-gray-800">
          <BoardCanvas />
        </div>
        <RightPanel />
      </div>
      <BottomBar />
    </div>
  );
}

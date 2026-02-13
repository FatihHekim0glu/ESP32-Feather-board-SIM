import { useState } from "react";
import { AiChat } from "../ai/AiChat";
import { CodeEditor } from "../editor/CodeEditor";
import { SerialMonitor } from "../editor/SerialMonitor";
import { SimulationLog } from "../editor/SimulationLog";

const TABS = ["Code", "Serial", "Sim Log", "GPIO"] as const;
type Tab = (typeof TABS)[number];

export function RightPanel() {
  const [activeTab, setActiveTab] = useState<Tab>("Code");

  return (
    <div className="w-96 bg-gray-900 border-l border-gray-700 flex flex-col shrink-0">
      {/* AI Chat - top half */}
      <div className="flex-1 min-h-0 border-b border-gray-700">
        <AiChat />
      </div>

      {/* Tabbed panel - bottom half */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex border-b border-gray-700 shrink-0">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors
                ${activeTab === tab
                  ? "border-teal-400 text-teal-400"
                  : "border-transparent text-gray-500 hover:text-gray-300"
                }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-hidden">
          {activeTab === "Code" && <CodeEditor />}
          {activeTab === "Serial" && <SerialMonitor />}
          {activeTab === "Sim Log" && <SimulationLog />}
          {activeTab === "GPIO" && (
            <div className="p-3 text-xs text-gray-500">GPIO Debug panel - shows pin states during simulation</div>
          )}
        </div>
      </div>
    </div>
  );
}

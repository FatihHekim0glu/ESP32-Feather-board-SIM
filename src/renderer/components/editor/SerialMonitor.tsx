import { useAppStore } from "../../state/useAppStore";

export function SerialMonitor() {
  const output = useAppStore((s) => s.serialOutput);

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs text-gray-300 bg-gray-950">
        {output.length === 0 ? (
          <span className="text-gray-500">Serial output will appear here...</span>
        ) : (
          output.map((line, i) => <div key={i}>{line}</div>)
        )}
      </div>
    </div>
  );
}

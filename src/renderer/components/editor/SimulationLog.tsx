import { useAppStore } from "../../state/useAppStore";

export function SimulationLog() {
  const output = useAppStore((s) => s.simState.serialOutput);
  const warnings = useAppStore((s) => s.simState.warnings);

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs bg-gray-950">
        {warnings.map((w, i) => (
          <div key={`w-${i}`} className="text-yellow-400">[WARN] {w}</div>
        ))}
        {output.length === 0 && warnings.length === 0 ? (
          <span className="text-gray-500">Simulation output will appear here...</span>
        ) : (
          output.map((line, i) => <div key={i} className="text-gray-300">{line}</div>)
        )}
      </div>
    </div>
  );
}

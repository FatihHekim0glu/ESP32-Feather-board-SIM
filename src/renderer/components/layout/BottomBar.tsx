import { Play, Pause, SkipForward, RotateCcw, Wifi, WifiOff } from "lucide-react";
import { useAppStore } from "../../state/useAppStore";

export function BottomBar() {
  const running = useAppStore((s) => s.simState.running);
  const timeMs = useAppStore((s) => s.simState.timeMs);
  const serialConnected = useAppStore((s) => s.serialConnected);
  const setSimRunning = useAppStore((s) => s.setSimRunning);

  return (
    <div className="h-10 bg-gray-950 border-t border-gray-700 flex items-center px-4 gap-3 shrink-0 text-xs">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setSimRunning(!running)}
          className="p-1.5 hover:bg-gray-800 rounded"
          title={running ? "Pause" : "Play"}
        >
          {running ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button className="p-1.5 hover:bg-gray-800 rounded" title="Step">
          <SkipForward size={14} />
        </button>
        <button className="p-1.5 hover:bg-gray-800 rounded" title="Reset">
          <RotateCcw size={14} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-gray-500">Speed:</span>
        <input type="range" min={0.1} max={10} step={0.1} defaultValue={1} className="w-24 h-1" />
        <span className="text-gray-400">1x</span>
      </div>

      <div className="w-px h-5 bg-gray-700" />
      <span className="text-gray-500">Time: {(timeMs / 1000).toFixed(2)}s</span>

      <div className="flex-1" />

      <div className="flex items-center gap-1.5">
        {serialConnected ? (
          <>
            <Wifi size={12} className="text-green-400" />
            <span className="text-green-400">{serialConnected}</span>
          </>
        ) : (
          <>
            <WifiOff size={12} className="text-gray-500" />
            <span className="text-gray-500">No device</span>
          </>
        )}
      </div>
    </div>
  );
}

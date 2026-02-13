import { Save, FolderOpen, Settings, Upload } from "lucide-react";
import { useAppStore } from "../../state/useAppStore";

export function TopBar() {
  const projectName = useAppStore((s) => s.projectName);
  const setProjectName = useAppStore((s) => s.setProjectName);
  const setShowSettings = useAppStore((s) => s.setShowSettings);

  const handleSave = async () => {
    const state = useAppStore.getState();
    await window.circuitpilot.saveProjectDialog({
      projectName: state.projectName,
      boardTarget: state.boardTarget,
      placements: state.placements,
      wires: state.wires,
      firmwareCode: state.firmwareCode,
    });
  };

  const handleLoad = async () => {
    const result = await window.circuitpilot.openProjectDialog();
    if (result.ok) {
      const data = result.state as any;
      useAppStore.getState().loadProject({
        projectName: data.projectName ?? "Untitled",
        boardTarget: data.boardTarget ?? "breadboard",
        placements: data.placements ?? [],
        wires: data.wires ?? [],
        firmwareCode: data.firmwareCode ?? "",
      });
    }
  };

  return (
    <div className="h-12 bg-gray-950 border-b border-gray-700 flex items-center px-4 gap-3 shrink-0">
      <span className="text-teal-400 font-bold text-sm tracking-wide">CircuitPilot</span>
      <div className="w-px h-6 bg-gray-700" />
      <input
        className="bg-transparent border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-48 focus:outline-none focus:border-teal-500"
        value={projectName}
        onChange={(e) => setProjectName(e.target.value)}
      />
      <div className="flex-1" />
      <button onClick={handleSave} className="p-2 hover:bg-gray-800 rounded" title="Save Project">
        <Save size={16} />
      </button>
      <button onClick={handleLoad} className="p-2 hover:bg-gray-800 rounded" title="Open Project">
        <FolderOpen size={16} />
      </button>
      <button className="p-2 hover:bg-gray-800 rounded" title="Upload to Board">
        <Upload size={16} />
      </button>
      <button onClick={() => setShowSettings(true)} className="p-2 hover:bg-gray-800 rounded" title="Settings">
        <Settings size={16} />
      </button>
    </div>
  );
}

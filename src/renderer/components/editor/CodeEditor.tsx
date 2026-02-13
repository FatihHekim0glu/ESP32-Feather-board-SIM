import { useAppStore } from "../../state/useAppStore";

export function CodeEditor() {
  const code = useAppStore((s) => s.firmwareCode);
  const setCode = useAppStore((s) => s.setFirmwareCode);

  return (
    <div className="h-full flex flex-col">
      <textarea
        className="flex-1 w-full bg-gray-950 text-green-300 font-mono text-xs p-3 resize-none focus:outline-none"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
      />
    </div>
  );
}

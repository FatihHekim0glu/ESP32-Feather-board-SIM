import { contextBridge, ipcRenderer } from "electron";

const api = {
  aiGeneratePlan(req: { userPrompt: string; projectSnapshot: unknown }) {
    return ipcRenderer.invoke("ai:generatePlan", req);
  },

  listSerialPorts() {
    return ipcRenderer.invoke("serial:listPorts");
  },

  connectSerial(portPath: string, baud: number) {
    return ipcRenderer.invoke("serial:connect", portPath, baud);
  },

  disconnectSerial() {
    return ipcRenderer.invoke("serial:disconnect");
  },

  onSerialLine(cb: (line: string) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, line: string) => cb(line);
    ipcRenderer.on("serial:line", handler);
    return () => {
      ipcRenderer.removeListener("serial:line", handler);
    };
  },

  ensureArduinoToolchain() {
    return ipcRenderer.invoke("arduino:ensureToolchain");
  },

  compileAndUpload(req: { code: string; portPath: string }) {
    return ipcRenderer.invoke("arduino:compileAndUpload", req);
  },

  settingsGet() {
    return ipcRenderer.invoke("settings:get");
  },

  settingsSet(patch: unknown) {
    return ipcRenderer.invoke("settings:set", patch);
  },

  saveProjectDialog(state: unknown) {
    return ipcRenderer.invoke("project:saveDialog", state);
  },

  openProjectDialog() {
    return ipcRenderer.invoke("project:openDialog");
  },
};

contextBridge.exposeInMainWorld("circuitpilot", api);

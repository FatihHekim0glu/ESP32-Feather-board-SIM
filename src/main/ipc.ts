import { ipcMain, dialog, BrowserWindow } from "electron";
import { log, error } from "./utils/log";
import { aiGenerate } from "./services/ai/aiService";
import { listPorts } from "./services/serial/portDetector";
import { serialService } from "./services/serial/serialService";
import { findArduinoCli, downloadArduinoCli } from "./services/arduino/arduinoCli";
import { ensureEsp32Core } from "./services/arduino/esp32Platform";
import { buildAndUpload } from "./services/arduino/sketchBuilder";
import { getSettings, setSettings } from "./store/settingsStore";

export function registerAllIpcHandlers(mainWindow: BrowserWindow): void {
  log("Registering IPC handlers...");

  // ── AI ──────────────────────────────────────────
  ipcMain.handle("ai:generatePlan", async (_event, req) => {
    try {
      const result = await aiGenerate(req);
      if (result.ok) return { ok: true, plan: result.plan };
      return { ok: false, error: result.error || "Unknown AI error", validationErrors: result.validationErrors };
    } catch (err: unknown) {
      error("ai:generatePlan failed:", err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // ── Serial ──────────────────────────────────────
  ipcMain.handle("serial:listPorts", async () => {
    try {
      return await listPorts();
    } catch (err: unknown) {
      error("serial:listPorts failed:", err);
      return [];
    }
  });

  ipcMain.handle("serial:connect", async (_event, portPath: string, baud: number) => {
    try {
      await serialService.connect(portPath, baud);
      // Forward serial lines to renderer
      serialService.onLine((line) => {
        mainWindow.webContents.send("serial:line", line);
      });
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle("serial:disconnect", async () => {
    await serialService.disconnect();
  });

  // ── Arduino ─────────────────────────────────────
  ipcMain.handle("arduino:ensureToolchain", async () => {
    try {
      const settings = getSettings();
      let cliPath = await findArduinoCli(settings.arduinoCliPath);

      if (!cliPath) {
        // Try to download
        cliPath = await downloadArduinoCli((msg) => {
          mainWindow.webContents.send("arduino:output", msg);
        });
      }

      // Ensure ESP32 core is installed
      await ensureEsp32Core(cliPath, (msg) => {
        mainWindow.webContents.send("arduino:output", msg);
      });

      setSettings({ arduinoCliPath: cliPath });
      return { ok: true };
    } catch (err: unknown) {
      error("arduino:ensureToolchain failed:", err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle("arduino:compileAndUpload", async (_event, req: { code: string; portPath: string }) => {
    try {
      const settings = getSettings();
      const cliPath = await findArduinoCli(settings.arduinoCliPath);
      if (!cliPath) {
        return { ok: false, error: "Arduino CLI not found. Please install it from Settings.", log: "" };
      }

      const result = await buildAndUpload({
        code: req.code,
        portPath: req.portPath,
        cliPath,
        onOutput: (line) => mainWindow.webContents.send("arduino:output", line),
      });

      return result.success
        ? { ok: true, log: result.log }
        : { ok: false, error: "Build/upload failed", log: result.log };
    } catch (err: unknown) {
      error("arduino:compileAndUpload failed:", err);
      return { ok: false, error: err instanceof Error ? err.message : String(err), log: "" };
    }
  });

  // ── Settings ────────────────────────────────────
  ipcMain.handle("settings:get", async () => {
    return getSettings();
  });

  ipcMain.handle("settings:set", async (_event, patch: unknown) => {
    if (typeof patch === "object" && patch !== null) {
      setSettings(patch as any);
    }
  });

  // ── Project ─────────────────────────────────────
  ipcMain.handle("project:saveDialog", async (_event, state: unknown) => {
    try {
      const win = BrowserWindow.getFocusedWindow();
      if (!win) return { ok: false, error: "No focused window" };
      const result = await dialog.showSaveDialog(win, {
        title: "Save Project",
        defaultPath: "circuitpilot-project.json",
        filters: [{ name: "CircuitPilot Project", extensions: ["json"] }],
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, error: "Save cancelled" };
      }
      const { writeFile } = await import("fs/promises");
      await writeFile(result.filePath, JSON.stringify(state, null, 2), "utf-8");
      return { ok: true, path: result.filePath };
    } catch (err: unknown) {
      error("project:saveDialog failed:", err);
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle("project:openDialog", async () => {
    try {
      const win = BrowserWindow.getFocusedWindow();
      if (!win) return { ok: false, error: "No focused window" };
      const result = await dialog.showOpenDialog(win, {
        title: "Open Project",
        filters: [{ name: "CircuitPilot Project", extensions: ["json"] }],
        properties: ["openFile"],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { ok: false, error: "Open cancelled" };
      }
      const { readFile } = await import("fs/promises");
      const data = await readFile(result.filePaths[0], "utf-8");
      const state = JSON.parse(data);
      return { ok: true, state, path: result.filePaths[0] };
    } catch (err: unknown) {
      error("project:openDialog failed:", err);
      return { ok: false, error: String(err) };
    }
  });

  log("All IPC handlers registered.");
}

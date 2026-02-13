import Store from "electron-store";
import { log } from "../utils/log";

interface AppSettings {
  aiProvider: "openaiCompatible" | "anthropic";
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  railMode: "split" | "continuous";
  arduinoCliPath: string;
  installedToolchainPath: string;
  lastSerialPort: string;
}

const defaults: AppSettings = {
  aiProvider: "anthropic",
  aiBaseUrl: "",
  aiApiKey: "",
  aiModel: "",
  railMode: "split",
  arduinoCliPath: "",
  installedToolchainPath: "",
  lastSerialPort: "",
};

let store: Store<AppSettings> | null = null;

function getStore(): Store<AppSettings> {
  if (!store) {
    store = new Store<AppSettings>({
      name: "circuitpilot-settings",
      defaults,
    });
  }
  return store;
}

export function getSettings(): AppSettings {
  try {
    return { ...defaults, ...getStore().store };
  } catch {
    return { ...defaults };
  }
}

export function setSettings(patch: Partial<AppSettings>): void {
  try {
    const s = getStore();
    for (const [key, value] of Object.entries(patch)) {
      if (key in defaults) {
        s.set(key as keyof AppSettings, value as any);
      }
    }
    log("Settings updated");
  } catch (err) {
    log("Failed to save settings:", err);
  }
}

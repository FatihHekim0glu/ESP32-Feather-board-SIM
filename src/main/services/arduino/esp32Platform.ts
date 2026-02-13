import { runCliCommand } from "./arduinoCli";
import { log } from "../../utils/log";

export async function ensureEsp32Core(
  cliPath: string,
  onOutput?: (line: string) => void
): Promise<void> {
  log("Ensuring ESP32 core is installed...");

  // Init config if needed
  await runCliCommand(cliPath, ["config", "init", "--overwrite"], onOutput);

  // Add ESP32 board manager URL
  await runCliCommand(cliPath, [
    "config", "add", "board_manager.additional_urls",
    "https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json"
  ], onOutput);

  // Update index
  onOutput?.("Updating board index...");
  await runCliCommand(cliPath, ["core", "update-index"], onOutput);

  // Check if already installed
  const { stdout } = await runCliCommand(cliPath, ["core", "list", "--format", "json"]);
  try {
    const cores = JSON.parse(stdout);
    const installed = Array.isArray(cores)
      ? cores.some((c: any) => c.id === "esp32:esp32")
      : false;
    if (installed) {
      onOutput?.("ESP32 core already installed.");
      return;
    }
  } catch { /* parse failed, try installing anyway */ }

  // Install ESP32 core
  onOutput?.("Installing ESP32 core (this may take a few minutes)...");
  const result = await runCliCommand(cliPath, ["core", "install", "esp32:esp32"], onOutput);
  if (result.code !== 0) {
    throw new Error(`Failed to install ESP32 core: ${result.stderr}`);
  }
  onOutput?.("ESP32 core installed successfully.");
}
